"""Rules to move a patient to another bed of the same hospital.

Written in docs/domain/bed-states.md. Going to another hospital is a departure, not a transfer.
"""

from dataclasses import dataclass, replace
from datetime import datetime
from enum import StrEnum
from uuid import UUID

from bed_service.modules.admissions.domain.admission import CompatibilityWarning
from bed_service.modules.beds.domain.layout import Specialty
from bed_service.modules.beds.domain.reservation import Reservation


class TransferOutcome(StrEnum):
    REJECTED = "rejected"
    CANCELLED = "cancelled"
    COMPLETED = "completed"


class TransferState(StrEnum):
    PENDING = "pending"
    APPROVED = "approved"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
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
    RESERVATION_EXPIRED = "reservation_expired"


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
    # Null when it was completed, or when it ended because the patient left the hospital.
    end_reason: str | None = None
    # What the bed manager already justified for the chosen bed.
    accepted_warnings: tuple[CompatibilityWarning, ...] = ()

    def state(self, held: Reservation | None) -> TransferState:
        """Only the end is saved. The rest comes from the active reservation of the chosen bed.

        So, at the deadline of the reservation, it is pending again.
        """
        if self.outcome:
            return TransferState(self.outcome)
        if held is None:
            return TransferState.PENDING
        return TransferState.IN_PROGRESS if held.transit_started_at else TransferState.APPROVED

    def ensure_open(self) -> None:
        if self.ended_at:
            raise TransferRefusedError(TransferRefusal.TRANSFER_CLOSED)

    def end(self, outcome: TransferOutcome, at: datetime, reason: str | None) -> Transfer:
        return replace(self, outcome=outcome, ended_at=at, end_reason=reason)


def ensure_explained(reason: str | None) -> str:
    if not reason:
        raise TransferRefusedError(TransferRefusal.REASON_REQUIRED)
    return reason
