"""Beds, blocks, tasks and audit in memory. The integration tests use the real database."""

from collections.abc import Callable, Collection
from dataclasses import replace
from datetime import UTC, datetime
from uuid import UUID, uuid4

from bed_service.modules.audit.domain.audit_event import AuditEvent
from bed_service.modules.beds.domain.bed_block import BedBlock
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.domain.placed_bed import BedPlace, PlacedBed
from bed_service.modules.housekeeping.domain.cleaning import CleaningOutcome, CleaningTask

HOSPITAL_ID = uuid4()
NOW = datetime(2026, 12, 31, 12, tzinfo=UTC)


class Hospital:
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
