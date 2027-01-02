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
    # When a patient of a transfer left the other bed. From then on, there is no deadline.
    transit_started_at: datetime | None = None

    def is_active(self, at: datetime) -> bool:
        """At the exact time of the deadline, it is already over."""
        return self.ended_at is None and _holds(self.expires_at, self.transit_started_at, at)

    def start_transit(self, at: datetime) -> Reservation:
        return replace(self, transit_started_at=at)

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


def _holds(expires_at: datetime, transit_started_at: datetime | None, at: datetime) -> bool:
    return transit_started_at is not None or at < expires_at


def current_state(
    saved: BedState,
    expires_at: datetime | None,
    transit_started_at: datetime | None,
    at: datetime,
) -> BedState:
    """The only place that decides if a bed is reserved: that state is never saved.

    So the bed is free at the deadline, even if nothing ran since then. Receives the dates of the
    open reservation of the bed, or null.
    """
    if saved is BedState.AVAILABLE and expires_at and _holds(expires_at, transit_started_at, at):
        return BedState.RESERVED
    return saved
