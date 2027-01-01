"""A bed with what an admission needs to know about the place around it."""

from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from bed_service.modules.beds.domain.layout import BedState, Specialty


class BedNotAvailableError(Exception):
    """Only an available bed can receive a patient."""


@dataclass(frozen=True, slots=True)
class PlacedBed:
    id: UUID
    state: BedState
    hospital_id: UUID
    department_specialty: Specialty | None
    # Every bed of the room, including this one.
    room_bed_ids: tuple[UUID, ...]
    # When the state was read, by the clock of the database. Says which reservations still hold.
    checked_at: datetime
    # The bed request that holds the bed, only while it is reserved.
    reserved_for: UUID | None = None

    def ensure_available(self) -> None:
        if self.state is not BedState.AVAILABLE:
            raise BedNotAvailableError

    def ensure_can_receive(self, request_id: UUID) -> None:
        """A reserved bed only receives the patient of the reservation."""
        if self.state is not BedState.RESERVED or self.reserved_for != request_id:
            self.ensure_available()


@dataclass(frozen=True, slots=True)
class BedPlace:
    """Where somebody finds the bed."""

    bed_id: UUID
    state: BedState
    bed_name: str
    room_name: str
    department_name: str
    floor_id: UUID
    floor_name: str
