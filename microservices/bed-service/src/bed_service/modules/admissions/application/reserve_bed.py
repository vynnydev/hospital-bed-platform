"""Each function runs inside one transaction: everything is saved, or nothing is."""

from dataclasses import dataclass
from uuid import UUID, uuid7

from bed_service.modules.admissions.application.admit_patient import (
    AdmissionStore,
    NotFoundError,
)
from bed_service.modules.admissions.domain.admission import PatientAlreadyAdmittedError
from bed_service.modules.audit.application.audit_log import AuditLog
from bed_service.modules.audit.domain.audit_event import Actor, AuditAction, AuditEvent
from bed_service.modules.beds.application.bed_store import BedStore
from bed_service.modules.beds.application.reservations import ReservationStore, lock_active
from bed_service.modules.beds.domain.reservation import (
    Reservation,
    ReservationOutcome,
    ReservationRefusal,
    ReservationRefusedError,
    deadline,
    ensure_explained,
)


@dataclass(frozen=True, slots=True)
class ReserveBed:
    bed_id: UUID
    request_id: UUID
    actor: Actor
    reason: str | None
    # None uses the default of the project.
    minutes: int | None = None


def reserve_bed(
    command: ReserveBed,
    beds: BedStore,
    admissions: AdmissionStore,
    reservations: ReservationStore,
    audit: AuditLog,
) -> Reservation:
    # The same order everywhere: room, bed, request and reservations.
    bed = beds.lock(command.bed_id)
    request = admissions.lock_request(command.request_id)
    if bed is None or request is None:
        raise NotFoundError
    active = lock_active(bed, request.id, reservations, audit)
    bed.ensure_available()
    request.ensure_fits(bed)
    if admissions.has_open_admission(request.patient.id):
        raise PatientAlreadyAdmittedError
    # The bed is available, so what is still active holds another bed for the same patient.
    if active:
        raise ReservationRefusedError(ReservationRefusal.PATIENT_ALREADY_RESERVED)

    reservation = Reservation(
        id=uuid7(),
        bed_id=bed.id,
        bed_request_id=request.id,
        reason=ensure_explained(command.reason),
        reserved_at=bed.checked_at,
        expires_at=deadline(command.minutes, bed.checked_at),
    )
    reservations.add(reservation)
    audit.record(
        AuditEvent(
            actor=command.actor,
            action=AuditAction.BED_RESERVED,
            occurred_at=bed.checked_at,
            bed_id=bed.id,
            details={
                "reservation_id": str(reservation.id),
                "bed_request_id": str(request.id),
                "reason": reservation.reason,
                "expires_at": reservation.expires_at.isoformat(),
            },
        )
    )
    return reservation


def cancel_reservation(
    reservation_id: UUID,
    reason: str | None,
    actor: Actor,
    beds: BedStore,
    reservations: ReservationStore,
    audit: AuditLog,
) -> None:
    """Receives the reservation, never the bed: an old screen cannot cancel the one of another."""
    found = reservations.find(reservation_id)
    bed = beds.lock(found.bed_id) if found else None
    if bed is None:
        raise NotFoundError
    # Read again after the lock: somebody may have used or cancelled it meanwhile.
    for reservation in lock_active(bed, None, reservations, audit):
        if reservation.id == reservation_id:
            break
    else:
        raise ReservationRefusedError(ReservationRefusal.RESERVATION_ENDED)
    if reservation.transfer_id:
        raise ReservationRefusedError(ReservationRefusal.HELD_FOR_TRANSFER)
    reason = ensure_explained(reason)

    # Straight to available: nobody used the bed.
    reservations.save_end(reservation.end(ReservationOutcome.CANCELLED, bed.checked_at))
    audit.record(
        AuditEvent(
            actor=actor,
            action=AuditAction.BED_UNRESERVED,
            occurred_at=bed.checked_at,
            bed_id=bed.id,
            details={"reservation_id": str(reservation_id), "reason": reason},
        )
    )
