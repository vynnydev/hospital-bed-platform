from collections.abc import Collection
from typing import Protocol
from uuid import UUID

from bed_service.modules.audit.application.audit_log import SYSTEM, AuditLog
from bed_service.modules.audit.domain.audit_event import AuditAction, AuditEvent
from bed_service.modules.beds.domain.placed_bed import PlacedBed
from bed_service.modules.beds.domain.reservation import Reservation, ReservationOutcome


class ReservationStore(Protocol):
    """An open reservation has no end yet, but its deadline may have passed."""

    def find(self, reservation_id: UUID) -> Reservation | None: ...

    def list_open(self, bed_id: UUID, request_id: UUID | None) -> list[Reservation]:
        """The open ones of the bed or of the request."""

    def lock_open(self, bed_id: UUID, request_id: UUID | None) -> list[Reservation]:
        """The same, held until the end of the transaction. Always in the order of the id."""

    def list_active(self, request_ids: Collection[UUID]) -> list[Reservation]: ...

    def find_last(self, transfer_id: UUID) -> Reservation | None:
        """The most recent one of a transfer, even if it ended. None when nobody approved it."""

    def add(self, reservation: Reservation) -> None: ...

    def save_transit(self, reservation: Reservation) -> None: ...

    def save_end(self, reservation: Reservation) -> None: ...


def lock_active(
    bed: PlacedBed, request_id: UUID | None, reservations: ReservationStore, audit: AuditLog
) -> list[Reservation]:
    """What still holds the bed or the patient. Ends, on the way, what is past the deadline.

    Comes after the locks of the bed and of the request.
    """
    active = []
    for reservation in reservations.lock_open(bed.id, request_id):
        if reservation.is_active(bed.checked_at):
            active.append(reservation)
            continue
        # The history shows when it ended, not when somebody noticed.
        end = reservation.expires_at
        reservations.save_end(reservation.end(ReservationOutcome.EXPIRED, end))
        audit.record(
            AuditEvent(
                actor=SYSTEM,
                action=AuditAction.RESERVATION_EXPIRED,
                occurred_at=end,
                bed_id=reservation.bed_id,
                details={"reservation_id": str(reservation.id)},
            )
        )
    return active
