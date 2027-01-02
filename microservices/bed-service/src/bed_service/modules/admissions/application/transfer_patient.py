"""Moving a patient to another bed of the same hospital: from the request to the reserved bed.

Each function that changes something runs inside one transaction: everything is saved, or nothing
is. All of them lock the bed where the patient is, so two never change one transfer together.
"""

from collections.abc import Collection, Mapping
from dataclasses import dataclass, replace
from datetime import datetime
from typing import Protocol
from uuid import UUID, uuid7

from bed_service.modules.admissions.domain.admission import (
    BedRequest,
    CompatibilityWarning,
    Gender,
    find_warnings,
)
from bed_service.modules.admissions.domain.discharge import Admission, DepartureReason
from bed_service.modules.admissions.domain.transfer import (
    Transfer,
    TransferOutcome,
    TransferRefusal,
    TransferRefusedError,
    TransferState,
    ensure_explained,
)
from bed_service.modules.audit.application.audit_log import AuditLog
from bed_service.modules.audit.domain.audit_event import Actor, AuditAction, AuditEvent
from bed_service.modules.beds.application.bed_store import BedStore
from bed_service.modules.beds.application.reservations import ReservationStore, lock_active
from bed_service.modules.beds.domain.layout import BedState, Specialty
from bed_service.modules.beds.domain.placed_bed import PlacedBed
from bed_service.modules.beds.domain.reservation import (
    Reservation,
    ReservationOutcome,
    deadline,
)


class TransferNotFoundError(Exception):
    """The admission, the transfer or the bed does not exist."""


class PatientStore(Protocol):
    def find_admission(self, admission_id: UUID) -> Admission | None: ...

    def find_request(self, request_id: UUID) -> BedRequest | None: ...

    def genders_in(self, bed_ids: Collection[UUID]) -> set[Gender]: ...


class TransferStore(Protocol):
    def find(self, transfer_id: UUID) -> Transfer | None: ...

    def find_open(self, admission_id: UUID) -> Transfer | None: ...

    def add(self, transfer: Transfer) -> None: ...

    def save_end(self, transfer: Transfer) -> None: ...


@dataclass(frozen=True, slots=True)
class Stores:
    beds: BedStore
    patients: PatientStore
    reservations: ReservationStore
    transfers: TransferStore
    audit: AuditLog


@dataclass(frozen=True, slots=True)
class RequestTransfer:
    admission_id: UUID
    needed_specialty: Specialty | None
    reason: str | None
    actor: Actor


@dataclass(frozen=True, slots=True)
class ApproveTransfer:
    transfer_id: UUID
    bed_id: UUID
    actor: Actor
    # None uses the default of a reservation.
    minutes: int | None = None
    justification: str | None = None


@dataclass(frozen=True, slots=True)
class EndTransfer:
    transfer_id: UUID
    reason: str | None
    actor: Actor


def request_transfer(command: RequestTransfer, stores: Stores) -> UUID:
    """Nothing is reserved yet: the bed manager chooses the bed."""
    found = stores.patients.find_admission(command.admission_id)
    bed = stores.beds.lock(found.bed_id) if found else None
    # Read again after the lock: the patient may have left while this one waited.
    admission = stores.patients.find_admission(command.admission_id)
    if bed is None or admission is None:
        raise TransferNotFoundError
    if admission.closed_at:
        raise TransferRefusedError(TransferRefusal.ADMISSION_CLOSED)
    if admission.bed_id != bed.id:
        raise TransferRefusedError(TransferRefusal.STEP_CHANGED)
    if stores.transfers.find_open(admission.id):
        raise TransferRefusedError(TransferRefusal.ALREADY_REQUESTED)

    transfer = Transfer(
        id=uuid7(),
        admission_id=admission.id,
        from_bed_id=bed.id,
        needed_specialty=command.needed_specialty,
        reason=ensure_explained(command.reason),
        requested_by=command.actor.name,
        requested_at=bed.checked_at,
    )
    stores.transfers.add(transfer)
    _record(
        stores.audit,
        transfer,
        AuditAction.TRANSFER_REQUESTED,
        command.actor,
        bed.checked_at,
        {"reason": transfer.reason},
    )
    return transfer.id


def approve_transfer(command: ApproveTransfer, stores: Stores) -> Reservation:
    """Holds the chosen bed. The patient is still in the other one."""
    found = stores.transfers.find(command.transfer_id)
    if found is None:
        raise TransferNotFoundError
    origin, destination = stores.beds.lock_both(found.from_bed_id, command.bed_id)
    if origin is None or destination is None:
        raise TransferNotFoundError
    transfer, admission, held = _read_again(found.id, destination, stores)
    if held:
        raise TransferRefusedError(TransferRefusal.STEP_CHANGED)
    warnings = _check(transfer, admission, origin, destination, stores.patients)
    if warnings and not command.justification:
        raise TransferRefusedError(TransferRefusal.JUSTIFICATION_REQUIRED, warnings)

    at = destination.checked_at
    reservation = Reservation(
        id=uuid7(),
        bed_id=destination.id,
        # The request that brought the patient in: a patient never has two reservations.
        bed_request_id=admission.bed_request_id,
        reason=transfer.reason,
        reserved_at=at,
        expires_at=deadline(command.minutes, at),
        transfer_id=transfer.id,
    )
    stores.reservations.add(reservation)
    details: dict[str, object] = {"expires_at": reservation.expires_at.isoformat()}
    if warnings:
        details |= {"warnings": warnings, "justification": command.justification}
    _record(
        stores.audit,
        transfer,
        AuditAction.TRANSFER_APPROVED,
        command.actor,
        at,
        details,
        reservation,
    )
    return reservation


def preview_transfer(
    transfer_id: UUID, bed_id: UUID, stores: Stores
) -> tuple[CompatibilityWarning, ...]:
    """What the screen shows before approving. Approving checks everything again."""
    transfer = stores.transfers.find(transfer_id)
    destination = stores.beds.find(bed_id)
    if transfer is None or destination is None:
        raise TransferNotFoundError
    origin = stores.beds.find(transfer.from_bed_id)
    admission = stores.patients.find_admission(transfer.admission_id)
    if origin is None or admission is None:
        raise TransferNotFoundError
    transfer.ensure_open()
    found = stores.reservations.list_open(bed_id, admission.bed_request_id)
    if any(r.transfer_id == transfer.id and r.is_active(destination.checked_at) for r in found):
        raise TransferRefusedError(TransferRefusal.STEP_CHANGED)
    return _check(transfer, admission, origin, destination, stores.patients)


def reject_transfer(command: EndTransfer, stores: Stores) -> None:
    _end(
        command,
        stores,
        TransferState.PENDING,
        TransferOutcome.REJECTED,
        AuditAction.TRANSFER_REJECTED,
    )


def withdraw_transfer(command: EndTransfer, stores: Stores) -> None:
    """Who asked gives up. After the approval, only the bed manager cancels."""
    _end(
        command,
        stores,
        TransferState.PENDING,
        TransferOutcome.CANCELLED,
        AuditAction.TRANSFER_WITHDRAWN,
    )


def cancel_transfer(command: EndTransfer, stores: Stores) -> None:
    """The chosen bed is available again, and the patient stays."""
    _end(
        command,
        stores,
        TransferState.APPROVED,
        TransferOutcome.CANCELLED,
        AuditAction.TRANSFER_CANCELLED,
    )


def cancel_for_departure(
    admission: Admission,
    bed: PlacedBed,
    departure: DepartureReason,
    actor: Actor,
    reservations: ReservationStore,
    transfers: TransferStore,
    audit: AuditLog,
) -> None:
    """A patient who left goes to no other bed. Receives the bed already locked."""
    transfer = transfers.find_open(admission.id)
    if transfer is None:
        return
    held = _held_for(transfer, lock_active(bed, admission.bed_request_id, reservations, audit))
    if held:
        reservations.save_end(held.end(ReservationOutcome.CANCELLED, bed.checked_at))
    transfers.save_end(transfer.end(TransferOutcome.CANCELLED, bed.checked_at, None))
    _record(
        audit,
        transfer,
        AuditAction.TRANSFER_CANCELLED,
        actor,
        bed.checked_at,
        {"departure_reason": departure},
        held,
    )


def _end(
    command: EndTransfer,
    stores: Stores,
    expected: TransferState,
    outcome: TransferOutcome,
    action: AuditAction,
) -> None:
    found = stores.transfers.find(command.transfer_id)
    bed = stores.beds.lock(found.from_bed_id) if found else None
    if found is None or bed is None:
        raise TransferNotFoundError
    transfer, _, held = _read_again(found.id, bed, stores)
    if transfer.state(is_bed_held=held is not None) is not expected:
        raise TransferRefusedError(TransferRefusal.STEP_CHANGED)
    reason = ensure_explained(command.reason)

    if held:
        # Straight to available: nobody used the bed.
        stores.reservations.save_end(held.end(ReservationOutcome.CANCELLED, bed.checked_at))
    stores.transfers.save_end(transfer.end(outcome, bed.checked_at, reason))
    _record(stores.audit, transfer, action, command.actor, bed.checked_at, {"reason": reason}, held)


def _read_again(
    transfer_id: UUID, bed: PlacedBed, stores: Stores
) -> tuple[Transfer, Admission, Reservation | None]:
    """After the lock: somebody may have changed it while this one waited."""
    transfer = stores.transfers.find(transfer_id)
    admission = stores.patients.find_admission(transfer.admission_id) if transfer else None
    if transfer is None or admission is None:
        raise TransferNotFoundError
    transfer.ensure_open()
    active = lock_active(bed, admission.bed_request_id, stores.reservations, stores.audit)
    return transfer, admission, _held_for(transfer, active)


def _held_for(transfer: Transfer, active: Collection[Reservation]) -> Reservation | None:
    return next((r for r in active if r.transfer_id == transfer.id), None)


def _check(
    transfer: Transfer,
    admission: Admission,
    origin: PlacedBed,
    destination: PlacedBed,
    patients: PatientStore,
) -> tuple[CompatibilityWarning, ...]:
    if destination.state is not BedState.AVAILABLE:
        raise TransferRefusedError(TransferRefusal.BED_NOT_AVAILABLE)
    if destination.hospital_id != origin.hospital_id:
        raise TransferRefusedError(TransferRefusal.DIFFERENT_HOSPITAL)
    request = patients.find_request(admission.bed_request_id)
    if request is None:
        raise TransferNotFoundError
    # In the same room, the patient is in this list too, and nobody is the opposite of themselves.
    return find_warnings(
        replace(request, needed_specialty=transfer.needed_specialty),
        destination,
        patients.genders_in(destination.room_bed_ids),
    )


def _record(
    audit: AuditLog,
    transfer: Transfer,
    action: AuditAction,
    actor: Actor,
    at: datetime,
    details: Mapping[str, object],
    reservation: Reservation | None = None,
) -> None:
    references = {"transfer_id": str(transfer.id)}
    if reservation:
        references["reservation_id"] = str(reservation.id)
    audit.record(
        AuditEvent(
            actor=actor,
            action=action,
            occurred_at=at,
            bed_id=transfer.from_bed_id,
            related_bed_id=reservation.bed_id if reservation else None,
            admission_id=transfer.admission_id,
            details=references | dict(details),
        )
    )
