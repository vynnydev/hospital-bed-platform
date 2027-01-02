"""Rules for a patient to leave. Written in docs/domain/bed-states.md.

They record what the team decided. Nothing here suggests a discharge.
"""

from dataclasses import dataclass, replace
from datetime import date, datetime, timedelta, timezone
from enum import StrEnum
from uuid import UUID

# The day of the hospital. Brazil has had no daylight saving time since 2019.
BRASILIA = timezone(timedelta(hours=-3))


class DepartureReason(StrEnum):
    DISCHARGE = "discharge"
    WITHDRAWAL = "withdrawal"
    EVASION = "evasion"
    EXTERNAL_TRANSFER = "external_transfer"
    DEATH = "death"


class DischargeRefusal(StrEnum):
    ADMISSION_CLOSED = "admission_closed"
    BED_CHANGED = "bed_changed"
    DISCHARGE_NOT_ORDERED = "discharge_not_ordered"
    DISCHARGE_ALREADY_ORDERED = "discharge_already_ordered"
    REASON_REQUIRED = "reason_required"
    INVALID_DATE = "invalid_date"


class DischargeRefusedError(Exception):
    def __init__(self, refusal: DischargeRefusal) -> None:
        super().__init__(refusal)
        self.refusal = refusal


@dataclass(frozen=True, slots=True)
class Admission:
    id: UUID
    # Where the patient is, or the last bed when the admission is closed.
    bed_id: UUID
    # The request that brought the patient in.
    bed_request_id: UUID
    admitted_at: datetime
    expected_discharge_date: date | None = None
    discharge_ordered_at: datetime | None = None
    closed_at: datetime | None = None
    departure_reason: DepartureReason | None = None

    def expect_discharge(self, day: date | None) -> Admission:
        self._ensure_not_ordered()
        if day and day < self.admitted_at.astimezone(BRASILIA).date():
            raise DischargeRefusedError(DischargeRefusal.INVALID_DATE)
        return replace(self, expected_discharge_date=day)

    def order_discharge(self, at: datetime) -> Admission:
        self._ensure_not_ordered()
        return replace(self, discharge_ordered_at=at)

    def cancel_discharge(self, reason: str | None) -> Admission:
        self._ensure_ordered()
        if not reason:
            raise DischargeRefusedError(DischargeRefusal.REASON_REQUIRED)
        return replace(self, discharge_ordered_at=None)

    def close(self, reason: DepartureReason, at: datetime) -> Admission:
        """A discharge needs the order. The other reasons are possible with or without it."""
        self._ensure_open()
        if reason is DepartureReason.DISCHARGE:
            self._ensure_ordered()
        return replace(self, closed_at=at, departure_reason=reason)

    def _ensure_open(self) -> None:
        if self.closed_at:
            raise DischargeRefusedError(DischargeRefusal.ADMISSION_CLOSED)

    def _ensure_ordered(self) -> None:
        self._ensure_open()
        if not self.discharge_ordered_at:
            raise DischargeRefusedError(DischargeRefusal.DISCHARGE_NOT_ORDERED)

    def _ensure_not_ordered(self) -> None:
        self._ensure_open()
        if self.discharge_ordered_at:
            raise DischargeRefusedError(DischargeRefusal.DISCHARGE_ALREADY_ORDERED)
