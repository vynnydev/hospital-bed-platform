from collections.abc import Collection
from dataclasses import asdict
from datetime import datetime
from uuid import UUID, uuid7

from sqlalchemy import Connection, insert, select, update

from bed_service.modules.housekeeping.domain.cleaning import CleaningOutcome, CleaningTask
from bed_service.modules.housekeeping.infrastructure.tables import cleaning_tasks


class SqlCleaningStore:
    def __init__(self, connection: Connection) -> None:
        self._connection = connection

    def open_task(self, bed_id: UUID, at: datetime, waiting_since: datetime | None = None) -> UUID:
        task = CleaningTask(uuid7(), bed_id, waiting_since=waiting_since or at, step_started_at=at)
        self._connection.execute(insert(cleaning_tasks).values(**asdict(task)))
        return task.id

    def cancel_open_task(self, bed_id: UUID, at: datetime) -> UUID | None:
        task_id: UUID | None = self._connection.execute(
            update(cleaning_tasks)
            .where(cleaning_tasks.c.bed_id == bed_id, cleaning_tasks.c.closed_at.is_(None))
            .values(closed_at=at, outcome=CleaningOutcome.CANCELLED)
            .returning(cleaning_tasks.c.id)
        ).scalar_one_or_none()
        return task_id

    def find(self, task_id: UUID) -> CleaningTask | None:
        row = self._connection.execute(
            select(cleaning_tasks).where(cleaning_tasks.c.id == task_id)
        ).one_or_none()
        return CleaningTask(**row._mapping) if row else None

    def save(self, task: CleaningTask) -> None:
        self._connection.execute(
            update(cleaning_tasks).where(cleaning_tasks.c.id == task.id).values(**asdict(task))
        )

    def list_open(self, bed_ids: Collection[UUID]) -> list[CleaningTask]:
        rows = self._connection.execute(
            select(cleaning_tasks).where(
                cleaning_tasks.c.bed_id.in_(bed_ids), cleaning_tasks.c.closed_at.is_(None)
            )
        )
        return [CleaningTask(**row._mapping) for row in rows]
