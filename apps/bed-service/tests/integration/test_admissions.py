import logging
from collections.abc import Callable, Iterator
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import UTC, date, datetime
from threading import Barrier
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, NullPool, create_engine, func, insert, literal, select, text, update
from sqlalchemy.exc import DBAPIError

from bed_service.main import create_app
from bed_service.modules.admissions.application.admit_patient import AdmitPatient, admit_patient
from bed_service.modules.admissions.domain.admission import BedRequest, Gender, Patient
from bed_service.modules.admissions.infrastructure.admission_store import SqlAdmissionStore
from bed_service.modules.admissions.infrastructure.tables import (
    admissions,
    bed_occupancies,
    bed_requests,
)
from bed_service.modules.audit.application.audit_log import DEMO_BED_MANAGER
from bed_service.modules.audit.domain.audit_event import AuditEvent
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.audit.infrastructure.tables import audit_events
from bed_service.modules.beds.application.example_hospital import build_example_hospital
from bed_service.modules.beds.domain.layout import BedState, Hospital, Specialty
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.beds.infrastructure.registry import add_hospital
from bed_service.modules.beds.infrastructure.tables import beds
from bed_service.shared.database import get_engine

pytestmark = pytest.mark.integration

HOSPITAL = build_example_hospital()
ICU, WARD = HOSPITAL.floors[1].departments
ICU_BEDS = [bed.id for room in ICU.rooms for bed in room.beds]
SHARED_ROOM = [bed.id for bed in WARD.rooms[0].beds]
NAME = "Paciente Fictício de Teste"
NOW = datetime(2026, 12, 29, 12, tzinfo=UTC)


@pytest.fixture
def database(engine: Engine) -> Iterator[Engine]:
    """The example hospital, empty. Each transaction opens its own connection."""
    with engine.begin() as connection:
        add_hospital(connection, HOSPITAL)
    own_connections = create_engine(
        engine.url, poolclass=NullPool, hide_parameters=True, connect_args=_search_path(engine)
    )
    yield own_connections
    own_connections.dispose()


def _search_path(engine: Engine) -> dict[str, str]:
    with engine.connect() as connection:
        return {"options": f"-csearch_path={connection.scalar(text('SHOW search_path'))}"}


@pytest.fixture
def api(database: Engine) -> TestClient:
    app = create_app()
    app.dependency_overrides[get_engine] = lambda: database
    return TestClient(app)


def ask_for_bed(
    database: Engine,
    gender: Gender = Gender.NOT_INFORMED,
    specialty: Specialty | None = None,
    hospital_id: UUID = HOSPITAL.id,
) -> UUID:
    patient = Patient(uuid4(), NAME, date(1980, 5, 17), gender)
    request = BedRequest(uuid4(), patient, hospital_id, specialty, NOW)
    with database.begin() as connection:
        SqlAdmissionStore(connection).add_request(request)
    return request.id


def admit(api: TestClient, bed_id: UUID, request_id: UUID, **body: Any) -> tuple[int, Any]:
    response = api.post(
        f"/beds/{bed_id}/admissions", json={"bed_request_id": str(request_id), **body}
    )
    return response.status_code, response.json()


def check(api: TestClient, bed_id: UUID, request_id: UUID) -> tuple[int, Any]:
    response = api.get(
        f"/beds/{bed_id}/admission-check", params={"bed_request_id": str(request_id)}
    )
    return response.status_code, response.json()


def together[T](attempts: list[Callable[[], T]]) -> list[T]:
    """Runs all the attempts at the same time: nobody starts before everybody is ready."""
    ready = Barrier(len(attempts))

    def run(attempt: Callable[[], T]) -> T:
        ready.wait(timeout=30)
        return attempt()

    with ThreadPoolExecutor(len(attempts)) as pool:
        return list(pool.map(run, attempts))


def saved(database: Engine) -> dict[str, int]:
    with database.connect() as connection:
        return {
            "admissions": connection.scalar(select(func.count()).select_from(admissions)) or 0,
            "occupancies": connection.scalar(
                select(func.count())
                .select_from(bed_occupancies)
                .where(bed_occupancies.c.ended_at.is_(None))
            )
            or 0,
            "events": connection.scalar(select(func.count()).select_from(audit_events)) or 0,
            "closed_requests": connection.scalar(
                select(func.count())
                .select_from(bed_requests)
                .where(bed_requests.c.closed_at.is_not(None))
            )
            or 0,
            "occupied_beds": connection.scalar(
                select(func.count()).select_from(beds).where(beds.c.state == BedState.OCCUPIED)
            )
            or 0,
        }


ONE_ADMISSION = {
    "admissions": 1,
    "occupancies": 1,
    "events": 1,
    "closed_requests": 1,
    "occupied_beds": 1,
}
NOTHING = dict.fromkeys(ONE_ADMISSION, 0)


def test_admitting_fills_the_bed_and_empties_the_queue(api: TestClient, database: Engine) -> None:
    request = ask_for_bed(database, Gender.FEMALE, Specialty.INTENSIVE_CARE)
    queue = f"/hospitals/{HOSPITAL.id}/bed-requests"
    waiting = api.get(queue).json()

    code, body = admit(api, ICU_BEDS[0], request)

    assert code == 201, body
    assert [(item["id"], item["patient"]["name"]) for item in waiting] == [(str(request), NAME)]
    assert api.get(queue).json() == []
    occupant = api.get(f"/beds/{ICU_BEDS[0]}/occupant").json()
    assert (occupant["admission_id"], occupant["patient"]["name"]) == (body["id"], NAME)
    floor = api.get(f"/floors/{HOSPITAL.floors[1].id}").json()
    assert floor["departments"][0]["rooms"][0]["beds"][0]["state"] == "occupied"
    assert saved(database) == ONE_ADMISSION
    with database.connect() as connection:
        event = connection.execute(select(audit_events)).one()
    assert (event.actor_role, event.action, event.bed_id, str(event.admission_id)) == (
        "bed_manager",
        "patient_admitted",
        ICU_BEDS[0],
        body["id"],
    )


class NoLockBedStore(SqlBedStore):
    """What happens if somebody forgets the lock: only the unique index is left."""

    lock = SqlBedStore.find


@pytest.mark.parametrize("bed_store", [SqlBedStore, NoLockBedStore])
def test_fifty_requests_for_one_bed_make_one_occupancy(
    database: Engine, bed_store: type[SqlBedStore]
) -> None:
    requests = [ask_for_bed(database) for _ in range(50)]
    read_together = Barrier(50)

    def attempt(request_id: UUID) -> str:
        try:
            with database.begin() as connection:
                store = bed_store(connection)
                if bed_store is NoLockBedStore:
                    # Everybody sees the bed available before anybody writes.
                    store.find(ICU_BEDS[0])
                    read_together.wait(timeout=30)
                admit_patient(
                    AdmitPatient(ICU_BEDS[0], request_id, DEMO_BED_MANAGER, NOW),
                    store,
                    SqlAdmissionStore(connection),
                    SqlAuditLog(connection),
                )
        except Exception as error:
            return type(error).__name__
        return "admitted"

    results = together([lambda r=r: attempt(r) for r in requests])  # type: ignore[misc]

    assert sorted(results) == ["BedNotAvailableError"] * 49 + ["admitted"]
    assert saved(database) == ONE_ADMISSION


def test_fifty_requests_through_the_api_give_49_conflicts(
    api: TestClient, database: Engine
) -> None:
    requests = [ask_for_bed(database) for _ in range(50)]

    results = together([lambda r=r: admit(api, ICU_BEDS[0], r) for r in requests])  # type: ignore[misc]

    refused = [body for code, body in results if code == 409]
    assert sorted(code for code, _ in results) == [201] + [409] * 49
    assert refused == [{"detail": "bed_not_available", "warnings": []}] * 49
    assert saved(database) == ONE_ADMISSION


def test_one_patient_and_many_beds_make_one_admission(api: TestClient, database: Engine) -> None:
    request = ask_for_bed(database)

    results = together([lambda b=b: admit(api, b, request) for b in ICU_BEDS])  # type: ignore[misc]

    refused = [body["detail"] for code, body in results if code == 409]
    assert refused == ["patient_already_admitted"] * (len(ICU_BEDS) - 1)
    assert saved(database) == ONE_ADMISSION


def test_two_genders_racing_for_one_room_still_get_the_warning(
    api: TestClient, database: Engine
) -> None:
    pairs = list(
        zip(
            SHARED_ROOM,
            [ask_for_bed(database, Gender.FEMALE), ask_for_bed(database, Gender.MALE)],
            strict=True,
        )
    )

    results = together([lambda p=p: admit(api, *p) for p in pairs])  # type: ignore[misc]

    assert sorted(code for code, _ in results) == [201, 409]
    assert [body for code, body in results if code == 409] == [
        {"detail": "justification_required", "warnings": ["room_gender"]}
    ]
    assert saved(database) == ONE_ADMISSION


def test_a_warning_needs_a_justification_that_goes_to_the_audit(
    api: TestClient, database: Engine
) -> None:
    request = ask_for_bed(database, specialty=Specialty.SURGERY)
    refusal = {"detail": "justification_required", "warnings": ["department_specialty"]}

    assert check(api, ICU_BEDS[0], request) == (
        200,
        {"refusal": None, "warnings": ["department_specialty"]},
    )
    assert admit(api, ICU_BEDS[0], request) == (409, refusal)
    assert admit(api, ICU_BEDS[0], request, justification="   ") == (409, refusal)
    assert saved(database) == NOTHING
    assert admit(api, ICU_BEDS[0], request, justification=" Única vaga ")[0] == 201

    with database.connect() as connection:
        details = connection.scalar(select(audit_events.c.details))
    assert details == {"warnings": ["department_specialty"], "justification": "Única vaga"}


@pytest.mark.parametrize("state", [s for s in BedState if s is not BedState.AVAILABLE])
def test_only_an_available_bed_receives_a_patient(
    api: TestClient, database: Engine, state: BedState
) -> None:
    request = ask_for_bed(database)
    with database.begin() as connection:
        connection.execute(update(beds).where(beds.c.id == ICU_BEDS[0]).values(state=state))

    assert check(api, ICU_BEDS[0], request) == (
        200,
        {"refusal": "bed_not_available", "warnings": []},
    )
    assert admit(api, ICU_BEDS[0], request, justification="Urgente") == (
        409,
        {"detail": "bed_not_available", "warnings": []},
    )
    assert saved(database)["admissions"] == 0


def test_another_hospital_is_refused_even_with_a_justification(
    api: TestClient, database: Engine
) -> None:
    other = Hospital(uuid4(), "Outro hospital de teste")
    with database.begin() as connection:
        add_hospital(connection, other)
    request = ask_for_bed(database, hospital_id=other.id)

    assert admit(api, ICU_BEDS[0], request, justification="Urgente") == (
        409,
        {"detail": "different_hospital", "warnings": []},
    )
    assert saved(database) == NOTHING


def test_what_does_not_exist_is_not_found(api: TestClient, database: Engine) -> None:
    request = ask_for_bed(database)

    assert admit(api, uuid4(), request) == (404, {"detail": "not_found"})
    assert admit(api, ICU_BEDS[0], uuid4()) == (404, {"detail": "not_found"})
    assert check(api, uuid4(), request) == (404, {"detail": "not_found"})
    assert api.get(f"/beds/{ICU_BEDS[0]}/occupant").status_code == 404


def test_without_the_audit_event_the_bed_stays_available(database: Engine) -> None:
    class BrokenAuditLog:
        def record(self, event: AuditEvent) -> None:
            raise RuntimeError("audit is down")

    request = ask_for_bed(database)

    def admit_without_audit() -> None:
        with database.begin() as connection:
            admit_patient(
                AdmitPatient(ICU_BEDS[0], request, DEMO_BED_MANAGER, NOW),
                SqlBedStore(connection),
                SqlAdmissionStore(connection),
                BrokenAuditLog(),
            )

    with pytest.raises(RuntimeError, match="audit is down"):
        admit_without_audit()

    assert saved(database) == NOTHING


@pytest.mark.parametrize(
    "change",
    [
        "UPDATE audit_events SET actor_name = 'x'",
        "DELETE FROM audit_events",
        "TRUNCATE audit_events",
    ],
)
def test_audit_events_cannot_be_changed(api: TestClient, database: Engine, change: str) -> None:
    admit(api, ICU_BEDS[0], ask_for_bed(database))

    with pytest.raises(DBAPIError, match="cannot be changed"), database.begin() as connection:
        connection.execute(text(change))


def test_a_patient_has_one_open_request(database: Engine) -> None:
    request_id = ask_for_bed(database)

    second = text(
        "INSERT INTO bed_requests (id, patient_id, hospital_id, requested_at)"
        " SELECT gen_random_uuid(), patient_id, hospital_id, now()"
        " FROM bed_requests WHERE id = :id"
    )

    with (
        pytest.raises(DBAPIError, match="uq_bed_requests_open_patient"),
        database.begin() as connection,
    ):
        connection.execute(second, {"id": request_id})


def test_the_database_alone_refuses_a_second_open_row(api: TestClient, database: Engine) -> None:
    request_id = ask_for_bed(database)
    admit(api, ICU_BEDS[0], request_id)
    second_bed = insert(bed_occupancies).from_select(
        ["id", "admission_id", "bed_id", "started_at"],
        select(literal(uuid4()), admissions.c.id, literal(ICU_BEDS[1]), literal(NOW)),
    )
    old_request = uuid4()
    with database.begin() as connection:
        patient = connection.scalar(select(bed_requests.c.patient_id))
        connection.execute(
            insert(bed_requests).values(
                id=old_request,
                patient_id=patient,
                hospital_id=HOSPITAL.id,
                requested_at=NOW,
                closed_at=NOW,
            )
        )
    second_admission = insert(admissions).values(
        id=uuid4(), patient_id=patient, bed_request_id=old_request, admitted_at=NOW
    )

    with (
        pytest.raises(DBAPIError, match="uq_bed_occupancies_open_admission"),
        database.begin() as connection,
    ):
        connection.execute(second_bed)
    with (
        pytest.raises(DBAPIError, match="uq_admissions_open_patient"),
        database.begin() as connection,
    ):
        connection.execute(second_admission)


def test_the_name_of_the_patient_never_reaches_logs_or_errors(
    api: TestClient, database: Engine, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    request_id = ask_for_bed(database)
    admit(api, ICU_BEDS[0], request_id)
    admit(api, ICU_BEDS[0], ask_for_bed(database))
    with database.connect() as connection:
        request = SqlAdmissionStore(connection).find_request(request_id)
    assert request is not None
    repeated = replace(request, id=uuid4())

    def add_again() -> None:
        with database.begin() as connection:
            SqlAdmissionStore(connection).add_request(repeated)

    with pytest.raises(DBAPIError) as error:
        add_again()

    assert NAME not in caplog.text
    assert NAME not in str(error.value)
    assert get_engine().hide_parameters
