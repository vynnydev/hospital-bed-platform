"""What other modules may ask about beds. They never touch the tables of this one."""

from collections.abc import Collection
from typing import Protocol
from uuid import UUID

from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.domain.placed_bed import BedPlace, PlacedBed


class BedStore(Protocol):
    def find(self, bed_id: UUID) -> PlacedBed | None: ...

    def lock(self, bed_id: UUID) -> PlacedBed | None:
        """Holds the room and then the bed until the end of the transaction."""

    def places_in(self, hospital_id: UUID, states: Collection[BedState]) -> list[BedPlace]:
        """By the saved state, which never says that a bed is reserved."""

    def change_state(self, bed_id: UUID, state: BedState) -> None: ...
