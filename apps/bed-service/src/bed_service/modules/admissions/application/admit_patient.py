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
    find_warnings,
)
from bed_service.modules.audit.application.audit_log import AuditLog
from bed_service.modules.audit.domain.audit_event import Actor, AuditAction, AuditEvent
from bed_service.modules.beds.application.bed_store import BedStore
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.domain.placed_bed import PlacedBed


class NotFoundError(Exception):
    """The bed or the request does not exist."""


class AdmissionStore(Protocol):
    def find_request(self, request_id: UUID) -> BedRequest | None: ...

    def lock_request(self, request_id: UUID) -> BedRequest | None: ...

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
    command: AdmitPatient, beds: BedStore, admissions: AdmissionStore, audit: AuditLog
) -> UUID:
    """Runs inside one transaction: everything below is saved, or nothing is."""
    # The same order everywhere: room, bed and request.
    bed = beds.lock(command.bed_id)
    request = admissions.lock_request(command.request_id)
    bed, request, warnings = _check(bed, request, admissions)
    if warnings and not command.justification:
        raise JustificationRequiredError(warnings)

    admission_id = admissions.open_admission(request, bed.id, command.at)
    beds.change_state(bed.id, BedState.OCCUPIED)
    audit.record(
        AuditEvent(
            actor=command.actor,
            action=AuditAction.PATIENT_ADMITTED,
            occurred_at=command.at,
            bed_id=bed.id,
            admission_id=admission_id,
            details={"warnings": warnings, "justification": command.justification}
            if warnings
            else {},
        )
    )
    return admission_id


def preview_warnings(
    bed_id: UUID, request_id: UUID, beds: BedStore, admissions: AdmissionStore
) -> tuple[CompatibilityWarning, ...]:
    """What the screen shows before confirming. Admitting checks everything again."""
    bed = beds.find(bed_id)
    request = admissions.find_request(request_id)
    return _check(bed, request, admissions)[2]


def _check(
    bed: PlacedBed | None, request: BedRequest | None, admissions: AdmissionStore
) -> tuple[PlacedBed, BedRequest, tuple[CompatibilityWarning, ...]]:
    if bed is None or request is None:
        raise NotFoundError
    bed.ensure_available()
    request.ensure_fits(bed)
    return bed, request, find_warnings(request, bed, admissions.genders_in(bed.room_bed_ids))
