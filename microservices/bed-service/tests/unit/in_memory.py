"""Beds, blocks, tasks and audit in memory. The integration tests use the real database."""

from collections.abc import Callable, Collection
from dataclasses import replace
from datetime import UTC, datetime
from uuid import UUID, uuid4

from bed_service.modules.admissions.domain.transfer import Transfer
from bed_service.modules.audit.domain.audit_event import AuditEvent
from bed_service.modules.beds.domain.bed_block import BedBlock
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.domain.placed_bed import BedPlace, PlacedBed
from bed_service.modules.beds.domain.reservation import Reservation, current_state
from bed_service.modules.housekeeping.domain.cleaning import CleaningOutcome, CleaningTask

HOSPITAL_ID = uuid4()
NOW = datetime(2026, 12, 31, 12, tzinfo=UTC)


class Hospital:
    def __init__(self, *states: BedState) -> None:
        self.beds = {uuid4(): state for state in states}
        self.tasks: dict[UUID, CleaningTask] = {}
        self.events: list[AuditEvent] = []
        self.blocks: dict[UUID, UUID] = {}
        self.reservations: dict[UUID, Reservation] = {}
        self.transfers: dict[UUID, Transfer] = {}
        self.now = NOW
        self.when_locked: Callable[[], None] = lambda: None

    def find_bed(self, bed_id: UUID) -> PlacedBed:
        held = next(iter(Reservations(self).list_open(bed_id, None)), None)
        state = current_state(
            self.beds[bed_id],
            held.expires_at if held else None,
            held.transit_started_at if held else None,
            self.now,
        )
        return PlacedBed(
            bed_id,
            state,
            HOSPITAL_ID,
            None,
            (bed_id,),
            self.now,
            held.bed_request_id if held and state is BedState.RESERVED else None,
        )

    def lock(self, bed_id: UUID) -> PlacedBed:
        self.when_locked()
        return self.find_bed(bed_id)

    def lock_both(self, one: UUID, another: UUID) -> tuple[PlacedBed, PlacedBed]:
        self.when_locked()
        return self.find_bed(one), self.find_bed(another)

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

    def open_task(self, bed_id: UUID, at: datetime, waiting_since: datetime | None = None) -> UUID:
        task = CleaningTask(uuid4(), bed_id, waiting_since or at, at)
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


class Reservations:
    def __init__(self, hospital: Hospital) -> None:
        self._all = hospital.reservations

    def find(self, reservation_id: UUID) -> Reservation | None:
        return self._all.get(reservation_id)

    def list_open(self, bed_id: UUID, request_id: UUID | None) -> list[Reservation]:
        return [
            r
            for r in self._all.values()
            if not r.ended_at and (r.bed_id == bed_id or r.bed_request_id == request_id)
        ]

    lock_open = list_open

    def list_active(self, request_ids: Collection[UUID]) -> list[Reservation]:
        raise NotImplementedError

    def find_last(self, transfer_id: UUID) -> Reservation | None:
        found = [r for r in self._all.values() if r.transfer_id == transfer_id]
        return max(found, key=lambda r: r.reserved_at, default=None)

    def add(self, reservation: Reservation) -> None:
        self._all[reservation.id] = reservation

    save_end = save_transit = add


class Transfers:
    def __init__(self, hospital: Hospital) -> None:
        self._all = hospital.transfers

    def find(self, transfer_id: UUID) -> Transfer | None:
        return self._all.get(transfer_id)

    def find_open(self, admission_id: UUID) -> Transfer | None:
        found = (t for t in self._all.values() if t.admission_id == admission_id and not t.ended_at)
        return next(found, None)

    def add(self, transfer: Transfer) -> None:
        self._all[transfer.id] = transfer

    save = add


class Beds:
    def __init__(self, hospital: Hospital) -> None:
        self.find = hospital.find_bed
        self.lock = hospital.lock
        self.lock_both = hospital.lock_both
        self.places_in = hospital.places_in
        self.change_state = hospital.change_state
