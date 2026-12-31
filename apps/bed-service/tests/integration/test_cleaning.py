import logging
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

import pytest
from conftest import run_migrations
from fastapi.testclient import TestClient
from sqlalchemy import Engine, insert, select, text, update
from sqlalchemy.exc import DBAPIError
from support import BED, HOSPITAL, NOW, admit, ask_for_bed, block, together, unblock

from bed_service.modules.audit.application.audit_log import DEMO_CLEANER
from bed_service.modules.audit.domain.audit_event import AuditEvent
from bed_service.modules.audit.infrastructure.tables import audit_events
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.beds.infrastructure.registry import add_hospital
from bed_service.modules.beds.infrastructure.tables import bed_blocks, beds
from bed_service.modules.housekeeping.application.clean_bed import take_step
from bed_service.modules.housekeeping.domain.cleaning import CLEANING_STATES, CleaningStep
from bed_service.modules.housekeeping.infrastructure.cleaning_store import SqlCleaningStore
from bed_service.modules.housekeeping.infrastructure.tables import cleaning_tasks

pytestmark = pytest.mark.integration

BEDS = [bed.id for room in HOSPITAL.floors[1].departments[0].rooms for bed in room.beds]
QUEUE = f"/hospitals/{HOSPITAL.id}/cleaning-tasks"
UNBLOCKED = ["bed_blocked", "bed_unblocked"]


def step(api: TestClient, task_id: str, what: str, **body: Any) -> tuple[int, Any]:
    response = api.post(f"/cleaning-tasks/{task_id}/{what}", json=body)
    return response.status_code, response.json()


def waiting_task(api: TestClient, *steps: str, bed_id: UUID = BED) -> str:
    """The task of a bed that was unblocked, after these steps."""
    block(api, bed_id)
    unblock(api, bed_id)
    task_id: str = next(t["id"] for t in api.get(QUEUE).json() if t["bed_id"] == str(bed_id))
    for what in steps:
        assert step(api, task_id, what)[0] == 200
    return task_id


def saved(database: Engine) -> tuple[str, list[str | None], list[str]]:
    """State of the bed, outcome of each of its tasks and the audit actions.

    Every bed in cleaning has one open task, and no other bed has one. No constraint of the
    database covers it, so it is checked after everything that happens here.
    """
    with database.connect() as connection:
        in_cleaning = connection.scalars(
            select(beds.c.id).where(beds.c.state.in_(CLEANING_STATES))
        ).all()
        with_task = connection.scalars(
            select(cleaning_tasks.c.bed_id).where(cleaning_tasks.c.closed_at.is_(None))
        ).all()
        assert sorted(in_cleaning) == sorted(with_task)
        state = connection.scalar(select(beds.c.state).where(beds.c.id == BED))
        assert state is not None
        outcomes = connection.scalars(
            select(cleaning_tasks.c.outcome)
            .where(cleaning_tasks.c.bed_id == BED)
            .order_by(cleaning_tasks.c.id)
        ).all()
        actions = connection.scalars(select(audit_events.c.action).order_by(audit_events.c.id))
        return state.value, list(outcomes), [action.value for action in actions]


def test_an_unblocked_bed_is_cleaned_released_and_receives_a_patient(
    api: TestClient, database: Engine
) -> None:
    task_id = waiting_task(api)
    [task] = api.get(QUEUE).json()
    assert task.pop("waiting_since") == task.pop("step_started_at")
    floor = HOSPITAL.floors[1]
    assert task == {
        "id": task_id,
        "bed_id": str(BED),
        "bed_name": floor.departments[0].rooms[0].beds[0].name,
        "room_name": floor.departments[0].rooms[0].name,
        "department_name": floor.departments[0].name,
        "floor_id": str(floor.id),
        "floor_name": floor.name,
        "state": "awaiting_cleaning",
        "started_by": None,
        "rejection_note": None,
    }

    assert step(api, task_id, "start") == (200, {"id": task_id, "state": "cleaning"})
    assert step(api, task_id, "finish") == (200, {"id": task_id, "state": "awaiting_release"})
    rejected = step(api, task_id, "reject", note=" Piso molhado ")
    assert rejected == (200, {"id": task_id, "state": "awaiting_cleaning"})
    [again] = api.get(QUEUE).json()
    assert again["rejection_note"] == "Piso molhado"
    assert again["waiting_since"] < again["step_started_at"]

    step(api, task_id, "start")
    step(api, task_id, "finish")
    assert admit(api, BED, ask_for_bed(database))[1]["detail"] == "bed_not_available"
    assert step(api, task_id, "release") == (200, {"id": task_id, "state": "available"})

    assert api.get(QUEUE).json() == []
    cleaned = ["cleaning_started", "cleaning_finished"]
    actions = [*UNBLOCKED, *cleaned, "cleaning_rejected", *cleaned, "bed_released"]
    assert saved(database) == ("available", ["released"], actions)
    assert step(api, task_id, "start") == (409, {"detail": "task_closed"})
    assert admit(api, BED, ask_for_bed(database))[0] == 201


def test_the_queue_starts_with_the_longest_wait(api: TestClient) -> None:
    first, second, third = (waiting_task(api, bed_id=bed_id) for bed_id in BEDS[2::-1])
    step(api, first, "start")
    step(api, first, "finish")
    step(api, first, "reject", note="Piso molhado")

    assert [task["id"] for task in api.get(QUEUE).json()] == [first, second, third]
    assert api.get(f"/hospitals/{uuid4()}/cleaning-tasks").json() == []


def test_what_is_refused_changes_nothing(api: TestClient, database: Engine) -> None:
    task_id = waiting_task(api, "start", "finish")
    before = saved(database)

    assert step(api, task_id, "start") == (409, {"detail": "step_changed"})
    assert step(api, task_id, "reject") == (409, {"detail": "note_required"})
    assert step(api, task_id, "reject", note="  ") == (409, {"detail": "note_required"})
    assert step(api, task_id, "reject", note="x" * 501)[0] == 422
    assert step(api, str(uuid4()), "start") == (404, {"detail": "not_found"})
    assert saved(database) == before


def test_many_starts_at_the_same_time_make_one(api: TestClient, database: Engine) -> None:
    task_id = waiting_task(api)

    results = together([lambda: step(api, task_id, "start")] * 20)

    assert sorted(code for code, _ in results) == [200] + [409] * 19
    assert saved(database) == ("cleaning", [None], [*UNBLOCKED, "cleaning_started"])


def test_releasing_and_rejecting_at_the_same_time_have_one_winner(
    api: TestClient, database: Engine
) -> None:
    task_id = waiting_task(api, "start", "finish")
    attempts: list[Callable[[], tuple[int, Any]]] = [
        *[lambda: step(api, task_id, "release")] * 10,
        *[lambda: step(api, task_id, "reject", note="Piso molhado")] * 10,
    ]

    results = together(attempts)

    assert sorted(code for code, _ in results) == [200] + [409] * 19
    released = any(code == 200 for code, _ in results[:10])
    state, outcomes, actions = saved(database)
    assert (state, outcomes, actions[-1]) == (
        ("available", ["released"], "bed_released")
        if released
        else ("awaiting_cleaning", [None], "cleaning_rejected")
    )


def test_a_bed_blocked_while_the_cleaning_starts_ends_blocked(
    api: TestClient, database: Engine
) -> None:
    task_id = waiting_task(api)

    started, blocked = together([lambda: step(api, task_id, "start"), lambda: block(api)])

    assert blocked[0] == 201
    assert started[0] == 200 or started == (409, {"detail": "task_closed"})
    first = ["cleaning_started"] if started[0] == 200 else []
    assert saved(database) == ("blocked", ["cancelled"], [*UNBLOCKED, *first, "bed_blocked"])


def test_a_patient_only_enters_after_the_release(api: TestClient, database: Engine) -> None:
    task_id = waiting_task(api, "start", "finish")
    request = ask_for_bed(database)

    released, admitted = together(
        [lambda: step(api, task_id, "release"), lambda: admit(api, BED, request)]
    )

    assert released[0] == 200
    state, outcomes, actions = saved(database)
    assert outcomes == ["released"]
    if admitted[0] == 201:
        assert (state, actions[-2:]) == ("occupied", ["bed_released", "patient_admitted"])
    else:
        assert admitted[1]["detail"] == "bed_not_available"
        assert (state, actions[-1]) == ("available", "bed_released")


def test_many_unblocks_at_the_same_time_open_one_task(api: TestClient, database: Engine) -> None:
    block(api)

    together([lambda: unblock(api)] * 20)

    assert saved(database) == ("awaiting_cleaning", [None], UNBLOCKED)


def test_the_database_alone_refuses_a_second_open_task(api: TestClient, database: Engine) -> None:
    waiting_task(api)

    with (
        pytest.raises(DBAPIError, match="uq_cleaning_tasks_open_bed"),
        database.begin() as connection,
    ):
        SqlCleaningStore(connection).open_task(BED, NOW)


def test_the_database_refuses_a_closed_task_without_an_outcome(
    api: TestClient, database: Engine
) -> None:
    waiting_task(api)

    with (
        pytest.raises(DBAPIError, match="ck_cleaning_tasks_closed_with_outcome"),
        database.begin() as connection,
    ):
        connection.execute(update(cleaning_tasks).values(closed_at=NOW))


def test_without_the_audit_event_the_step_is_not_taken(api: TestClient, database: Engine) -> None:
    class BrokenAuditLog:
        def record(self, event: AuditEvent) -> None:
            raise RuntimeError("audit is down")

    task_id = waiting_task(api)
    before = saved(database)

    def start_without_audit() -> None:
        with database.begin() as connection:
            take_step(
                UUID(task_id),
                CleaningStep.START,
                DEMO_CLEANER,
                NOW,
                SqlBedStore(connection),
                SqlCleaningStore(connection),
                BrokenAuditLog(),
            )

    with pytest.raises(RuntimeError, match="audit is down"):
        start_without_audit()

    assert saved(database) == before


def test_the_note_of_a_rejection_never_reaches_the_logs(
    api: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)

    task_id = waiting_task(api, "start", "finish")
    step(api, task_id, "reject", note="Texto que ninguém pode ver no log")

    assert "ninguém" not in caplog.text


def test_beds_unblocked_before_the_migration_enter_the_queue(engine: Engine) -> None:
    """They waited without a task. Their wait counts from the end of the last block."""
    unblocked, without_block, blocked, available = BEDS[:4]
    old_end, last_end = NOW - timedelta(days=9), NOW - timedelta(days=2)
    run_migrations(engine, "base")
    run_migrations(engine, "0003")
    started = datetime.now(UTC)
    with engine.begin() as connection:
        add_hospital(connection, HOSPITAL)
        for bed_id, state in (
            (unblocked, BedState.AWAITING_CLEANING),
            (without_block, BedState.AWAITING_CLEANING),
            (blocked, BedState.BLOCKED),
        ):
            connection.execute(update(beds).where(beds.c.id == bed_id).values(state=state))
        for bed_id, ended_at in (
            (unblocked, last_end),
            (unblocked, old_end),
            (blocked, None),
            (available, old_end),
        ):
            connection.execute(
                insert(bed_blocks).values(
                    id=uuid4(),
                    bed_id=bed_id,
                    reason="maintenance",
                    started_at=NOW - timedelta(days=10),
                    ended_at=ended_at,
                )
            )

    run_migrations(engine, "head")

    with engine.connect() as connection:
        tasks = {task.bed_id: task for task in SqlCleaningStore(connection).list_open(BEDS)}
        events = connection.execute(select(audit_events)).all()
    assert set(tasks) == {unblocked, without_block}
    assert tasks[unblocked].waiting_since == tasks[unblocked].step_started_at == last_end
    # Without a block to count from, the wait starts now.
    assert tasks[without_block].waiting_since >= started - timedelta(minutes=1)
    assert events == []


def test_the_migration_is_not_undone_after_a_cleaning(
    api: TestClient, engine: Engine, database: Engine
) -> None:
    waiting_task(api, "start")
    before = saved(database)

    with pytest.raises(DBAPIError):
        run_migrations(engine, "base")

    assert saved(database) == before
    with engine.connect() as connection:
        assert connection.scalar(text("SELECT version_num FROM alembic_version")) == "0004"
