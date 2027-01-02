"""Rules to move a patient to another bed of the same hospital.

Written in docs/domain/bed-states.md. Going to another hospital is a departure, not a transfer.
"""

from dataclasses import dataclass, replace
from datetime import datetime
from enum import StrEnum
from uuid import UUID

from bed_service.modules.admissions.domain.admission import CompatibilityWarning
from bed_service.modules.beds.domain.layout import Specialty


class TransferOutcome(StrEnum):
    REJECTED = "rejected"
    CANCELLED = "cancelled"


class TransferState(StrEnum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    CANCELLED = "cancelled"


class TransferRefusal(StrEnum):
    ADMISSION_CLOSED = "admission_closed"
    ALREADY_REQUESTED = "already_requested"
    TRANSFER_CLOSED = "transfer_closed"
    STEP_CHANGED = "step_changed"
    REASON_REQUIRED = "reason_required"
    BED_NOT_AVAILABLE = "bed_not_available"
    DIFFERENT_HOSPITAL = "different_hospital"
    JUSTIFICATION_REQUIRED = "justification_required"
    INVALID_DURATION = "invalid_duration"


class TransferRefusedError(Exception):
    def __init__(
        self, refusal: TransferRefusal, warnings: tuple[CompatibilityWarning, ...] = ()
    ) -> None:
        super().__init__(refusal)
        self.refusal = refusal
        self.warnings = warnings


@dataclass(frozen=True, slots=True)
class Transfer:
    id: UUID
    admission_id: UUID
    from_bed_id: UUID
    # What the patient needs now, which may not be what the first request asked for.
    needed_specialty: Specialty | None
    reason: str
    requested_by: str
    requested_at: datetime
    ended_at: datetime | None = None
    outcome: TransferOutcome | None = None
    # Null when it ended because the patient left the hospital.
    end_reason: str | None = None

    def state(self, *, is_bed_held: bool) -> TransferState:
        """Only the end is saved. So, at the deadline of the reservation, it is pending again."""
        if self.outcome:
            return TransferState(self.outcome)
        return TransferState.APPROVED if is_bed_held else TransferState.PENDING

    def ensure_open(self) -> None:
        if self.ended_at:
            raise TransferRefusedError(TransferRefusal.TRANSFER_CLOSED)

    def end(self, outcome: TransferOutcome, at: datetime, reason: str | None) -> Transfer:
        return replace(self, outcome=outcome, ended_at=at, end_reason=reason)


def ensure_explained(reason: str | None) -> str:
    if not reason:
        raise TransferRefusedError(TransferRefusal.REASON_REQUIRED)
    return reason
