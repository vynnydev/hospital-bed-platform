"""Rules to clean a bed and give it back. Written in docs/domain/bed-states.md."""

from dataclasses import dataclass, replace
from datetime import datetime
from enum import StrEnum
from uuid import UUID

from bed_service.modules.beds.domain.layout import BedState


class CleaningStep(StrEnum):
    START = "start"
    FINISH = "finish"
    RELEASE = "release"
    REJECT = "reject"


class CleaningOutcome(StrEnum):
    RELEASED = "released"
    CANCELLED = "cancelled"


class CleaningRefusal(StrEnum):
    STEP_CHANGED = "step_changed"
    TASK_CLOSED = "task_closed"
    NOTE_REQUIRED = "note_required"


class CleaningRefusedError(Exception):
    def __init__(self, refusal: CleaningRefusal) -> None:
        super().__init__(refusal)
        self.refusal = refusal


# The state of the bed is the step of its task. No step goes back to available without a release.
_FROM_TO = {
    CleaningStep.START: (BedState.AWAITING_CLEANING, BedState.CLEANING),
    CleaningStep.FINISH: (BedState.CLEANING, BedState.AWAITING_RELEASE),
    CleaningStep.RELEASE: (BedState.AWAITING_RELEASE, BedState.AVAILABLE),
    CleaningStep.REJECT: (BedState.AWAITING_RELEASE, BedState.AWAITING_CLEANING),
}
CLEANING_STATES = frozenset(before for before, _ in _FROM_TO.values())


@dataclass(frozen=True, slots=True)
class CleaningTask:
    id: UUID
    bed_id: UUID
    # Gives the order of the queue, and never changes: a rejected bed keeps its place.
    waiting_since: datetime
    step_started_at: datetime
    started_by: str | None = None
    rejection_note: str | None = None
    closed_at: datetime | None = None
    outcome: CleaningOutcome | None = None

    def next_state(self, step: CleaningStep, bed_state: BedState, note: str | None) -> BedState:
        if self.closed_at:
            raise CleaningRefusedError(CleaningRefusal.TASK_CLOSED)
        before, after = _FROM_TO[step]
        if bed_state is not before:
            raise CleaningRefusedError(CleaningRefusal.STEP_CHANGED)
        if step is CleaningStep.REJECT and not note:
            raise CleaningRefusedError(CleaningRefusal.NOTE_REQUIRED)
        return after

    def after(
        self, step: CleaningStep, actor_name: str, at: datetime, note: str | None
    ) -> CleaningTask:
        task = replace(self, step_started_at=at)
        match step:
            case CleaningStep.START:
                return replace(task, started_by=actor_name)
            case CleaningStep.FINISH:
                return replace(task, rejection_note=None)
            case CleaningStep.RELEASE:
                return replace(task, closed_at=at, outcome=CleaningOutcome.RELEASED)
            case CleaningStep.REJECT:
                return replace(task, started_by=None, rejection_note=note)
