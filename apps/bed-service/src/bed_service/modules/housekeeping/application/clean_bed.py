from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from bed_service.modules.audit.application.audit_log import AuditLog
from bed_service.modules.audit.domain.audit_event import Actor, AuditAction, AuditEvent
from bed_service.modules.beds.application.bed_store import BedStore
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.domain.placed_bed import BedPlace
from bed_service.modules.housekeeping.application.cleaning_store import CleaningStore
from bed_service.modules.housekeeping.domain.cleaning import (
    CLEANING_STATES,
    CleaningStep,
    CleaningTask,
)


class TaskNotFoundError(Exception):
    """The cleaning task does not exist."""


@dataclass(frozen=True, slots=True)
class WaitingBed:
    task: CleaningTask
    place: BedPlace


_AUDIT_ACTIONS = {
    CleaningStep.START: AuditAction.CLEANING_STARTED,
    CleaningStep.FINISH: AuditAction.CLEANING_FINISHED,
    CleaningStep.RELEASE: AuditAction.BED_RELEASED,
    CleaningStep.REJECT: AuditAction.CLEANING_REJECTED,
}


def take_step(
    task_id: UUID,
    step: CleaningStep,
    actor: Actor,
    at: datetime,
    beds: BedStore,
    tasks: CleaningStore,
    audit: AuditLog,
    note: str | None = None,
) -> BedState:
    """Runs inside one transaction: everything is saved, or nothing is."""
    task = tasks.find(task_id)
    bed = beds.lock(task.bed_id) if task else None
    # Read again after the lock: somebody may have changed the task while this one waited.
    task = tasks.find(task_id)
    if task is None or bed is None:
        raise TaskNotFoundError

    state = task.next_state(step, bed.state, note)
    tasks.save(task.after(step, actor.name, at, note))
    beds.change_state(bed.id, state)
    audit.record(
        AuditEvent(
            actor=actor,
            action=_AUDIT_ACTIONS[step],
            occurred_at=at,
            bed_id=bed.id,
            details={"cleaning_task_id": str(task.id)}
            | ({"note": note} if step is CleaningStep.REJECT else {}),
        )
    )
    return state


def list_waiting_beds(hospital_id: UUID, beds: BedStore, tasks: CleaningStore) -> list[WaitingBed]:
    """Longest wait first. Nothing else changes the order, least of all who was in the bed."""
    places = {place.bed_id: place for place in beds.places_in(hospital_id, CLEANING_STATES)}
    waiting = [WaitingBed(task, places[task.bed_id]) for task in tasks.list_open(places.keys())]
    return sorted(waiting, key=lambda bed: (bed.task.waiting_since, bed.task.id))
