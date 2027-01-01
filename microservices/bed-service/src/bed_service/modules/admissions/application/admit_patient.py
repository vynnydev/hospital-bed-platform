from collections.abc import Collection
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol
from uuid import UUID

from bed_service.modules.admissions.domain.admission import (
    BedRequest,
    CompatibilityWarning,
    Gender,
    JustificationRequiredError,
    ReservedElsewhereError,
    find_warnings,
)
from bed_service.modules.audit.application.audit_log import AuditLog
from bed_service.modules.audit.domain.audit_event import Actor, AuditAction, AuditEvent
from bed_service.modules.beds.application.bed_store import BedStore
from bed_service.modules.beds.application.reservations import ReservationStore, lock_active
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.domain.placed_bed import PlacedBed
from bed_service.modules.beds.domain.reservation import Reservation, ReservationOutcome


class NotFoundError(Exception):
    """The bed or the request does not exist."""


class AdmissionStore(Protocol):
    def find_request(self, request_id: UUID) -> BedRequest | None: ...

    def lock_request(self, request_id: UUID) -> BedRequest | None: ...

    def has_open_admission(self, patient_id: UUID) -> bool: ...

    def genders_in(self, bed_ids: Collection[UUID]) -> set[Gender]:
        """Genders of the patients who are in these beds now."""

    def open_admission(self, request: BedRequest, bed_id: UUID, at: datetime) -> UUID:
        """Opens the admission and the occupancy, and closes the request."""


@dataclass(frozen=True, slots=True)
class AdmitPatient:
    bed_id: UUID
    request_id: UUID
    actor: Actor
    at: datetime
    justification: str | None = None


def admit_patient(
    command: AdmitPatient,
    beds: BedStore,
    admissions: AdmissionStore,
    reservations: ReservationStore,
    audit: AuditLog,
) -> UUID:
    """Runs inside one transaction: everything below is saved, or nothing is."""
    # The same order everywhere: room, bed, request and reservations.
    bed = beds.lock(command.bed_id)
    request = admissions.lock_request(command.request_id)
    if bed is None or request is None:
        raise NotFoundError
    active = lock_active(bed, request.id, reservations, audit)
    warnings = _check(bed, request, active, admissions)
    if warnings and not command.justification:
        raise JustificationRequiredError(warnings)

    admission_id = admissions.open_admission(request, bed.id, command.at)
    beds.change_state(bed.id, BedState.OCCUPIED)
    details: dict[str, object] = {}
    if warnings:
        details = {"warnings": warnings, "justification": command.justification}
    # After the check, only the reservation of this bed for this patient is left.
    for reservation in active:
        reservations.save_end(reservation.end(ReservationOutcome.FULFILLED, bed.checked_at))
        details["reservation_id"] = str(reservation.id)
    audit.record(
        AuditEvent(
            actor=command.actor,
            action=AuditAction.PATIENT_ADMITTED,
            occurred_at=command.at,
            bed_id=bed.id,
            admission_id=admission_id,
            details=details,
        )
    )
    return admission_id


def preview_warnings(
    bed_id: UUID,
    request_id: UUID,
    beds: BedStore,
    admissions: AdmissionStore,
    reservations: ReservationStore,
) -> tuple[CompatibilityWarning, ...]:
    """What the screen shows before confirming. Admitting checks everything again."""
    bed = beds.find(bed_id)
    request = admissions.find_request(request_id)
    if bed is None or request is None:
        raise NotFoundError
    found = reservations.list_open(bed_id, request_id)
    active = [reservation for reservation in found if reservation.is_active(bed.checked_at)]
    return _check(bed, request, active, admissions)


def _check(
    bed: PlacedBed,
    request: BedRequest,
    active: Collection[Reservation],
    admissions: AdmissionStore,
) -> tuple[CompatibilityWarning, ...]:
    bed.ensure_can_receive(request.id)
    request.ensure_fits(bed)
    if any(reservation.bed_id != bed.id for reservation in active):
        raise ReservedElsewhereError
    return find_warnings(request, bed, admissions.genders_in(bed.room_bed_ids))
