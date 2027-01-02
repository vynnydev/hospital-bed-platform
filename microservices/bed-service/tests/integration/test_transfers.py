"""Transfers between beds of one hospital, with the real database."""

import logging
from collections.abc import Callable
from datetime import timedelta
from threading import Barrier
from typing import Any
from uuid import UUID, uuid4

import pytest
from conftest import run_migrations, schema_version
from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, insert, select, update
from sqlalchemy.exc import DBAPIError
from support import BED, HOSPITAL, NAME, NOW, admit, ask_for_bed, block, together

from bed_service.modules.admissions.application.transfer_patient import (
    ApproveTransfer,
    EndTransfer,
    RequestTransfer,
    Stores,
    approve_transfer,
    cancel_transfer,
    request_transfer,
)
from bed_service.modules.admissions.domain.admission import Gender
from bed_service.modules.admissions.domain.transfer import TransferRefusedError
from bed_service.modules.admissions.infrastructure.admission_store import SqlAdmissionStore
from bed_service.modules.admissions.infrastructure.tables import (
    admissions,
    bed_occupancies,
    bed_transfers,
)
from bed_service.modules.admissions.infrastructure.transfer_store import SqlTransferStore
from bed_service.modules.audit.application.audit_log import DEMO_BED_MANAGER, DEMO_NURSE, AuditLog
from bed_service.modules.audit.domain.audit_event import AuditEvent
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.audit.infrastructure.tables import audit_events
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.beds.infrastructure.reservation_store import SqlReservationStore
from bed_service.modules.beds.infrastructure.tables import bed_reservations, beds
from bed_service.modules.housekeeping.infrastructure.tables import cleaning_tasks

pytestmark = pytest.mark.integration

FLOOR = HOSPITAL.floors[1]
# Rooms with one bed each, and then two rooms with two beds.
SINGLE = [room.beds[0].id for room in FLOOR.departments[0].rooms]
ROOM, OTHER_ROOM = ([bed.id for bed in room.beds] for room in FLOOR.departments[1].rooms[:2])
FREE = SINGLE[-1]
REASON = "Ar-condicionado do quarto com defeito"
LIST = f"/hospitals/{HOSPITAL.id}/transfers"

type Answer = tuple[int, Any]


def admitted(
    api: TestClient, database: Engine, bed_id: UUID = BED, gender: Gender = Gender.NOT_INFORMED
) -> str:
    code, body = admit(api, bed_id, ask_for_bed(database, gender), justification="Teste")
    assert code == 201, body
    admission_id: str = body["id"]
    return admission_id


def ask(api: TestClient, admission_id: str, reason: str = REASON, **body: Any) -> Answer:
    response = api.post(f"/admissions/{admission_id}/transfers", json={"reason": reason, **body})
    return response.status_code, response.json()


def asked(api: TestClient, admission_id: str, **body: Any) -> str:
    code, answer = ask(api, admission_id, **body)
    assert code == 201, answer
    transfer_id: str = answer["id"]
    return transfer_id


def approve(api: TestClient, transfer_id: str, bed_id: UUID = FREE, **body: Any) -> Answer:
    response = api.post(f"/transfers/{transfer_id}/approve", json={"bed_id": str(bed_id), **body})
    return response.status_code, response.json()


def approved(api: TestClient, transfer_id: str, bed_id: UUID = FREE, **body: Any) -> str:
    code, answer = approve(api, transfer_id, bed_id, **body)
    assert code == 200, answer
    reservation_id: str = answer["reservation_id"]
    return reservation_id


def end(api: TestClient, transfer_id: str, how: str, reason: str = "Mudou de plano") -> Answer:
    response = api.post(f"/transfers/{transfer_id}/{how}", json={"reason": reason})
    return response.status_code, response.json()


def depart(api: TestClient, admission_id: str, reason: str = "death") -> Answer:
    response = api.post(f"/admissions/{admission_id}/departure", json={"reason": reason})
    return response.status_code, response.json()


def refused(reason: str) -> Answer:
    return 409, {"detail": reason, "warnings": []}


def expire(database: Engine, reservation_id: str) -> None:
    """Moves the reservation to the past, so no test waits for the time to pass."""
    with database.begin() as connection:
        connection.execute(
            update(bed_reservations)
            .where(bed_reservations.c.id == UUID(reservation_id))
            .values(
                reserved_at=func.now() - timedelta(hours=3),
                expires_at=func.now() - timedelta(hours=1),
            )
        )


def saved(api: TestClient, database: Engine) -> dict[str, str]:
    """State of each transfer in the list, and what must always be true in the database."""
    with database.connect() as connection:

        def ids(column: Any, *conditions: Any) -> list[Any]:
            return sorted(connection.scalars(select(column).where(*conditions)))

        is_open = bed_occupancies.c.ended_at.is_(None)
        # Who is admitted is in exactly one bed, and only those beds are occupied.
        assert ids(bed_occupancies.c.admission_id, is_open) == ids(
            admissions.c.id, admissions.c.closed_at.is_(None)
        )
        assert ids(bed_occupancies.c.bed_id, is_open) == ids(beds.c.id, beds.c.state == "occupied")
        # No bed waits for a transfer that ended, or for a patient who left.
        assert (
            connection.scalar(
                select(func.count())
                .select_from(
                    bed_reservations.join(
                        bed_transfers, bed_transfers.c.id == bed_reservations.c.transfer_id
                    )
                )
                .where(bed_reservations.c.ended_at.is_(None), bed_transfers.c.ended_at.isnot(None))
            )
            == 0
        )
        assert (
            connection.scalar(
                select(func.count())
                .select_from(bed_transfers.join(admissions))
                .where(bed_transfers.c.ended_at.is_(None), admissions.c.closed_at.isnot(None))
            )
            == 0
        )
    return {transfer["id"]: transfer["state"] for transfer in api.get(LIST).json()}


def state_of(api: TestClient, bed_id: UUID) -> str:
    """What the map shows."""
    floor = api.get(f"/floors/{FLOOR.id}").json()
    states = {
        bed["id"]: bed["state"]
        for area in floor["departments"]
        for room in area["rooms"]
        for bed in room["beds"]
    }
    found: str = states[str(bed_id)]
    return found


def actions(database: Engine) -> list[str]:
    """Without the admissions, which every test needs."""
    with database.connect() as connection:
        found = connection.scalars(select(audit_events.c.action).order_by(audit_events.c.id))
        return [action.value for action in found if action.value != "patient_admitted"]


def test_from_the_request_to_the_cancellation(api: TestClient, database: Engine) -> None:
    admission_id = admitted(api, database)
    transfer_id = asked(api, admission_id, needed_specialty="intensive_care")

    [listed] = api.get(LIST).json()
    assert (listed["id"], listed["admission_id"], listed["state"]) == (
        transfer_id,
        admission_id,
        "pending",
    )
    assert (listed["origin"]["bed_id"], listed["destination"]) == (str(BED), None)
    assert (listed["patient"]["name"], listed["reason"], listed["requested_by"]) == (
        NAME,
        REASON,
        "demo-nurse",
    )
    check = api.get(f"/transfers/{transfer_id}/check", params={"bed_id": str(FREE)})
    assert check.json() == {"refusal": None, "warnings": []}

    reservation_id = approved(api, transfer_id, minutes=30)

    [listed] = api.get(LIST).json()
    assert (listed["state"], listed["destination"]["bed_id"]) == ("approved", str(FREE))
    assert (state_of(api, BED), state_of(api, FREE)) == ("occupied", "reserved")
    held = api.get(f"/beds/{FREE}/reservation").json()
    assert (held["id"], held["transfer_id"], held["expires_at"], held["patient"]["name"]) == (
        reservation_id,
        transfer_id,
        listed["reserved_until"],
        NAME,
    )
    # Nothing else takes or frees the bed.
    assert admit(api, FREE, ask_for_bed(database))[1]["detail"] == "bed_not_available"
    assert block(api, FREE) == (409, {"detail": "bed_reserved"})
    direct = api.post(f"/reservations/{reservation_id}/cancel", json={"reason": "Mudou"})
    assert (direct.status_code, direct.json()) == (409, {"detail": "held_for_transfer"})
    for how in ("reject", "withdraw"):
        assert end(api, transfer_id, how) == refused("step_changed")
    assert end(api, transfer_id, "cancel", reason=" ") == refused("reason_required")

    assert end(api, transfer_id, "cancel") == (200, {"id": transfer_id})

    assert saved(api, database) == {transfer_id: "cancelled"}
    [listed] = api.get(LIST).json()
    assert (listed["destination"]["bed_id"], listed["end_reason"]) == (str(FREE), "Mudou de plano")
    assert (state_of(api, BED), state_of(api, FREE)) == ("occupied", "available")
    with database.connect() as connection:
        events = connection.execute(
            select(audit_events)
            .where(audit_events.c.action != "patient_admitted")
            .order_by(audit_events.c.id)
        ).all()
    assert [(e.action, e.actor_role, e.bed_id, e.related_bed_id) for e in events] == [
        ("transfer_requested", "nursing", BED, None),
        ("transfer_approved", "bed_manager", BED, FREE),
        ("transfer_cancelled", "bed_manager", BED, FREE),
    ]
    assert {str(e.admission_id) for e in events} == {admission_id}
    assert NAME not in str(events)


@pytest.mark.parametrize(
    ("how", "state", "action"),
    [
        ("reject", "rejected", "transfer_rejected"),
        ("withdraw", "cancelled", "transfer_withdrawn"),
    ],
)
def test_a_pending_transfer_ends(
    api: TestClient, database: Engine, how: str, state: str, action: str
) -> None:
    admission_id = admitted(api, database)
    transfer_id = asked(api, admission_id)
    assert end(api, transfer_id, "cancel") == refused("step_changed")

    assert end(api, transfer_id, how)[0] == 200

    assert saved(api, database) == {transfer_id: state}
    assert end(api, transfer_id, how) == approve(api, transfer_id) == refused("transfer_closed")
    # The open one comes first, and the one that ended today after it.
    again = asked(api, admission_id)
    assert list(saved(api, database)) == [again, transfer_id]
    assert actions(database) == ["transfer_requested", action, "transfer_requested"]


def test_the_list_forgets_what_ended_before_today(api: TestClient, database: Engine) -> None:
    transfer_id = asked(api, admitted(api, database))
    end(api, transfer_id, "reject")
    with database.begin() as connection:
        connection.execute(update(bed_transfers).values(ended_at=func.now() - timedelta(days=2)))

    assert api.get(LIST).json() == api.get(f"/hospitals/{uuid4()}/transfers").json() == []


def test_at_the_deadline_it_is_pending_again(api: TestClient, database: Engine) -> None:
    transfer_id = asked(api, admitted(api, database))
    expire(database, approved(api, transfer_id))

    # Nothing ran since the deadline.
    assert saved(api, database) == {transfer_id: "pending"}
    [listed] = api.get(LIST).json()
    assert (listed["destination"], listed["reserved_until"]) == (None, None)
    assert listed["expired_choice"]["bed"]["bed_id"] == str(FREE)
    assert state_of(api, FREE) == "available"
    assert end(api, transfer_id, "cancel") == refused("step_changed")
    # Another patient may take the bed.
    admitted(api, database, FREE)
    assert approve(api, transfer_id) == refused("bed_not_available")

    approved(api, transfer_id, SINGLE[-2])

    assert saved(api, database) == {transfer_id: "approved"}
    assert actions(database).count("reservation_expired") == 1


def test_the_warnings_of_the_new_room(api: TestClient, database: Engine) -> None:
    admitted(api, database, ROOM[0], Gender.MALE)
    admission_id = admitted(api, database, BED, Gender.FEMALE)
    transfer_id = asked(api, admission_id, needed_specialty="surgery")
    both = ["room_gender", "department_specialty"]

    check = api.get(f"/transfers/{transfer_id}/check", params={"bed_id": str(ROOM[1])})
    assert check.json() == {"refusal": None, "warnings": both}
    code, body = approve(api, transfer_id, ROOM[1])
    assert (code, body) == (409, {"detail": "justification_required", "warnings": both})

    approved(api, transfer_id, ROOM[1], justification="Único leito livre")

    with database.connect() as connection:
        details = connection.scalar(
            select(audit_events.c.details).where(audit_events.c.action == "transfer_approved")
        )
    assert details
    assert (details["warnings"], details["justification"]) == (both, "Único leito livre")


def test_what_is_refused_changes_nothing(api: TestClient, database: Engine) -> None:
    admission_id = admitted(api, database)
    assert ask(api, admission_id, reason=" ") == refused("reason_required")
    missing = (404, {"detail": "not_found"})
    assert ask(api, str(uuid4())) == missing
    transfer_id = asked(api, admission_id)
    assert ask(api, admission_id) == refused("already_requested")
    for minutes in (0, 1441):
        assert approve(api, transfer_id, minutes=minutes) == refused("invalid_duration")
    assert approve(api, transfer_id, BED) == refused("bed_not_available")
    assert approve(api, transfer_id, uuid4()) == approve(api, str(uuid4())) == missing
    assert end(api, str(uuid4()), "reject") == missing
    for body in ({"reason": "x" * 501}, {"reason": "a\x00b"}, {"needed_specialty": "none"}):
        assert ask(api, admission_id, **body)[0] == 422

    assert saved(api, database) == {transfer_id: "pending"}
    assert actions(database) == ["transfer_requested"]


@pytest.mark.parametrize("has_bed", [False, True])
def test_a_departure_cancels_the_transfer(api: TestClient, database: Engine, has_bed: bool) -> None:
    admission_id = admitted(api, database)
    transfer_id = asked(api, admission_id)
    if has_bed:
        approved(api, transfer_id)
    assert api.post(f"/admissions/{admission_id}/discharge").status_code == 200
    assert api.get(LIST).json()[0]["discharge_ordered_at"]

    assert depart(api, admission_id, "discharge")[0] == 200

    assert saved(api, database) == {transfer_id: "cancelled"}
    assert api.get(LIST).json()[0]["end_reason"] is None
    assert (state_of(api, BED), state_of(api, FREE)) == ("awaiting_cleaning", "available")
    assert actions(database)[-2:] == ["patient_departed", "transfer_cancelled"]
    with database.connect() as connection:
        assert connection.scalars(select(cleaning_tasks.c.bed_id)).all() == [BED]


def test_many_requests_for_one_patient_make_one(api: TestClient, database: Engine) -> None:
    admission_id = admitted(api, database)

    results = together([lambda: ask(api, admission_id)] * 20)

    assert sorted(code for code, _ in results) == [201] + [409] * 19
    assert {b["detail"] for code, b in results if code == 409} == {"already_requested"}
    assert list(saved(api, database).values()) == ["pending"]
    assert actions(database) == ["transfer_requested"]


def stores_of(connection: Any, audit: AuditLog | None = None) -> Stores:
    return Stores(
        SqlBedStore(connection),
        SqlAdmissionStore(connection),
        SqlReservationStore(connection),
        SqlTransferStore(connection),
        audit or SqlAuditLog(connection),
    )


def test_without_the_lock_the_index_still_allows_one_request(
    api: TestClient, database: Engine
) -> None:
    admission_id = UUID(admitted(api, database))
    read_together = Barrier(10)

    class NoLockBedStore(SqlBedStore):
        """What happens if somebody forgets the lock: only the unique index is left."""

        lock = SqlBedStore.find

    class SlowTransferStore(SqlTransferStore):
        def add(self, transfer: Any) -> None:
            # Everybody saw that there was no transfer before anybody writes.
            read_together.wait(timeout=30)
            super().add(transfer)

    def attempt() -> str:
        try:
            with database.begin() as connection:
                stores = Stores(
                    NoLockBedStore(connection),
                    SqlAdmissionStore(connection),
                    SqlReservationStore(connection),
                    SlowTransferStore(connection),
                    SqlAuditLog(connection),
                )
                request_transfer(RequestTransfer(admission_id, None, REASON, DEMO_NURSE), stores)
        except TransferRefusedError as error:
            return error.refusal.value
        return "requested"

    results = together([attempt] * 10)

    assert sorted(results) == ["already_requested"] * 9 + ["requested"]
    assert list(saved(api, database).values()) == ["pending"]


def test_many_approvals_for_one_bed_make_one(api: TestClient, database: Engine) -> None:
    chosen = [*SINGLE[:-1], *ROOM]
    transfers = [asked(api, admitted(api, database, bed_id)) for bed_id in chosen]

    results = together([lambda t=t: approve(api, t) for t in transfers])  # type: ignore[misc]

    assert sorted(code for code, _ in results) == [200] + [409] * (len(chosen) - 1)
    assert {b["detail"] for code, b in results if code == 409} == {"bed_not_available"}
    assert sorted(saved(api, database).values()) == ["approved"] + ["pending"] * (len(chosen) - 1)
    assert actions(database).count("transfer_approved") == 1


def test_one_transfer_approved_for_many_beds_holds_one(api: TestClient, database: Engine) -> None:
    transfer_id = asked(api, admitted(api, database))
    free = [bed_id for bed_id in SINGLE if bed_id != BED]

    results = together([lambda b=b: approve(api, transfer_id, b) for b in free])  # type: ignore[misc]

    assert sorted(code for code, _ in results) == [200] + [409] * (len(free) - 1)
    assert saved(api, database) == {transfer_id: "approved"}
    assert [state_of(api, bed_id) for bed_id in free].count("reserved") == 1


@pytest.mark.parametrize("how", ["reject", "withdraw"])
def test_approving_and_ending_have_one_winner(api: TestClient, database: Engine, how: str) -> None:
    transfer_id = asked(api, admitted(api, database))
    attempts: list[Callable[[], Answer]] = [
        *[lambda: approve(api, transfer_id)] * 10,
        *[lambda: end(api, transfer_id, how)] * 10,
    ]

    results = together(attempts)

    assert sorted(code for code, _ in results) == [200] + [409] * 19
    was_approved = any(code == 200 for code, _ in results[:10])
    state = saved(api, database)[transfer_id]
    assert (state == "approved") == was_approved
    assert state_of(api, FREE) == ("reserved" if was_approved else "available")


def test_approving_and_admitting_another_have_one_winner(api: TestClient, database: Engine) -> None:
    transfer_id = asked(api, admitted(api, database))
    requests = [ask_for_bed(database) for _ in range(10)]
    attempts: list[Callable[[], Answer]] = [
        lambda: approve(api, transfer_id),
        *[lambda r=r: admit(api, FREE, r) for r in requests],
    ]

    results = together(attempts)

    assert [code for code, _ in results if code < 400] in ([200], [201])
    was_approved = results[0][0] == 200
    assert saved(api, database) == {transfer_id: "approved" if was_approved else "pending"}
    assert state_of(api, FREE) == ("reserved" if was_approved else "occupied")


@pytest.mark.parametrize("round_number", range(5))
def test_crossed_transfers_never_wait_for_each_other(
    api: TestClient, database: Engine, round_number: int
) -> None:
    """Each patient goes to the room of the other one. A deadlock would be an error here."""
    here = asked(api, admitted(api, database, ROOM[0]))
    there = asked(api, admitted(api, database, OTHER_ROOM[0]))

    results = together(
        [
            lambda: approve(api, here, OTHER_ROOM[1]),
            lambda: approve(api, there, ROOM[1]),
        ]
    )

    assert [code for code, _ in results] == [200, 200], round_number
    assert saved(api, database) == {here: "approved", there: "approved"}


def test_crossed_choices_that_expired_end_once(api: TestClient, database: Engine) -> None:
    here = asked(api, admitted(api, database, ROOM[0]))
    there = asked(api, admitted(api, database, OTHER_ROOM[0]))
    expire(database, approved(api, here, OTHER_ROOM[1]))
    expire(database, approved(api, there, ROOM[1]))

    # Each one takes the bed that the other one lost.
    results = together(
        [lambda: approve(api, here, ROOM[1]), lambda: approve(api, there, OTHER_ROOM[1])]
    )

    assert [code for code, _ in results] == [200, 200]
    assert saved(api, database) == {here: "approved", there: "approved"}
    assert actions(database).count("reservation_expired") == 2


def test_the_patient_leaves_while_somebody_changes_the_transfer(
    api: TestClient, database: Engine
) -> None:
    admission_id = admitted(api, database)
    transfer_id = asked(api, admission_id)
    attempts: list[Callable[[], Answer]] = [
        lambda: depart(api, admission_id),
        *[lambda: approve(api, transfer_id)] * 5,
        *[lambda: end(api, transfer_id, "cancel")] * 5,
    ]

    results = together(attempts)

    # Whatever happened to the transfer, the departure is saved and no bed stays held.
    assert results[0][0] == 200
    assert {code for code, _ in results} <= {200, 409}
    assert saved(api, database) == {transfer_id: "cancelled"}
    assert (state_of(api, BED), state_of(api, FREE)) == ("awaiting_cleaning", "available")
    assert actions(database).count("transfer_cancelled") == 1


def test_asking_and_leaving_never_leave_an_open_transfer(api: TestClient, database: Engine) -> None:
    admission_id = admitted(api, database)
    attempts: list[Callable[[], Answer]] = [
        *[lambda: ask(api, admission_id)] * 10,
        lambda: depart(api, admission_id),
    ]

    results = together(attempts)

    assert results[-1][0] == 200
    assert set(saved(api, database).values()) <= {"cancelled"}


def test_without_the_audit_event_nothing_changes(api: TestClient, database: Engine) -> None:
    class BrokenAuditLog:
        def record(self, event: AuditEvent) -> None:
            raise RuntimeError("audit is down")

    def run(change: Callable[[Stores], object]) -> None:
        with (
            pytest.raises(RuntimeError, match="audit is down"),
            database.begin() as connection,
        ):
            change(stores_of(connection, BrokenAuditLog()))

    admission_id = admitted(api, database)
    request = RequestTransfer(UUID(admission_id), None, REASON, DEMO_NURSE)
    run(lambda stores: request_transfer(request, stores))
    assert saved(api, database) == {}

    transfer_id = asked(api, admission_id)
    approval = ApproveTransfer(UUID(transfer_id), FREE, DEMO_BED_MANAGER)
    run(lambda stores: approve_transfer(approval, stores))
    assert saved(api, database) == {transfer_id: "pending"}
    assert state_of(api, FREE) == "available"

    approved(api, transfer_id)
    cancellation = EndTransfer(UUID(transfer_id), "Mudou", DEMO_BED_MANAGER)
    run(lambda stores: cancel_transfer(cancellation, stores))
    assert saved(api, database) == {transfer_id: "approved"}
    assert state_of(api, FREE) == "reserved"


def test_a_transfer_event_needs_the_admission(database: Engine) -> None:
    with (
        pytest.raises(DBAPIError, match="ck_audit_events_admission_known"),
        database.begin() as connection,
    ):
        connection.execute(
            insert(audit_events).values(
                id=uuid4(),
                occurred_at=NOW,
                actor_name="demo-nurse",
                actor_role="nursing",
                action="transfer_requested",
                bed_id=BED,
                details={},
            )
        )


def test_names_and_reasons_never_reach_the_logs(
    api: TestClient, database: Engine, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    secret = "Texto que ninguém pode ver no log"
    admission_id = admitted(api, database)

    transfer_id = asked(api, admission_id, reason=secret)
    ask(api, admission_id, reason=secret)
    approved(api, transfer_id, justification=secret)
    end(api, transfer_id, "cancel", reason=secret)

    assert NAME not in caplog.text
    assert "ninguém" not in caplog.text


def test_the_migration_is_not_undone_after_a_transfer(
    api: TestClient, engine: Engine, database: Engine
) -> None:
    asked(api, admitted(api, database))
    before = saved(api, database), schema_version(engine)

    with pytest.raises(DBAPIError):
        run_migrations(engine, "base")

    assert (saved(api, database), schema_version(engine)) == before
