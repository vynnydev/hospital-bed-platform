import logging
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from threading import Barrier
from typing import Any
from uuid import UUID, uuid4

import pytest
from conftest import run_migrations, schema_version
from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, select, update
from sqlalchemy.exc import DBAPIError
from support import BED, HOSPITAL, NAME, admit, ask_for_bed, block, together

from bed_service.modules.admissions.application.reserve_bed import (
    ReserveBed,
    cancel_reservation,
    reserve_bed,
)
from bed_service.modules.admissions.infrastructure.admission_store import SqlAdmissionStore
from bed_service.modules.admissions.infrastructure.tables import admissions
from bed_service.modules.audit.application.audit_log import DEMO_BED_MANAGER
from bed_service.modules.audit.domain.audit_event import AuditEvent
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.audit.infrastructure.tables import audit_events
from bed_service.modules.beds.domain.placed_bed import BedNotAvailableError
from bed_service.modules.beds.domain.reservation import ReservationRefusedError
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.beds.infrastructure.reservation_store import SqlReservationStore
from bed_service.modules.beds.infrastructure.tables import bed_reservations, beds

pytestmark = pytest.mark.integration

FLOOR = HOSPITAL.floors[1]
BEDS = [bed.id for area in FLOOR.departments for room in area.rooms for bed in room.beds]
OTHER_BED = next(bed_id for bed_id in BEDS if bed_id != BED)
REASON = "Chegada prevista para as 10h"


def reserve(
    api: TestClient, bed_id: UUID, request_id: UUID, reason: str = REASON, **body: Any
) -> tuple[int, Any]:
    response = api.post(
        f"/beds/{bed_id}/reservation",
        json={"bed_request_id": str(request_id), "reason": reason, **body},
    )
    return response.status_code, response.json()


def reserved(api: TestClient, bed_id: UUID, request_id: UUID) -> str:
    code, body = reserve(api, bed_id, request_id)
    assert code == 201, body
    reservation_id: str = body["id"]
    return reservation_id


def cancel(api: TestClient, reservation_id: str, reason: str = "Mudou de plano") -> tuple[int, Any]:
    response = api.post(f"/reservations/{reservation_id}/cancel", json={"reason": reason})
    return response.status_code, response.json()


def expire(database: Engine, reservation_id: str) -> datetime:
    """Moves the reservation to the past, so no test waits for the time to pass."""
    with database.begin() as connection:
        deadline: datetime = connection.execute(
            update(bed_reservations)
            .where(bed_reservations.c.id == UUID(reservation_id))
            .values(
                reserved_at=func.now() - timedelta(hours=3),
                expires_at=func.now() - timedelta(hours=1),
            )
            .returning(bed_reservations.c.expires_at)
        ).scalar_one()
    return deadline


def on_the_map(api: TestClient, bed_id: UUID) -> str:
    floor = api.get(f"/floors/{FLOOR.id}").json()
    [state] = [
        bed["state"]
        for area in floor["departments"]
        for room in area["rooms"]
        for bed in room["beds"]
        if bed["id"] == str(bed_id)
    ]
    found: str = state
    return found


def saved(api: TestClient, database: Engine, bed_id: UUID = BED) -> tuple[str, list[str | None]]:
    """State of the bed and how each reservation ended.

    The map and the actions must agree, so it is checked after everything that happens here.
    """
    with database.connect() as connection:
        bed = SqlBedStore(connection).find(bed_id)
        assert bed is not None
        outcomes = connection.scalars(
            select(bed_reservations.c.outcome).order_by(bed_reservations.c.id)
        ).all()
        # Nobody is in a bed that still has an active reservation.
        held_and_occupied = connection.scalar(
            select(func.count())
            .select_from(bed_reservations.join(beds))
            .where(bed_reservations.c.ended_at.is_(None), beds.c.state == "occupied")
        )
    assert held_and_occupied == 0
    assert on_the_map(api, bed_id) == bed.state
    return bed.state.value, [outcome.value if outcome else None for outcome in outcomes]


def actions(database: Engine) -> list[str]:
    with database.connect() as connection:
        found = connection.scalars(select(audit_events.c.action).order_by(audit_events.c.id))
        return [action.value for action in found]


def test_a_bed_is_held_for_one_patient(api: TestClient, database: Engine) -> None:
    request, other = ask_for_bed(database), ask_for_bed(database)

    code, body = reserve(api, BED, request, reason=f" {REASON} ")

    assert code == 201, body
    held = api.get(f"/beds/{BED}/reservation").json()
    assert (held["id"], held["bed_request_id"], held["reason"], held["patient"]["name"]) == (
        body["id"],
        str(request),
        REASON,
        NAME,
    )
    start, end = (datetime.fromisoformat(held[key]) for key in ("reserved_at", "expires_at"))
    assert end - start == timedelta(hours=2)
    waiting = {r["id"]: r for r in api.get(f"/hospitals/{HOSPITAL.id}/bed-requests").json()}
    assert waiting[str(other)]["reservation"] is None
    assert waiting[str(request)]["reservation"] == {
        "reservation_id": body["id"],
        "bed_id": str(BED),
        "expires_at": held["expires_at"],
    }
    assert saved(api, database) == ("reserved", [None])
    assert admit(api, BED, other)[1]["detail"] == "bed_not_available"
    assert block(api) == (409, {"detail": "bed_reserved"})
    elsewhere = api.get(
        f"/beds/{OTHER_BED}/admission-check", params={"bed_request_id": str(request)}
    )
    assert elsewhere.json()["refusal"] == "reserved_elsewhere"
    assert admit(api, OTHER_BED, request)[1]["detail"] == "reserved_elsewhere"
    assert reserve(api, OTHER_BED, request) == (409, {"detail": "patient_already_reserved"})

    assert admit(api, BED, request)[0] == 201

    assert saved(api, database) == ("occupied", ["fulfilled"])
    assert api.get(f"/beds/{BED}/reservation").status_code == 404
    with database.connect() as connection:
        events = connection.execute(select(audit_events).order_by(audit_events.c.id)).all()
    assert [(e.actor_role, e.action, e.details["reservation_id"]) for e in events] == [
        ("bed_manager", "bed_reserved", body["id"]),
        ("bed_manager", "patient_admitted", body["id"]),
    ]
    assert NAME not in str(events)


def test_a_cancelled_reservation_frees_the_bed(api: TestClient, database: Engine) -> None:
    first = reserved(api, BED, ask_for_bed(database))
    assert cancel(api, first, reason="  ") == (409, {"detail": "reason_required"})

    assert cancel(api, first) == (200, {"id": first})

    assert saved(api, database) == ("available", ["cancelled"])
    assert cancel(api, first) == (409, {"detail": "reservation_ended"})
    assert cancel(api, str(uuid4())) == (404, {"detail": "not_found"})
    reserved(api, BED, ask_for_bed(database))
    assert actions(database) == ["bed_reserved", "bed_unreserved", "bed_reserved"]


def test_what_is_refused_changes_nothing(api: TestClient, database: Engine) -> None:
    request = ask_for_bed(database)

    assert reserve(api, BED, request, reason=" ") == (409, {"detail": "reason_required"})
    for minutes in (0, 1441):
        refused = reserve(api, BED, request, minutes=minutes)
        assert refused == (409, {"detail": "invalid_duration"})
    for body in ({"minutes": "many"}, {"reason": "x" * 501}, {"reason": "a\x00b"}):
        assert reserve(api, BED, request, **body)[0] == 422
    missing = (404, {"detail": "not_found"})
    assert reserve(api, uuid4(), request) == reserve(api, BED, uuid4()) == missing
    assert api.get(f"/beds/{uuid4()}/reservation").status_code == 404

    assert saved(api, database) == ("available", [])
    assert actions(database) == []


def test_an_expired_reservation_does_not_hold_the_bed(api: TestClient, database: Engine) -> None:
    request, other = ask_for_bed(database), ask_for_bed(database)
    reservation_id = reserved(api, BED, request)
    deadline = expire(database, reservation_id)

    # Nothing ran since the deadline, and the bed is already free.
    assert saved(api, database) == ("available", [None])
    assert api.get(f"/beds/{BED}/reservation").status_code == 404
    waiting = api.get(f"/hospitals/{HOSPITAL.id}/bed-requests").json()
    assert [r["reservation"] for r in waiting] == [None, None]
    assert cancel(api, reservation_id) == (409, {"detail": "reservation_ended"})
    assert admit(api, BED, other)[0] == 201

    assert saved(api, database) == ("occupied", ["expired"])
    with database.connect() as connection:
        ended_at = connection.scalar(select(bed_reservations.c.ended_at))
        event = connection.execute(
            select(audit_events).where(audit_events.c.action == "reservation_expired")
        ).one()
    assert ended_at == event.occurred_at == deadline
    assert (event.actor_role, event.details) == ("system", {"reservation_id": reservation_id})


def test_an_expired_reservation_does_not_prevent_a_block(api: TestClient, database: Engine) -> None:
    expire(database, reserved(api, BED, ask_for_bed(database)))

    assert block(api)[0] == 201

    assert saved(api, database) == ("blocked", ["expired"])


def test_the_deadline_passes_while_the_admission_waits(api: TestClient, database: Engine) -> None:
    reservation_id, other = reserved(api, BED, ask_for_bed(database)), ask_for_bed(database)
    with ThreadPoolExecutor(1) as pool:
        with database.begin() as holder:
            SqlBedStore(holder).lock(BED)
            admission = pool.submit(admit, api, BED, other)
            time.sleep(0.5)
            # It started while the reservation was active, and still waits for the bed.
            assert not admission.done()
            expire(database, reservation_id)
        assert admission.result(timeout=30)[0] == 201

    assert saved(api, database) == ("occupied", ["expired"])


def test_many_reservations_of_one_bed_make_one(api: TestClient, database: Engine) -> None:
    requests = [ask_for_bed(database) for _ in range(20)]

    results = together([lambda r=r: reserve(api, BED, r) for r in requests])  # type: ignore[misc]

    assert sorted(code for code, _ in results) == [201] + [409] * 19
    assert saved(api, database) == ("reserved", [None])
    assert actions(database) == ["bed_reserved"]


class NoLockBedStore(SqlBedStore):
    """What happens if somebody forgets the lock: only the unique index is left."""

    lock = SqlBedStore.find


def test_without_the_lock_the_index_still_allows_one_reservation(
    api: TestClient, database: Engine
) -> None:
    read_together = Barrier(10)

    def attempt(request_id: UUID) -> str:
        try:
            with database.begin() as connection:
                store = NoLockBedStore(connection)
                # Everybody sees the bed available before anybody writes.
                store.find(BED)
                read_together.wait(timeout=30)
                reserve_bed(
                    ReserveBed(BED, request_id, DEMO_BED_MANAGER, REASON),
                    store,
                    SqlAdmissionStore(connection),
                    SqlReservationStore(connection),
                    SqlAuditLog(connection),
                )
        except BedNotAvailableError, ReservationRefusedError:
            return "refused"
        return "reserved"

    requests = [ask_for_bed(database) for _ in range(10)]
    results = together([lambda r=r: attempt(r) for r in requests])  # type: ignore[misc]

    assert sorted(results) == ["refused"] * 9 + ["reserved"]
    assert saved(api, database) == ("reserved", [None])


def test_one_patient_in_many_beds_has_one_reservation(api: TestClient, database: Engine) -> None:
    request = ask_for_bed(database)
    chosen = BEDS[:10]

    results = together([lambda b=b: reserve(api, b, request) for b in chosen])  # type: ignore[misc]

    assert sorted(code for code, _ in results) == [201] + [409] * (len(chosen) - 1)
    assert {body["detail"] for code, body in results if code == 409} == {"patient_already_reserved"}
    assert actions(database) == ["bed_reserved"]


def test_reserving_and_admitting_another_have_one_winner(api: TestClient, database: Engine) -> None:
    requests = [ask_for_bed(database) for _ in range(20)]
    attempts: list[Callable[[], tuple[int, Any]]] = [
        *[lambda r=r: reserve(api, BED, r) for r in requests[:10]],
        *[lambda r=r: admit(api, BED, r) for r in requests[10:]],
    ]

    results = together(attempts)

    assert sorted(code for code, _ in results) == [201] + [409] * 19
    was_reserved = any(code == 201 for code, _ in results[:10])
    assert saved(api, database) == (("reserved", [None]) if was_reserved else ("occupied", []))


def test_reserving_and_blocking_have_one_winner(api: TestClient, database: Engine) -> None:
    requests = [ask_for_bed(database) for _ in range(10)]
    attempts: list[Callable[[], tuple[int, Any]]] = [
        *[lambda r=r: reserve(api, BED, r) for r in requests],
        *[lambda: block(api)] * 10,
    ]

    results = together(attempts)

    assert sorted(code for code, _ in results) == [201] + [409] * 19
    was_reserved = any(code == 201 for code, _ in results[:10])
    assert saved(api, database) == (("reserved", [None]) if was_reserved else ("blocked", []))


def test_cancelling_and_arriving_end_the_reservation_once(
    api: TestClient, database: Engine
) -> None:
    request = ask_for_bed(database)
    reservation_id = reserved(api, BED, request)
    attempts: list[Callable[[], tuple[int, Any]]] = [
        *[lambda: cancel(api, reservation_id)] * 10,
        lambda: admit(api, BED, request),
    ]

    *cancelled, arrived = together(attempts)

    # Either way the patient gets in: a cancelled bed is available.
    assert arrived[0] == 201
    times_cancelled = [code for code, _ in cancelled].count(200)
    expected = ["cancelled"] if times_cancelled else ["fulfilled"]
    assert times_cancelled <= 1
    assert saved(api, database) == ("occupied", expected)
    assert actions(database).count("bed_unreserved") == times_cancelled


def test_an_expired_reservation_ends_once(api: TestClient, database: Engine) -> None:
    request = ask_for_bed(database)
    expire(database, reserved(api, BED, request))
    others = [ask_for_bed(database) for _ in range(10)]

    # Some use the bed, and one only uses the patient, without the lock of that bed.
    results = together(
        [
            *[lambda r=r: reserve(api, BED, r) for r in others],
            lambda: reserve(api, OTHER_BED, request),
        ]
    )

    assert [code for code, _ in results].count(201) == 2
    assert saved(api, database) == ("reserved", ["expired", None, None])
    assert actions(database).count("reservation_expired") == 1


def test_two_patients_exchange_expired_beds(api: TestClient, database: Engine) -> None:
    first, second = ask_for_bed(database), ask_for_bed(database)
    expire(database, reserved(api, BED, first))
    expire(database, reserved(api, OTHER_BED, second))

    results = together([lambda: reserve(api, OTHER_BED, first), lambda: reserve(api, BED, second)])

    assert [code for code, _ in results] == [201, 201]
    assert saved(api, database) == ("reserved", ["expired", "expired", None, None])
    assert actions(database).count("reservation_expired") == 2


def test_without_the_audit_event_nothing_changes(api: TestClient, database: Engine) -> None:
    class BrokenAuditLog:
        def record(self, event: AuditEvent) -> None:
            raise RuntimeError("audit is down")

    def reserve_without_audit() -> None:
        with database.begin() as connection:
            reserve_bed(
                ReserveBed(BED, request, DEMO_BED_MANAGER, REASON),
                SqlBedStore(connection),
                SqlAdmissionStore(connection),
                SqlReservationStore(connection),
                BrokenAuditLog(),
            )

    def cancel_without_audit() -> None:
        with database.begin() as connection:
            cancel_reservation(
                UUID(reservation_id),
                "Mudou de plano",
                DEMO_BED_MANAGER,
                SqlBedStore(connection),
                SqlReservationStore(connection),
                BrokenAuditLog(),
            )

    request = ask_for_bed(database)
    with pytest.raises(RuntimeError, match="audit is down"):
        reserve_without_audit()
    assert saved(api, database) == ("available", [])

    reservation_id = reserved(api, BED, request)
    with pytest.raises(RuntimeError, match="audit is down"):
        cancel_without_audit()
    assert saved(api, database) == ("reserved", [None])


def test_the_database_never_saves_a_reserved_bed(database: Engine) -> None:
    with (
        pytest.raises(DBAPIError, match="ck_beds_state_not_reserved"),
        database.begin() as connection,
    ):
        connection.execute(update(beds).where(beds.c.id == BED).values(state="reserved"))


def test_names_and_reasons_never_reach_the_logs(
    api: TestClient, database: Engine, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    request = ask_for_bed(database)

    code, body = reserve(api, BED, request, reason="Texto que ninguém pode ver no log")
    assert code == 201
    reserve(api, BED, request, reason="Texto que ninguém pode ver no log")
    cancel(api, body["id"], reason="Texto que ninguém pode ver no log")

    assert NAME not in caplog.text
    assert "ninguém" not in caplog.text


def test_a_patient_who_is_in_a_bed_has_no_reservation(api: TestClient, database: Engine) -> None:
    request = ask_for_bed(database)
    assert admit(api, BED, request)[0] == 201

    refused = reserve(api, OTHER_BED, request)

    assert refused == (409, {"detail": "patient_already_admitted"})
    with database.connect() as connection:
        assert connection.scalar(select(func.count()).select_from(admissions)) == 1


def test_the_migration_is_not_undone_after_a_reservation(
    api: TestClient, engine: Engine, database: Engine
) -> None:
    reserved(api, BED, ask_for_bed(database))
    before = saved(api, database), schema_version(engine)

    with pytest.raises(DBAPIError):
        run_migrations(engine, "base")

    assert (saved(api, database), schema_version(engine)) == before
