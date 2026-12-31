from dataclasses import dataclass
from datetime import datetime
from uuid import UUID, uuid7

from psycopg.errors import UniqueViolation
from sqlalchemy import Connection, insert, select, update
from sqlalchemy.exc import IntegrityError

from bed_service.modules.beds.domain.bed_block import (
    BedBlock,
    BlockReason,
    BlockRefusal,
    BlockRefusedError,
)
from bed_service.modules.beds.infrastructure.tables import bed_blocks


@dataclass(frozen=True, slots=True)
class OpenBlock:
    id: UUID
    reason: BlockReason
    note: str | None
    started_at: datetime


class SqlBlockStore:
    def __init__(self, connection: Connection) -> None:
        self._connection = connection

    def open_block(self, bed_id: UUID, block: BedBlock, at: datetime) -> UUID:
        block_id = uuid7()
        try:
            self._connection.execute(
                insert(bed_blocks).values(
                    id=block_id, bed_id=bed_id, reason=block.reason, note=block.note, started_at=at
                )
            )
        except IntegrityError as error:
            if isinstance(error.orig, UniqueViolation):
                raise BlockRefusedError(BlockRefusal.ALREADY_BLOCKED) from error
            raise
        return block_id

    def close_block(self, bed_id: UUID, at: datetime) -> UUID:
        block_id: UUID = self._connection.execute(
            update(bed_blocks)
            .where(bed_blocks.c.bed_id == bed_id, bed_blocks.c.ended_at.is_(None))
            .values(ended_at=at)
            .returning(bed_blocks.c.id)
        ).scalar_one()
        return block_id

    def find_open(self, bed_id: UUID) -> OpenBlock | None:
        row = self._connection.execute(
            select(
                bed_blocks.c.id, bed_blocks.c.reason, bed_blocks.c.note, bed_blocks.c.started_at
            ).where(bed_blocks.c.bed_id == bed_id, bed_blocks.c.ended_at.is_(None))
        ).one_or_none()
        return OpenBlock(row.id, row.reason, row.note, row.started_at) if row else None
