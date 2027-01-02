"""From the start of the way to the new bed, with the real database."""

from collections.abc import Callable
from datetime import timedelta
from typing import Any
from uuid import UUID, uuid4

import pytest
from conftest import run_migrations, schema_version
from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, select, update
from sqlalchemy.exc import DBAPIError
from support import BED, HOSPITAL, admit, ask_for_bed, block, together
from transfer_support import (
    FREE,
    LIST,
    OTHER_ROOM,
    ROOM,
    SINGLE,
    Answer,
    actions,
    admitted,
    approve,
    approved,
    asked,
    depart,
    end,
    expire,
    refused,
    saved,
    state_of,
    stores_of,
)

from bed_service.modules.admissions.application.move_patient import (
    CompleteTransfer,
    complete_transfer,
)
from bed_service.modules.admissions.domain.admission import Gender
from bed_service.modules.admissions.infrastructure.tables import bed_occupancies
from bed_service.modules.audit.application.audit_log import DEMO_BED_MANAGER
from bed_service.modules.audit.infrastructure.tables import audit_events
from bed_service.modules.beds.infrastructure.tables import bed_reservations
from bed_service.modules.housekeeping.infrastructure.tables import cleaning_tasks

pytestmark = pytest.mark.integration

QUEUE = f"/hospitals/{HOSPITAL.id}/cleaning-tasks"
CHANGED = ("awaiting_cleaning", "occupied")
ON_THE_WAY = ("occupied", "reserved")
FREED = ("occupied", "available")


def start(api: TestClient, transfer_id: str, **body: Any) -> Answer:
    response = api.post(f"/transfers/{transfer_id}/start", json=body)
    return response.status_code, response.json()


def complete(api: TestClient, transfer_id: str) -> Answer:
    response = api.post(f"/transfers/{transfer_id}/complete")
    return response.status_code, response.json()


def on_the_way(
    api: TestClient, database: Engine, origin: UUID = BED, destination: UUID = FREE
) -> tuple[str, str, str]:
    """The admission, the transfer and the reservation."""
    admission_id = admitted(api, database, origin)
    transfer_id = asked(api, admission_id)
    reservation_id = approved(api, transfer_id, destination)
    assert start(api, transfer_id) == (200, {"id": transfer_id})
    return admission_id, transfer_id, reservation_id


def both(api: TestClient, origin: UUID = BED, destination: UUID = FREE) -> tuple[str, str]:
    return state_of(api, origin), state_of(api, destination)


def tasks_of(database: Engine) -> list[UUID]:
    with database.connect() as connection:
        return list(
            connection.scalars(select(cleaning_tasks.c.bed_id).order_by(cleaning_tasks.c.id))
        )


def clean(api: TestClient, bed_id: UUID) -> None:
    [task_id] = [task["id"] for task in api.get(QUEUE).json() if task["bed_id"] == str(bed_id)]
    for step in ("start", "finish", "release"):
        assert api.post(f"/cleaning-tasks/{task_id}/{step}").status_code == 200


def test_the_patient_changes_beds(api: TestClient, database: Engine) -> None:
    admission_id, transfer_id, reservation_id = on_the_way(api, database)
    [listed] = api.get(LIST).json()
    assert (listed["state"], listed["reserved_until"]) == ("in_progress", None)
    left_at = listed["transit_started_at"]
    assert left_at
    assert api.get(f"/beds/{FREE}/reservation").json()["transit_started_at"] == left_at
    assert both(api) == ON_THE_WAY

    assert complete(api, transfer_id) == (200, {"id": transfer_id})

    assert saved(api, database) == {transfer_id: "completed"}
    assert both(api) == CHANGED
    assert api.get(f"/beds/{FREE}/occupant").json()["admission_id"] == admission_id
    [listed] = api.get(LIST).json()
    assert (listed["origin"]["bed_id"], listed["destination"]["bed_id"]) == (str(BED), str(FREE))
    # The wait counts from the moment the patient left the bed.
    [task] = api.get(QUEUE).json()
    assert (task["bed_id"], task["waiting_since"]) == (str(BED), left_at)
    with database.connect() as connection:
        ended = connection.execute(
            select(bed_reservations.c.outcome, bed_reservations.c.ended_at).where(
                bed_reservations.c.id == UUID(reservation_id)
            )
        ).one()
        moved = connection.execute(
            select(
                bed_occupancies.c.bed_id, bed_occupancies.c.started_at, bed_occupancies.c.ended_at
            )
            .where(bed_occupancies.c.admission_id == UUID(admission_id))
            .order_by(bed_occupancies.c.started_at)
        ).all()
        events = connection.execute(
            select(audit_events).where(audit_events.c.action == "transfer_completed")
        ).all()
    assert ended.outcome == "fulfilled"
    # One ends at the same moment the other starts.
    assert [row.bed_id for row in moved] == [BED, FREE]
    assert moved[0].ended_at == moved[1].started_at == ended.ended_at
    assert [(e.bed_id, e.related_bed_id, str(e.admission_id)) for e in events] == [
        (BED, FREE, admission_id)
    ]


def test_the_new_bed_waits_even_after_the_deadline(api: TestClient, database: Engine) -> None:
    _, transfer_id, reservation_id = on_the_way(api, database)
    expire(database, reservation_id)

    # The map, the bed, the reservation and the list read the deadline in different queries.
    assert both(api) == ON_THE_WAY
    assert api.get(f"/beds/{FREE}/reservation").json()["id"] == reservation_id
    assert saved(api, database) == {transfer_id: "in_progress"}
    request_id = ask_for_bed(database)
    assert admit(api, FREE, request_id)[1]["detail"] == "bed_not_available"
    assert block(api, FREE) == (409, {"detail": "bed_reserved"})
    held = api.post(
        f"/beds/{FREE}/reservation", json={"bed_request_id": str(request_id), "reason": "Teste"}
    )
    assert held.status_code == 409
    other = asked(api, admitted(api, database, SINGLE[1]))
    assert approve(api, other, FREE) == refused("bed_not_available")

    assert complete(api, transfer_id)[0] == 200

    assert both(api) == CHANGED
    assert "reservation_expired" not in actions(database)


def test_cancelling_on_the_way_frees_only_the_new_bed(api: TestClient, database: Engine) -> None:
    _, transfer_id, reservation_id = on_the_way(api, database)
    expire(database, reservation_id)
    for how in ("reject", "withdraw"):
        assert end(api, transfer_id, how) == refused("step_changed")

    assert end(api, transfer_id, "cancel")[0] == 200

    assert saved(api, database) == {transfer_id: "cancelled"}
    assert both(api) == FREED
    assert tasks_of(database) == []
    assert complete(api, transfer_id) == start(api, transfer_id) == refused("transfer_closed")


def test_what_is_refused_changes_nothing(api: TestClient, database: Engine) -> None:
    missing = (404, {"detail": "not_found"})
    assert start(api, str(uuid4())) == complete(api, str(uuid4())) == missing
    transfer_id = asked(api, admitted(api, database))
    assert start(api, transfer_id) == complete(api, transfer_id) == refused("step_changed")
    reservation_id = approved(api, transfer_id)
    assert complete(api, transfer_id) == refused("step_changed")
    expire(database, reservation_id)

    assert start(api, transfer_id) == refused("reservation_expired")

    assert complete(api, transfer_id) == refused("reservation_expired")
    assert saved(api, database) == {transfer_id: "pending"}
    assert actions(database) == ["transfer_requested", "transfer_approved"]


def test_starting_asks_to_justify_only_a_new_warning(api: TestClient, database: Engine) -> None:
    transfer_id = asked(
        api, admitted(api, database, BED, Gender.FEMALE), needed_specialty="surgery"
    )
    approved(api, transfer_id, ROOM[1], justification="Único leito livre")
    # The specialty was justified. The man arrived at the room after that.
    admitted(api, database, ROOM[0], Gender.MALE)

    assert start(api, transfer_id) == (
        409,
        {"detail": "justification_required", "warnings": ["room_gender"]},
    )
    assert start(api, transfer_id, justification="Combinado com a equipe")[0] == 200
    assert complete(api, transfer_id)[0] == 200

    with database.connect() as connection:
        details = {
            row.action.value: row.details
            for row in connection.execute(select(audit_events.c.action, audit_events.c.details))
        }
    assert details["transfer_started"]["warnings"] == ["room_gender"]
    assert details["transfer_started"]["justification"] == "Combinado com a equipe"
    assert set(details["transfer_completed"]["warnings"]) == {"room_gender", "department_specialty"}


@pytest.mark.parametrize("reason", ["discharge", "death"])
def test_a_departure_on_the_way_is_never_refused(
    api: TestClient, database: Engine, reason: str
) -> None:
    admission_id, transfer_id, reservation_id = on_the_way(api, database)
    expire(database, reservation_id)
    assert api.post(f"/admissions/{admission_id}/discharge").status_code == 200
    left_at = api.get(LIST).json()[0]["transit_started_at"]

    assert depart(api, admission_id, reason)[0] == 200

    assert saved(api, database) == {transfer_id: "cancelled"}
    assert both(api) == ("awaiting_cleaning", "available")
    [task] = api.get(QUEUE).json()
    assert (task["bed_id"], task["waiting_since"]) == (str(BED), left_at)


def test_inside_the_same_room(api: TestClient, database: Engine) -> None:
    _, transfer_id, _ = on_the_way(api, database, ROOM[0], ROOM[1])

    assert complete(api, transfer_id)[0] == 200

    assert saved(api, database) == {transfer_id: "completed"}
    assert both(api, *ROOM) == CHANGED


def test_from_one_patient_to_the_next_in_both_beds(api: TestClient, database: Engine) -> None:
    admission_id, transfer_id, _ = on_the_way(api, database)
    complete(api, transfer_id)
    assert api.post(f"/admissions/{admission_id}/discharge").status_code == 200
    assert depart(api, admission_id, "discharge")[0] == 200
    assert tasks_of(database) == [BED, FREE]

    for bed_id in (BED, FREE):
        clean(api, bed_id)
        admitted(api, database, bed_id)

    assert saved(api, database) == {transfer_id: "completed"}
    assert both(api) == ("occupied", "occupied")


def test_a_patient_may_be_transferred_again(api: TestClient, database: Engine) -> None:
    admission_id, first, _ = on_the_way(api, database)
    complete(api, first)
    clean(api, BED)

    second = asked(api, admission_id)
    approved(api, second, BED)
    start(api, second)
    assert complete(api, second)[0] == 200

    assert saved(api, database) == {first: "completed", second: "completed"}
    assert both(api) == ("occupied", "awaiting_cleaning")


def test_many_completions_change_the_beds_once(api: TestClient, database: Engine) -> None:
    _, transfer_id, _ = on_the_way(api, database)

    results = together([lambda: complete(api, transfer_id)] * 20)

    assert sorted(code for code, _ in results) == [200] + [409] * 19
    assert {b["detail"] for code, b in results if code == 409} == {"transfer_closed"}
    assert saved(api, database) == {transfer_id: "completed"}
    assert tasks_of(database) == [BED]
    assert actions(database).count("transfer_completed") == 1


def test_many_starts_count_once(api: TestClient, database: Engine) -> None:
    transfer_id = asked(api, admitted(api, database))
    approved(api, transfer_id)

    results = together([lambda: start(api, transfer_id)] * 10)

    assert sorted(code for code, _ in results) == [200] + [409] * 9
    assert actions(database).count("transfer_started") == 1


def test_completing_and_cancelling_have_one_winner(api: TestClient, database: Engine) -> None:
    _, transfer_id, _ = on_the_way(api, database)
    attempts: list[Callable[[], Answer]] = [
        *[lambda: complete(api, transfer_id)] * 10,
        *[lambda: end(api, transfer_id, "cancel")] * 10,
    ]

    results = together(attempts)

    assert sorted(code for code, _ in results) == [200] + [409] * 19
    arrived = any(code == 200 for code, _ in results[:10])
    assert saved(api, database) == {transfer_id: "completed" if arrived else "cancelled"}
    assert both(api) == (CHANGED if arrived else FREED)
    assert tasks_of(database) == ([BED] if arrived else [])


@pytest.mark.parametrize("round_number", range(5))
def test_the_bed_to_clean_is_where_the_patient_was(
    api: TestClient, database: Engine, round_number: int
) -> None:
    admission_id, transfer_id, _ = on_the_way(api, database)

    completed, departed = together(
        [lambda: complete(api, transfer_id), lambda: depart(api, admission_id)]
    )

    if completed[0] == 200 and departed[0] == 409:
        # The patient changed beds while the departure waited. Nobody lost the record: try again.
        assert departed[1]["detail"] == "bed_changed"
        departed = depart(api, admission_id)
    assert departed[0] == 200, round_number
    arrived = completed[0] == 200
    assert saved(api, database) == {transfer_id: "completed" if arrived else "cancelled"}
    assert tasks_of(database) == ([BED, FREE] if arrived else [BED])
    assert both(api) == ("awaiting_cleaning", "awaiting_cleaning" if arrived else "available")


@pytest.mark.parametrize("round_number", range(5))
def test_crossed_changes_never_wait_for_each_other(
    api: TestClient, database: Engine, round_number: int
) -> None:
    """Each patient goes to the room of the other one. A deadlock would be an error here."""
    _, here, _ = on_the_way(api, database, ROOM[0], OTHER_ROOM[1])
    _, there, _ = on_the_way(api, database, OTHER_ROOM[0], ROOM[1])

    results = together([lambda: complete(api, here), lambda: complete(api, there)])

    assert [code for code, _ in results] == [200, 200], round_number
    assert saved(api, database) == {here: "completed", there: "completed"}
    assert sorted(tasks_of(database)) == sorted([ROOM[0], OTHER_ROOM[0]])


def test_starting_at_the_deadline_has_one_answer(api: TestClient, database: Engine) -> None:
    transfer_id = asked(api, admitted(api, database))
    reservation_id = approved(api, transfer_id)
    request_id = ask_for_bed(database)
    with database.begin() as connection:
        connection.execute(
            update(bed_reservations)
            .where(bed_reservations.c.id == UUID(reservation_id))
            .values(expires_at=func.now() + timedelta(milliseconds=50))
        )

    attempts: list[Callable[[], Answer]] = [
        *[lambda: start(api, transfer_id)] * 10,
        *[lambda: admit(api, FREE, request_id)] * 10,
    ]
    results = together(attempts)

    started = any(code == 200 for code, _ in results[:10])
    admitted_other = any(code == 201 for code, _ in results[10:])
    # The bed is never for both.
    assert not (started and admitted_other)
    assert saved(api, database) == {transfer_id: "in_progress" if started else "pending"}


@pytest.mark.parametrize(
    ("store", "step"),
    [
        ("patients", "move"),
        ("reservations", "save_end"),
        ("beds", "change_state"),
        ("tasks", "open_task"),
        ("transfers", "save"),
        ("audit", "record"),
    ],
)
def test_a_failure_in_any_step_changes_no_bed(
    api: TestClient, database: Engine, store: str, step: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    _, transfer_id, _ = on_the_way(api, database)
    before = actions(database)

    def run() -> None:
        with database.begin() as connection:
            stores = stores_of(connection)
            broken = getattr(stores, store)
            real = getattr(broken, step)

            def fail_after(*values: Any) -> None:
                # It writes first, so only the transaction can undo it.
                real(*values)
                raise RuntimeError("it stopped here")

            monkeypatch.setattr(broken, step, fail_after)
            complete_transfer(CompleteTransfer(UUID(transfer_id), DEMO_BED_MANAGER), stores)

    with pytest.raises(RuntimeError, match="it stopped here"):
        run()

    assert saved(api, database) == {transfer_id: "in_progress"}
    assert both(api) == ON_THE_WAY
    assert tasks_of(database) == []
    assert actions(database) == before
    assert complete(api, transfer_id)[0] == 200


def test_only_a_transfer_has_a_patient_on_the_way(api: TestClient, database: Engine) -> None:
    held = api.post(
        f"/beds/{FREE}/reservation",
        json={"bed_request_id": str(ask_for_bed(database)), "reason": "Teste"},
    )
    assert held.status_code == 201

    with (
        pytest.raises(DBAPIError, match="ck_bed_reservations_transit_of_transfer"),
        database.begin() as connection,
    ):
        connection.execute(update(bed_reservations).values(transit_started_at=func.now()))


def test_the_migration_is_not_undone_after_a_start(
    api: TestClient, engine: Engine, database: Engine
) -> None:
    on_the_way(api, database)
    before = saved(api, database), schema_version(engine)

    with pytest.raises(DBAPIError, match="ck_audit_events_action"):
        run_migrations(engine, "-1")

    assert (saved(api, database), schema_version(engine)) == before
