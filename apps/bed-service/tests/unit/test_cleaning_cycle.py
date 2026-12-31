"""The whole cycle of a cleaning task, with everything in memory."""

from collections.abc import Callable, Collection
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import pytest

from bed_service.modules.audit.application.audit_log import (
    DEMO_BED_MANAGER,
    DEMO_CLEANER,
    DEMO_NURSE,
)
from bed_service.modules.audit.domain.audit_event import Actor, AuditEvent
from bed_service.modules.beds.application.block_bed import block_bed, unblock_bed
from bed_service.modules.beds.domain.bed_block import BedBlock, BlockReason
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.domain.placed_bed import BedPlace, PlacedBed
from bed_service.modules.housekeeping.application.clean_bed import (
    TaskNotFoundError,
    list_waiting_beds,
    take_step,
)
from bed_service.modules.housekeeping.domain.cleaning import (
    CleaningOutcome,
    CleaningRefusal,
    CleaningRefusedError,
    CleaningStep,
    CleaningTask,
)

START, FINISH, RELEASE, REJECT = CleaningStep
HOSPITAL_ID = uuid4()
NOW = datetime(2026, 12, 31, 12, tzinfo=UTC)
ALLOWED = {
    (BedState.AWAITING_CLEANING, START): BedState.CLEANING,
    (BedState.CLEANING, FINISH): BedState.AWAITING_RELEASE,
    (BedState.AWAITING_RELEASE, RELEASE): BedState.AVAILABLE,
    (BedState.AWAITING_RELEASE, REJECT): BedState.AWAITING_CLEANING,
}


class Hospital:
    """Beds, blocks, tasks and audit in memory. The integration tests use the real database."""

    def __init__(self, *states: BedState) -> None:
        self.beds = {uuid4(): state for state in states}
        self.tasks: dict[UUID, CleaningTask] = {}
        self.events: list[AuditEvent] = []
        self.blocks: dict[UUID, UUID] = {}
        self.when_locked: Callable[[], None] = lambda: None

    def find_bed(self, bed_id: UUID) -> PlacedBed:
        return PlacedBed(bed_id, self.beds[bed_id], HOSPITAL_ID, None, (bed_id,))

    def lock(self, bed_id: UUID) -> PlacedBed:
        self.when_locked()
        return self.find_bed(bed_id)

    def places_in(self, hospital_id: UUID, states: Collection[BedState]) -> list[BedPlace]:
        return [
            BedPlace(bed_id, state, "A", "101", "UTI", uuid4(), "1º andar")
            for bed_id, state in self.beds.items()
            if state in states and hospital_id == HOSPITAL_ID
        ]

    def change_state(self, bed_id: UUID, state: BedState) -> None:
        self.beds[bed_id] = state

    def open_block(self, bed_id: UUID, block: BedBlock, at: datetime) -> UUID:
        self.blocks[bed_id] = uuid4()
        return self.blocks[bed_id]

    def close_block(self, bed_id: UUID, at: datetime) -> UUID:
        return self.blocks.pop(bed_id)

    def record(self, event: AuditEvent) -> None:
        self.events.append(event)


class Tasks:
    def __init__(self, hospital: Hospital) -> None:
        self._tasks = hospital.tasks

    def open_task(self, bed_id: UUID, at: datetime) -> UUID:
        task = CleaningTask(uuid4(), bed_id, at, at)
        self._tasks[task.id] = task
        return task.id

    def cancel_open_task(self, bed_id: UUID, at: datetime) -> UUID | None:
        for task in self.list_open([bed_id]):
            self.save(replace(task, closed_at=at, outcome=CleaningOutcome.CANCELLED))
            return task.id
        return None

    def find(self, task_id: UUID) -> CleaningTask | None:
        return self._tasks.get(task_id)

    def save(self, task: CleaningTask) -> None:
        self._tasks[task.id] = task

    def list_open(self, bed_ids: Collection[UUID]) -> list[CleaningTask]:
        return [t for t in self._tasks.values() if t.bed_id in bed_ids and not t.closed_at]


class Beds:
    def __init__(self, hospital: Hospital) -> None:
        self.find = hospital.find_bed
        self.lock = hospital.lock
        self.places_in = hospital.places_in
        self.change_state = hospital.change_state


def waiting_bed(state: BedState = BedState.AWAITING_CLEANING) -> tuple[Hospital, UUID, UUID]:
    hospital = Hospital(state)
    [bed_id] = hospital.beds
    return hospital, bed_id, Tasks(hospital).open_task(bed_id, NOW)


def step(
    hospital: Hospital,
    task_id: UUID,
    what: CleaningStep,
    actor: Actor = DEMO_CLEANER,
    minutes: int = 0,
    note: str | None = None,
) -> BedState:
    at = NOW + timedelta(minutes=minutes)
    return take_step(task_id, what, actor, at, Beds(hospital), Tasks(hospital), hospital, note)


def block(hospital: Hospital, bed_id: UUID) -> None:
    why = BedBlock(BlockReason.MAINTENANCE)
    block_bed(
        bed_id, why, DEMO_BED_MANAGER, NOW, Beds(hospital), hospital, Tasks(hospital), hospital
    )


def test_a_rejected_bed_is_cleaned_again_and_keeps_its_place() -> None:
    hospital, bed_id, task_id = waiting_bed()

    step(hospital, task_id, START, minutes=10)
    assert hospital.tasks[task_id].started_by == "demo-cleaner"
    step(hospital, task_id, FINISH, minutes=20)
    step(hospital, task_id, REJECT, DEMO_NURSE, minutes=30, note="Piso molhado")

    rejected = hospital.tasks[task_id]
    assert hospital.beds[bed_id] is BedState.AWAITING_CLEANING
    assert (rejected.waiting_since, rejected.step_started_at) == (NOW, NOW + timedelta(minutes=30))
    assert (rejected.started_by, rejected.rejection_note) == (None, "Piso molhado")

    step(hospital, task_id, START, minutes=40)
    assert hospital.tasks[task_id].rejection_note == "Piso molhado"
    step(hospital, task_id, FINISH, minutes=50)
    assert hospital.tasks[task_id].rejection_note is None
    step(hospital, task_id, RELEASE, DEMO_NURSE, minutes=60)

    released = hospital.tasks[task_id]
    assert hospital.beds[bed_id] is BedState.AVAILABLE
    assert (released.outcome, released.closed_at) == (
        CleaningOutcome.RELEASED,
        NOW + timedelta(minutes=60),
    )
    task = {"cleaning_task_id": str(task_id)}
    assert [(e.actor.role, e.action, e.details) for e in hospital.events] == [
        ("cleaning", "cleaning_started", task),
        ("cleaning", "cleaning_finished", task),
        ("nursing", "cleaning_rejected", task | {"note": "Piso molhado"}),
        ("cleaning", "cleaning_started", task),
        ("cleaning", "cleaning_finished", task),
        ("nursing", "bed_released", task),
    ]


@pytest.mark.parametrize("state", BedState)
@pytest.mark.parametrize("what", CleaningStep)
def test_each_step_only_leaves_from_its_own_state(state: BedState, what: CleaningStep) -> None:
    hospital, bed_id, task_id = waiting_bed(state)
    before = dict(hospital.tasks)

    if expected := ALLOWED.get((state, what)):
        assert step(hospital, task_id, what, note="Piso molhado") is expected
        assert hospital.beds[bed_id] is expected
        return
    with pytest.raises(CleaningRefusedError) as error:
        step(hospital, task_id, what, note="Piso molhado")
    assert error.value.refusal is CleaningRefusal.STEP_CHANGED
    assert (hospital.beds[bed_id], hospital.tasks, hospital.events) == (state, before, [])


def test_a_rejection_needs_a_note() -> None:
    hospital, bed_id, task_id = waiting_bed(BedState.AWAITING_RELEASE)

    with pytest.raises(CleaningRefusedError) as error:
        step(hospital, task_id, REJECT, DEMO_NURSE)

    assert error.value.refusal is CleaningRefusal.NOTE_REQUIRED
    assert (hospital.beds[bed_id], hospital.events) == (BedState.AWAITING_RELEASE, [])


def test_a_task_that_does_not_exist_is_not_found() -> None:
    with pytest.raises(TaskNotFoundError):
        step(Hospital(), uuid4(), START)


@pytest.mark.parametrize(
    "state", [BedState.AWAITING_CLEANING, BedState.CLEANING, BedState.AWAITING_RELEASE]
)
def test_blocking_cancels_the_task_and_unblocking_opens_another(state: BedState) -> None:
    hospital, bed_id, task_id = waiting_bed(state)

    block(hospital, bed_id)

    assert hospital.tasks[task_id].outcome is CleaningOutcome.CANCELLED
    assert hospital.events[-1].details["cancelled_cleaning_task_id"] == str(task_id)
    with pytest.raises(CleaningRefusedError) as error:
        step(hospital, task_id, START)
    assert error.value.refusal is CleaningRefusal.TASK_CLOSED

    later = NOW + timedelta(hours=5)
    unblock_bed(
        bed_id, DEMO_BED_MANAGER, later, Beds(hospital), hospital, Tasks(hospital), hospital
    )

    [new] = Tasks(hospital).list_open([bed_id])
    assert hospital.beds[bed_id] is BedState.AWAITING_CLEANING
    assert new.id != task_id
    # The wait counts from the end of the block.
    assert new.waiting_since == later
    assert hospital.events[-1].details["cleaning_task_id"] == str(new.id)


def test_blocking_an_available_bed_cancels_nothing() -> None:
    hospital = Hospital(BedState.AVAILABLE)
    [bed_id] = hospital.beds

    block(hospital, bed_id)

    assert "cancelled_cleaning_task_id" not in hospital.events[-1].details


def test_the_task_is_read_again_after_the_lock() -> None:
    """While this one waited for the lock, the bed manager blocked the bed."""
    hospital, bed_id, task_id = waiting_bed()

    def blocked_meanwhile() -> None:
        hospital.when_locked = lambda: None
        block(hospital, bed_id)

    hospital.when_locked = blocked_meanwhile

    with pytest.raises(CleaningRefusedError) as error:
        step(hospital, task_id, START)

    assert error.value.refusal is CleaningRefusal.TASK_CLOSED
    assert hospital.beds[bed_id] is BedState.BLOCKED


def test_the_queue_follows_only_the_wait() -> None:
    hospital = Hospital(
        BedState.AWAITING_CLEANING, BedState.AVAILABLE, BedState.CLEANING, BedState.AWAITING_RELEASE
    )
    first, _, second, third = hospital.beds
    tasks = Tasks(hospital)
    for bed_id, minutes in ((first, 5), (second, 0), (third, 9)):
        tasks.open_task(bed_id, NOW + timedelta(minutes=minutes))

    def queue() -> list[UUID]:
        waiting = list_waiting_beds(HOSPITAL_ID, Beds(hospital), tasks)
        return [bed.place.bed_id for bed in waiting]

    assert queue() == [second, first, third]
    [task] = tasks.list_open([second])
    step(hospital, task.id, FINISH, minutes=20)
    step(hospital, task.id, REJECT, DEMO_NURSE, minutes=30, note="Piso molhado")
    assert queue() == [second, first, third]
    assert list_waiting_beds(uuid4(), Beds(hospital), tasks) == []
