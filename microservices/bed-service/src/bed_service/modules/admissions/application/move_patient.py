"""The change of beds itself: a patient leaves one bed and arrives at another of the same hospital.

Each function runs inside one transaction: both beds change, or none does. Both lock the two beds,
in the same order as every other transfer.
"""

from dataclasses import dataclass, replace
from uuid import UUID

from bed_service.modules.admissions.application.transfer_patient import (
    Stores,
    TransferNotFoundError,
    find_bed_warnings,
    read_again,
    record_transfer,
)
from bed_service.modules.admissions.domain.discharge import Admission
from bed_service.modules.admissions.domain.transfer import (
    Transfer,
    TransferOutcome,
    TransferRefusal,
    TransferRefusedError,
    TransferState,
)
from bed_service.modules.audit.domain.audit_event import Actor, AuditAction
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.domain.placed_bed import PlacedBed
from bed_service.modules.beds.domain.reservation import Reservation, ReservationOutcome


@dataclass(frozen=True, slots=True)
class StartTransfer:
    transfer_id: UUID
    actor: Actor
    justification: str | None = None


@dataclass(frozen=True, slots=True)
class CompleteTransfer:
    transfer_id: UUID
    actor: Actor


@dataclass(frozen=True, slots=True)
class _Move:
    """What was read after the locks."""

    transfer: Transfer
    admission: Admission
    destination: PlacedBed
    held: Reservation


def start_transfer(command: StartTransfer, stores: Stores) -> None:
    """The patient left the bed. From now on, the new one waits for as long as it takes."""
    move = _lock(command.transfer_id, TransferState.APPROVED, stores)
    accepted = move.transfer.accepted_warnings
    warnings = find_bed_warnings(move.transfer, move.admission, move.destination, stores.patients)
    # The room may have changed since the approval. What was justified is not asked again.
    new = tuple(warning for warning in warnings if warning not in accepted)
    if new and not command.justification:
        raise TransferRefusedError(TransferRefusal.JUSTIFICATION_REQUIRED, new)

    at = move.destination.checked_at
    stores.reservations.save_transit(move.held.start_transit(at))
    details: dict[str, object] = {}
    if new:
        stores.transfers.save(replace(move.transfer, accepted_warnings=accepted + new))
        details = {"warnings": new, "justification": command.justification}
    record_transfer(
        stores.audit,
        move.transfer,
        AuditAction.TRANSFER_STARTED,
        command.actor,
        at,
        details,
        move.held,
    )


def complete_transfer(command: CompleteTransfer, stores: Stores) -> None:
    """The patient is in the new bed. The other one goes to cleaning, never to available."""
    move = _lock(command.transfer_id, TransferState.IN_PROGRESS, stores)
    transfer, destination, held = move.transfer, move.destination, move.held
    # Never a reason to refuse: the patient is already there.
    warnings = find_bed_warnings(transfer, move.admission, destination, stores.patients)

    at = destination.checked_at
    stores.patients.move(move.admission.id, destination.id, at)
    stores.reservations.save_end(held.end(ReservationOutcome.FULFILLED, at))
    stores.beds.change_state(destination.id, BedState.OCCUPIED)
    stores.beds.change_state(transfer.from_bed_id, BedState.AWAITING_CLEANING)
    # The bed is empty since the patient left it, not since the arrival.
    task_id = stores.tasks.open_task(transfer.from_bed_id, at, held.transit_started_at)
    stores.transfers.save(transfer.end(TransferOutcome.COMPLETED, at, None))
    details: dict[str, object] = {"cleaning_task_id": str(task_id)}
    if warnings:
        details["warnings"] = warnings
    record_transfer(
        stores.audit, transfer, AuditAction.TRANSFER_COMPLETED, command.actor, at, details, held
    )


def _lock(transfer_id: UUID, expected: TransferState, stores: Stores) -> _Move:
    found = stores.transfers.find(transfer_id)
    if found is None:
        raise TransferNotFoundError
    found.ensure_open()
    chosen = stores.reservations.find_last(transfer_id)
    if chosen is None:
        # Nobody approved it yet.
        raise TransferRefusedError(TransferRefusal.STEP_CHANGED)
    origin, destination = stores.beds.lock_both(found.from_bed_id, chosen.bed_id)
    if origin is None or destination is None:
        raise TransferNotFoundError
    transfer, admission, held = read_again(transfer_id, destination, stores)
    if held is None:
        raise TransferRefusedError(TransferRefusal.RESERVATION_EXPIRED)
    # Somebody may have taken this step before, or chosen another bed while this one waited.
    if transfer.state(held) is not expected or held.bed_id != destination.id:
        raise TransferRefusedError(TransferRefusal.STEP_CHANGED)
    if admission.bed_id != origin.id:
        raise TransferRefusedError(TransferRefusal.STEP_CHANGED)
    return _Move(transfer, admission, destination, held)
