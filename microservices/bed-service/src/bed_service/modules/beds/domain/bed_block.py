"""Rules to take a bed out of use and back. Written in docs/domain/bed-states.md."""

from dataclasses import dataclass
from enum import StrEnum

from bed_service.modules.beds.domain.layout import BedState


class BlockReason(StrEnum):
    MAINTENANCE = "maintenance"
    ISOLATION = "isolation"
    STAFF_SHORTAGE = "staff_shortage"
    OTHER = "other"


class BlockRefusal(StrEnum):
    BED_OCCUPIED = "bed_occupied"
    BED_RESERVED = "bed_reserved"
    ALREADY_BLOCKED = "already_blocked"
    NOT_BLOCKED = "not_blocked"
    NOTE_REQUIRED = "note_required"


class BlockRefusedError(Exception):
    def __init__(self, refusal: BlockRefusal) -> None:
        super().__init__(refusal)
        self.refusal = refusal


@dataclass(frozen=True, slots=True)
class BedBlock:
    reason: BlockReason
    note: str | None = None

    def ensure_explained(self) -> None:
        if self.reason is BlockReason.OTHER and not self.note:
            raise BlockRefusedError(BlockRefusal.NOTE_REQUIRED)


# The patient leaves, or the reservation is cancelled, before the bed is blocked.
_CANNOT_BLOCK = {
    BedState.OCCUPIED: BlockRefusal.BED_OCCUPIED,
    BedState.RESERVED: BlockRefusal.BED_RESERVED,
    BedState.BLOCKED: BlockRefusal.ALREADY_BLOCKED,
}


def ensure_can_block(state: BedState) -> None:
    if refusal := _CANNOT_BLOCK.get(state):
        raise BlockRefusedError(refusal)


def ensure_can_unblock(state: BedState) -> None:
    if state is not BedState.BLOCKED:
        raise BlockRefusedError(BlockRefusal.NOT_BLOCKED)
