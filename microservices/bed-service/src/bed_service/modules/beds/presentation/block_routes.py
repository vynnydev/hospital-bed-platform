from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import Engine

from bed_service.modules.audit.application.audit_log import DEMO_BED_MANAGER
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.beds.application.block_bed import (
    BedNotFoundError,
    block_bed,
    unblock_bed,
)
from bed_service.modules.beds.domain.bed_block import (
    BedBlock,
    BlockReason,
    BlockRefusal,
    BlockRefusedError,
)
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.beds.infrastructure.block_store import OpenBlock, SqlBlockStore
from bed_service.modules.beds.infrastructure.reservation_store import SqlReservationStore
from bed_service.modules.housekeeping.infrastructure.cleaning_store import SqlCleaningStore
from bed_service.shared.api_docs import answers, example_id, not_found, refuses
from bed_service.shared.database import get_engine
from bed_service.shared.input import BedId, FreeText

router = APIRouter(prefix="/beds/{bed_id}", tags=["blocks"])

Database = Annotated[Engine, Depends(get_engine)]


class NewBlock(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={"examples": [{"reason": "maintenance", "note": "Grade lateral solta"}]},
    )

    reason: BlockReason
    note: Annotated[
        FreeText, Field(description="Required when the reason is `other`. No personal data")
    ] = ""


class BlockChanged(BaseModel):
    """The id of the block that was opened or ended."""

    id: UUID


class BlockRefused(BaseModel):
    detail: BlockRefusal


NO_BED = not_found("The bed does not exist")
CHANGED = BlockChanged(id=example_id(20))
BLOCK = OpenBlock(
    example_id(20),
    BlockReason.MAINTENANCE,
    "Grade lateral solta",
    datetime(2027, 1, 4, 12, 30, tzinfo=UTC),
)


@router.get(
    "/block",
    summary="Read why a bed is blocked",
    responses=answers(BLOCK) | not_found("The bed does not exist, or is not blocked"),
)
def get_block(bed_id: BedId, database: Database) -> OpenBlock:
    """The block that is open now. The ended ones are not here."""
    with database.connect() as connection:
        block = SqlBlockStore(connection).find_open(bed_id)
    if block is None:
        raise _not_found()
    return block


@router.post(
    "/block",
    status_code=201,
    summary="Block a bed",
    responses=answers(CHANGED, status.HTTP_201_CREATED)
    | NO_BED
    | refuses(
        (BlockRefused(detail=BlockRefusal.BED_OCCUPIED), "the patient leaves first"),
        (BlockRefused(detail=BlockRefusal.BED_RESERVED), "the reservation is cancelled first"),
        (BlockRefused(detail=BlockRefusal.ALREADY_BLOCKED), "there is a block open"),
        (BlockRefused(detail=BlockRefusal.NOTE_REQUIRED), "the reason `other` needs a note"),
    ),
)
def create_block(bed_id: BedId, new: NewBlock, database: Database) -> BlockChanged:
    """Takes an empty bed out of use. A cleaning that was open is cancelled."""
    try:
        # Commits here, before the answer: 201 means the bed is blocked.
        with database.begin() as connection:
            block_id = block_bed(
                bed_id,
                BedBlock(new.reason, new.note or None),
                DEMO_BED_MANAGER,
                datetime.now(UTC),
                SqlBedStore(connection),
                SqlBlockStore(connection),
                SqlCleaningStore(connection),
                SqlReservationStore(connection),
                SqlAuditLog(connection),
            )
    except BedNotFoundError as error:
        raise _not_found() from error
    except BlockRefusedError as error:
        raise _refused(error) from error
    return BlockChanged(id=block_id)


@router.post(
    "/unblock",
    summary="Unblock a bed",
    responses=answers(CHANGED)
    | NO_BED
    | refuses((BlockRefused(detail=BlockRefusal.NOT_BLOCKED), "there is no block to end")),
)
def end_block(bed_id: BedId, database: Database) -> BlockChanged:
    """The bed goes to cleaning, never straight to available."""
    try:
        with database.begin() as connection:
            block_id = unblock_bed(
                bed_id,
                DEMO_BED_MANAGER,
                datetime.now(UTC),
                SqlBedStore(connection),
                SqlBlockStore(connection),
                SqlCleaningStore(connection),
                SqlAuditLog(connection),
            )
    except BedNotFoundError as error:
        raise _not_found() from error
    except BlockRefusedError as error:
        raise _refused(error) from error
    return BlockChanged(id=block_id)


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "not_found")


def _refused(error: BlockRefusedError) -> HTTPException:
    return HTTPException(status.HTTP_409_CONFLICT, error.refusal)
