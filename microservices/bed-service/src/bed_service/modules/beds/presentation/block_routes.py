from datetime import UTC, datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict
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
from bed_service.shared.database import get_engine
from bed_service.shared.input import FreeText

router = APIRouter(prefix="/beds/{bed_id}", tags=["blocks"])

Database = Annotated[Engine, Depends(get_engine)]


class NewBlock(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: BlockReason
    note: FreeText = ""


class BlockChanged(BaseModel):
    """The id of the block that was opened or ended."""

    id: UUID


class Refusal(BaseModel):
    detail: BlockRefusal


NOT_FOUND: dict[int | str, dict[str, Any]] = {
    status.HTTP_404_NOT_FOUND: {"description": "The bed or the block does not exist"}
}
REFUSED: dict[int | str, dict[str, Any]] = {
    **NOT_FOUND,
    status.HTTP_409_CONFLICT: {"model": Refusal},
}


@router.get("/block", responses=NOT_FOUND)
def get_block(bed_id: UUID, database: Database) -> OpenBlock:
    with database.connect() as connection:
        block = SqlBlockStore(connection).find_open(bed_id)
    if block is None:
        raise _not_found()
    return block


@router.post("/block", status_code=201, responses=REFUSED)
def create_block(bed_id: UUID, new: NewBlock, database: Database) -> BlockChanged:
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


@router.post("/unblock", responses=REFUSED)
def end_block(bed_id: UUID, database: Database) -> BlockChanged:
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
