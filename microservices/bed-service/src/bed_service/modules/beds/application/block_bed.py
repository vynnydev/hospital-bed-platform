"""Each function runs inside one transaction: everything is saved, or nothing is."""

from datetime import datetime
from typing import Protocol
from uuid import UUID

from bed_service.modules.audit.application.audit_log import AuditLog
from bed_service.modules.audit.domain.audit_event import Actor, AuditAction, AuditEvent
from bed_service.modules.beds.application.bed_store import BedStore
from bed_service.modules.beds.application.reservations import ReservationStore, lock_active
from bed_service.modules.beds.domain.bed_block import (
    BedBlock,
    ensure_can_block,
    ensure_can_unblock,
)
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.domain.placed_bed import PlacedBed
from bed_service.modules.housekeeping.application.cleaning_store import CleaningStore


class BedNotFoundError(Exception):
    """The bed does not exist."""


class BlockStore(Protocol):
    def open_block(self, bed_id: UUID, block: BedBlock, at: datetime) -> UUID: ...

    def close_block(self, bed_id: UUID, at: datetime) -> UUID:
        """Ends the open block of the bed."""


def block_bed(
    bed_id: UUID,
    block: BedBlock,
    actor: Actor,
    at: datetime,
    beds: BedStore,
    blocks: BlockStore,
    tasks: CleaningStore,
    reservations: ReservationStore,
    audit: AuditLog,
) -> UUID:
    bed = _lock(bed_id, beds)
    ensure_can_block(bed.state)
    block.ensure_explained()
    lock_active(bed, None, reservations, audit)

    block_id = blocks.open_block(bed_id, block, at)
    cancelled = tasks.cancel_open_task(bed_id, at)
    beds.change_state(bed_id, BedState.BLOCKED)
    audit.record(
        AuditEvent(
            actor=actor,
            action=AuditAction.BED_BLOCKED,
            occurred_at=at,
            bed_id=bed_id,
            details={"block_id": str(block_id), "reason": block.reason, "note": block.note}
            | ({"cancelled_cleaning_task_id": str(cancelled)} if cancelled else {}),
        )
    )
    return block_id


def unblock_bed(
    bed_id: UUID,
    actor: Actor,
    at: datetime,
    beds: BedStore,
    blocks: BlockStore,
    tasks: CleaningStore,
    audit: AuditLog,
) -> UUID:
    ensure_can_unblock(_lock(bed_id, beds).state)

    block_id = blocks.close_block(bed_id, at)
    # Never straight to available: nobody knows what happened to the bed meanwhile.
    beds.change_state(bed_id, BedState.AWAITING_CLEANING)
    task_id = tasks.open_task(bed_id, at)
    audit.record(
        AuditEvent(
            actor=actor,
            action=AuditAction.BED_UNBLOCKED,
            occurred_at=at,
            bed_id=bed_id,
            details={"block_id": str(block_id), "cleaning_task_id": str(task_id)},
        )
    )
    return block_id


def _lock(bed_id: UUID, beds: BedStore) -> PlacedBed:
    bed = beds.lock(bed_id)
    if bed is None:
        raise BedNotFoundError
    return bed
