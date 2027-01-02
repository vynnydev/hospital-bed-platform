import logging
from collections.abc import Callable
from threading import Barrier
from typing import Any
from uuid import UUID, uuid4

import pytest
from conftest import run_migrations, schema_version
from fastapi.testclient import TestClient
from sqlalchemy import Engine, insert, select, update
from sqlalchemy.exc import DBAPIError, IntegrityError
from support import BED, HOSPITAL, NAME, NOW, admit, ask_for_bed, together

from bed_service.modules.admissions.application.discharge_patient import (
    Request,
    confirm_departure,
)
from bed_service.modules.admissions.domain.discharge import (
    DepartureReason,
    DischargeRefusedError,
)
from bed_service.modules.admissions.infrastructure.admission_store import SqlAdmissionStore
from bed_service.modules.admissions.infrastructure.tables import (
    admissions,
    bed_occupancies,
    bed_requests,
)
from bed_service.modules.admissions.infrastructure.transfer_store import SqlTransferStore
from bed_service.modules.audit.application.audit_log import DEMO_NURSE
from bed_service.modules.audit.domain.audit_event import AuditAction, AuditEvent
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.audit.infrastructure.tables import audit_events
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.domain.placed_bed import PlacedBed
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.beds.infrastructure.registry import add_hospital
from bed_service.modules.beds.infrastructure.reservation_store import SqlReservationStore
from bed_service.modules.beds.infrastructure.tables import beds
from bed_service.modules.housekeeping.domain.cleaning import CLEANING_STATES
from bed_service.modules.housekeeping.infrastructure.cleaning_store import SqlCleaningStore
from bed_service.modules.housekeeping.infrastructure.tables import cleaning_tasks

pytestmark = pytest.mark.integration

QUEUE = f"/hospitals/{HOSPITAL.id}/cleaning-tasks"
SHARED_ROOM = [bed.id for bed in HOSPITAL.floors[1].departments[1].rooms[0].beds]


def change(api: TestClient, admission_id: str, what: str, **body: Any) -> tuple[int, Any]:
    response = api.post(f"/admissions/{admission_id}/{what}", json=body)
    return response.status_code, response.json()


def admitted(api: TestClient, database: Engine, bed_id: UUID = BED) -> str:
    code, body = admit(api, bed_id, ask_for_bed(database))
    assert code == 201, body
    admission_id: str = body["id"]
    return admission_id


def saved(database: Engine) -> tuple[str, list[str | None], list[str]]:
    """State of the bed, how each admission ended and the audit actions.

    An occupied bed has one open occupancy, of an open admission, and a bed in cleaning has one
    open task. No constraint covers all of it, so it is checked after everything that happens here.
    """
    with database.connect() as connection:

        def beds_in(*states: BedState) -> list[UUID]:
            found = connection.scalars(select(beds.c.id).where(beds.c.state.in_(states)))
            return sorted(found)

        open_stays = connection.execute(
            select(bed_occupancies.c.bed_id, bed_occupancies.c.admission_id).where(
                bed_occupancies.c.ended_at.is_(None)
            )
        ).all()
        open_admissions = connection.scalars(
            select(admissions.c.id).where(admissions.c.closed_at.is_(None))
        ).all()
        open_tasks = connection.scalars(
            select(cleaning_tasks.c.bed_id).where(cleaning_tasks.c.closed_at.is_(None))
        ).all()
        assert sorted(stay.bed_id for stay in open_stays) == beds_in(BedState.OCCUPIED)
        assert sorted(stay.admission_id for stay in open_stays) == sorted(open_admissions)
        assert sorted(open_tasks) == beds_in(*CLEANING_STATES)

        state = connection.scalar(select(beds.c.state).where(beds.c.id == BED))
        assert state is not None
        ends = connection.scalars(select(admissions.c.departure_reason).order_by(admissions.c.id))
        actions = connection.scalars(select(audit_events.c.action).order_by(audit_events.c.id))
        return state.value, list(ends), [action.value for action in actions]


def test_the_bed_goes_from_one_patient_to_the_next(api: TestClient, database: Engine) -> None:
    first = admitted(api, database)
    done = (200, {"id": first})

    assert change(api, first, "expected-discharge", date="2099-01-02") == done
    assert change(api, first, "discharge") == done
    occupant = api.get(f"/beds/{BED}/occupant").json()
    assert occupant["expected_discharge_date"] == "2099-01-02"
    assert occupant["discharge_ordered_at"]
    assert saved(database)[0] == "occupied"
    assert change(api, first, "discharge/cancel", reason=" Febre à tarde ") == done
    assert api.get(f"/beds/{BED}/occupant").json()["discharge_ordered_at"] is None
    assert change(api, first, "discharge") == done
    assert change(api, first, "departure", reason="discharge") == done

    assert api.get(f"/beds/{BED}/occupant").status_code == 404
    with database.connect() as connection:
        left_at = connection.scalar(select(admissions.c.closed_at))
        assert left_at == connection.scalar(select(bed_occupancies.c.ended_at))
        # The wait counts from the departure.
        assert left_at == connection.scalar(select(cleaning_tasks.c.waiting_since))
        events = connection.execute(select(audit_events).order_by(audit_events.c.id)).all()
    [task] = api.get(QUEUE).json()
    assert [(e.actor_role, str(e.admission_id), e.details) for e in events[1:]] == [
        ("nursing", first, {"from": None, "to": "2099-01-02"}),
        ("nursing", first, {}),
        ("nursing", first, {"reason": "Febre à tarde"}),
        ("nursing", first, {}),
        ("nursing", first, {"reason": "discharge", "cleaning_task_id": task["id"]}),
    ]
    assert NAME not in str(events)

    for step in ("start", "finish", "release"):
        assert admit(api, BED, ask_for_bed(database))[1]["detail"] == "bed_not_available"
        assert api.post(f"/cleaning-tasks/{task['id']}/{step}").status_code == 200
    admitted(api, database)
    state, ends, _ = saved(database)
    assert (state, ends) == ("occupied", ["discharge", None])


@pytest.mark.parametrize("reason", [r.value for r in DepartureReason])
def test_every_reason_sends_the_bed_to_cleaning(
    api: TestClient, database: Engine, reason: str
) -> None:
    admission_id = admitted(api, database)
    change(api, admission_id, "discharge")

    assert change(api, admission_id, "departure", reason=reason)[0] == 200

    actions = ["patient_admitted", "discharge_ordered", "patient_departed"]
    assert saved(database) == ("awaiting_cleaning", [reason], actions)


def test_a_patient_who_comes_back_has_a_new_admission(api: TestClient, database: Engine) -> None:
    first = admitted(api, database)
    change(api, first, "departure", reason="withdrawal")
    request_id = uuid4()
    with database.begin() as connection:
        patient_id = connection.scalar(select(bed_requests.c.patient_id))
        connection.execute(
            insert(bed_requests).values(
                id=request_id, patient_id=patient_id, hospital_id=HOSPITAL.id, requested_at=NOW
            )
        )

    code, body = admit(api, SHARED_ROOM[0], request_id)

    assert (code, body["id"] != first) == (201, True)
    assert saved(database)[1] == ["withdrawal", None]


def test_what_is_refused_changes_nothing(api: TestClient, database: Engine) -> None:
    admission_id = admitted(api, database)
    before = saved(database)

    for what, body, detail in (
        ("departure", {"reason": "discharge"}, "discharge_not_ordered"),
        ("discharge/cancel", {"reason": "Febre"}, "discharge_not_ordered"),
        ("expected-discharge", {"date": "2020-01-01"}, "invalid_date"),
    ):
        assert change(api, admission_id, what, **body) == (409, {"detail": detail})
    for what, body in (
        ("departure", {"reason": "unknown"}),
        ("departure", {}),
        ("expected-discharge", {"date": "31/12/2026"}),
        ("expected-discharge", {}),
        ("discharge/cancel", {"reason": "x" * 501}),
    ):
        assert change(api, admission_id, what, **body)[0] == 422
    missing = (404, {"detail": "not_found"})
    assert change(api, str(uuid4()), "discharge") == missing
    assert saved(database) == before

    change(api, admission_id, "discharge")
    for body in ({}, {"reason": "  "}):
        refused = change(api, admission_id, "discharge/cancel", **body)
        assert refused == (409, {"detail": "reason_required"})
    change(api, admission_id, "departure", reason="death")
    assert change(api, admission_id, "discharge") == (409, {"detail": "admission_closed"})


def test_many_departures_at_the_same_time_make_one(api: TestClient, database: Engine) -> None:
    admission_id = admitted(api, database)

    results = together([lambda: change(api, admission_id, "departure", reason="evasion")] * 20)

    assert sorted(code for code, _ in results) == [200] + [409] * 19
    actions = ["patient_admitted", "patient_departed"]
    assert saved(database) == ("awaiting_cleaning", ["evasion"], actions)


def test_without_the_lock_the_index_still_allows_one_departure(
    api: TestClient, database: Engine
) -> None:
    admission_id = UUID(admitted(api, database))
    read_together = Barrier(10)

    class NoLockBedStore(SqlBedStore):
        def lock(self, bed_id: UUID) -> PlacedBed | None:
            read_together.wait(timeout=30)
            return self.find(bed_id)

    def attempt() -> str:
        try:
            with database.begin() as connection:
                confirm_departure(
                    Request(admission_id, DEMO_NURSE, NOW),
                    DepartureReason.EVASION,
                    NoLockBedStore(connection),
                    SqlAdmissionStore(connection),
                    SqlCleaningStore(connection),
                    SqlReservationStore(connection),
                    SqlTransferStore(connection),
                    SqlAuditLog(connection),
                )
        except IntegrityError, DischargeRefusedError:
            return "refused"
        return "departed"

    assert sorted(together([attempt] * 10)) == ["departed"] + ["refused"] * 9
    actions = ["patient_admitted", "patient_departed"]
    assert saved(database) == ("awaiting_cleaning", ["evasion"], actions)


def test_leaving_and_cancelling_the_discharge_have_one_winner(
    api: TestClient, database: Engine
) -> None:
    admission_id = admitted(api, database)
    change(api, admission_id, "discharge")
    attempts: list[Callable[[], tuple[int, Any]]] = [
        *[lambda: change(api, admission_id, "departure", reason="discharge")] * 10,
        *[lambda: change(api, admission_id, "discharge/cancel", reason="Febre")] * 10,
    ]

    results = together(attempts)

    assert sorted(code for code, _ in results) == [200] + [409] * 19
    left = any(code == 200 for code, _ in results[:10])
    state, ends, actions = saved(database)
    assert (state, ends, actions[-1]) == (
        ("awaiting_cleaning", ["discharge"], "patient_departed")
        if left
        else ("occupied", [None], "discharge_cancelled")
    )


def test_nobody_enters_the_bed_while_the_patient_leaves(api: TestClient, database: Engine) -> None:
    admission_id = admitted(api, database)
    requests = [ask_for_bed(database) for _ in range(10)]

    left, *refused = together(
        [
            lambda: change(api, admission_id, "departure", reason="death"),
            *[lambda r=r: admit(api, BED, r) for r in requests],
        ]
    )

    assert left[0] == 200
    assert [body["detail"] for _, body in refused] == ["bed_not_available"] * 10
    assert saved(database)[:2] == ("awaiting_cleaning", ["death"])


def test_two_patients_of_one_room_leave_at_the_same_time(api: TestClient, database: Engine) -> None:
    stays = [admitted(api, database, bed_id) for bed_id in SHARED_ROOM]

    results = together(
        [lambda s=s: change(api, s, "departure", reason="external_transfer") for s in stays]  # type: ignore[misc]
    )

    assert [code for code, _ in results] == [200] * len(stays)
    assert saved(database)[1] == ["external_transfer"] * len(stays)


def test_without_the_audit_event_the_patient_is_still_in_the_bed(
    api: TestClient, database: Engine
) -> None:
    class BrokenAuditLog:
        def record(self, event: AuditEvent) -> None:
            raise RuntimeError("audit is down")

    admission_id = admitted(api, database)
    before = saved(database)

    def leave_without_audit() -> None:
        with database.begin() as connection:
            confirm_departure(
                Request(UUID(admission_id), DEMO_NURSE, NOW),
                DepartureReason.DEATH,
                SqlBedStore(connection),
                SqlAdmissionStore(connection),
                SqlCleaningStore(connection),
                SqlReservationStore(connection),
                SqlTransferStore(connection),
                BrokenAuditLog(),
            )

    with pytest.raises(RuntimeError, match="audit is down"):
        leave_without_audit()

    assert saved(database) == before


def test_the_database_refuses_a_closed_admission_without_a_reason(
    api: TestClient, database: Engine
) -> None:
    admitted(api, database)

    with (
        pytest.raises(DBAPIError, match="ck_admissions_closed_with_reason"),
        database.begin() as connection,
    ):
        connection.execute(update(admissions).values(closed_at=NOW))


@pytest.mark.parametrize("action", [a for a in AuditAction if a.startswith(("disc", "patient"))])
def test_events_about_a_patient_need_the_admission(database: Engine, action: AuditAction) -> None:
    event = AuditEvent(actor=DEMO_NURSE, action=action, occurred_at=NOW, bed_id=BED)

    with (
        pytest.raises(DBAPIError, match="ck_audit_events_admission_known"),
        database.begin() as connection,
    ):
        SqlAuditLog(connection).record(event)


def test_names_and_reasons_never_reach_the_logs(
    api: TestClient, database: Engine, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    admission_id = admitted(api, database)

    change(api, admission_id, "discharge")
    change(api, admission_id, "discharge/cancel", reason="Texto que ninguém pode ver no log")
    change(api, admission_id, "departure", reason="death")

    assert NAME not in caplog.text
    assert "ninguém" not in caplog.text


def test_a_patient_admitted_before_the_migration_can_leave(
    engine: Engine, client: TestClient
) -> None:
    run_migrations(engine, "base")
    run_migrations(engine, "0004")
    with engine.begin() as connection:
        add_hospital(connection, HOSPITAL)
    request_id = ask_for_bed(engine)
    with engine.begin() as connection:
        # Only the tables of that time: admitting today also reads the reservations.
        store = SqlAdmissionStore(connection)
        request = store.find_request(request_id)
        assert request is not None
        admission_id = str(store.open_admission(request, BED, NOW))
        SqlBedStore(connection).change_state(BED, BedState.OCCUPIED)

    run_migrations(engine, "head")

    occupant = client.get(f"/beds/{BED}/occupant").json()
    assert occupant["admission_id"] == admission_id
    assert occupant["expected_discharge_date"] is occupant["discharge_ordered_at"] is None
    assert change(client, admission_id, "departure", reason="evasion")[0] == 200
    assert saved(engine)[:2] == ("awaiting_cleaning", ["evasion"])


def test_the_migration_is_not_undone_after_a_discharge(
    api: TestClient, engine: Engine, database: Engine
) -> None:
    change(api, admitted(api, database), "discharge")
    before = saved(database), schema_version(engine)

    with pytest.raises(DBAPIError):
        run_migrations(engine, "base")

    assert (saved(database), schema_version(engine)) == before
