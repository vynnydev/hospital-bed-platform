"""Rules to hold a bed for one patient. Written in docs/domain/bed-states.md."""

from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from enum import StrEnum
from uuid import UUID

from bed_service.modules.beds.domain.layout import BedState

DEFAULT_MINUTES = 2 * 60
MAX_MINUTES = 24 * 60


class ReservationOutcome(StrEnum):
    FULFILLED = "fulfilled"
    CANCELLED = "cancelled"
    EXPIRED = "expired"


class ReservationRefusal(StrEnum):
    PATIENT_ALREADY_RESERVED = "patient_already_reserved"
    RESERVATION_ENDED = "reservation_ended"
    REASON_REQUIRED = "reason_required"
    INVALID_DURATION = "invalid_duration"
    HELD_FOR_TRANSFER = "held_for_transfer"


class ReservationRefusedError(Exception):
    def __init__(self, refusal: ReservationRefusal) -> None:
        super().__init__(refusal)
        self.refusal = refusal


@dataclass(frozen=True, slots=True)
class Reservation:
    id: UUID
    bed_id: UUID
    bed_request_id: UUID
    reason: str
    reserved_at: datetime
    expires_at: datetime
    ended_at: datetime | None = None
    outcome: ReservationOutcome | None = None
    # Null when the patient waits for a bed.
    transfer_id: UUID | None = None

    def is_active(self, at: datetime) -> bool:
        """At the exact time of the deadline, it is already over."""
        return self.ended_at is None and at < self.expires_at

    def end(self, outcome: ReservationOutcome, at: datetime) -> Reservation:
        return replace(self, ended_at=at, outcome=outcome)


def deadline(minutes: int | None, at: datetime) -> datetime:
    if minutes is None:
        minutes = DEFAULT_MINUTES
    if not 1 <= minutes <= MAX_MINUTES:
        raise ReservationRefusedError(ReservationRefusal.INVALID_DURATION)
    return at + timedelta(minutes=minutes)


def ensure_explained(reason: str | None) -> str:
    if not reason:
        raise ReservationRefusedError(ReservationRefusal.REASON_REQUIRED)
    return reason


def current_state(saved: BedState, reserved_until: datetime | None, at: datetime) -> BedState:
    """The only place that decides if a bed is reserved: that state is never saved.

    So the bed is free at the deadline, even if nothing ran since then.
    """
    if saved is BedState.AVAILABLE and reserved_until and at < reserved_until:
        return BedState.RESERVED
    return saved
