from collections.abc import Collection
from datetime import datetime
from typing import Protocol
from uuid import UUID

from bed_service.modules.housekeeping.domain.cleaning import CleaningTask


class CleaningStore(Protocol):
    def open_task(self, bed_id: UUID, at: datetime) -> UUID:
        """The bed starts to wait for cleaning."""

    def cancel_open_task(self, bed_id: UUID, at: datetime) -> UUID | None:
        """None when the bed had nothing to clean."""

    def find(self, task_id: UUID) -> CleaningTask | None: ...

    def save(self, task: CleaningTask) -> None: ...

    def list_open(self, bed_ids: Collection[UUID]) -> list[CleaningTask]: ...
