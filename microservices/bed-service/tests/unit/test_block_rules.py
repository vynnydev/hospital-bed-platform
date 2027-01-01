import pytest

from bed_service.modules.beds.domain.bed_block import (
    BedBlock,
    BlockReason,
    BlockRefusal,
    BlockRefusedError,
    ensure_can_block,
    ensure_can_unblock,
)
from bed_service.modules.beds.domain.layout import BedState

CANNOT_BLOCK = {
    BedState.OCCUPIED: BlockRefusal.BED_OCCUPIED,
    BedState.RESERVED: BlockRefusal.BED_RESERVED,
    BedState.BLOCKED: BlockRefusal.ALREADY_BLOCKED,
}


@pytest.mark.parametrize("state", [s for s in BedState if s not in CANNOT_BLOCK])
def test_an_empty_bed_without_a_reservation_can_be_blocked(state: BedState) -> None:
    ensure_can_block(state)


@pytest.mark.parametrize(("state", "refusal"), CANNOT_BLOCK.items())
def test_the_refusal_says_why_the_bed_cannot_be_blocked(
    state: BedState, refusal: BlockRefusal
) -> None:
    with pytest.raises(BlockRefusedError) as error:
        ensure_can_block(state)

    assert error.value.refusal is refusal


@pytest.mark.parametrize("state", BedState)
def test_only_a_blocked_bed_can_be_unblocked(state: BedState) -> None:
    if state is BedState.BLOCKED:
        ensure_can_unblock(state)
        return
    with pytest.raises(BlockRefusedError) as error:
        ensure_can_unblock(state)
    assert error.value.refusal is BlockRefusal.NOT_BLOCKED


@pytest.mark.parametrize("reason", BlockReason)
def test_only_the_reason_other_needs_a_note(reason: BlockReason) -> None:
    BedBlock(reason, "Troca da grade lateral").ensure_explained()
    if reason is not BlockReason.OTHER:
        BedBlock(reason).ensure_explained()
        return
    with pytest.raises(BlockRefusedError) as error:
        BedBlock(reason).ensure_explained()
    assert error.value.refusal is BlockRefusal.NOTE_REQUIRED
