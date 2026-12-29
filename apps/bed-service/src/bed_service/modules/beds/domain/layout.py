"""The places of a hospital, in the order used to draw the bed map."""

from dataclasses import dataclass
from enum import StrEnum
from uuid import UUID


class CorridorSide(StrEnum):
    LEFT = "left"
    RIGHT = "right"


class BedKind(StrEnum):
    INPATIENT = "inpatient"
    OBSERVATION = "observation"
    EXTRA = "extra"


class BedState(StrEnum):
    AVAILABLE = "available"
    RESERVED = "reserved"
    OCCUPIED = "occupied"
    AWAITING_CLEANING = "awaiting_cleaning"
    CLEANING = "cleaning"
    AWAITING_RELEASE = "awaiting_release"
    BLOCKED = "blocked"


class Specialty(StrEnum):
    INTENSIVE_CARE = "intensive_care"
    INTERNAL_MEDICINE = "internal_medicine"
    SURGERY = "surgery"
    PEDIATRICS = "pediatrics"


@dataclass(frozen=True, slots=True)
class Bed:
    id: UUID
    name: str
    kind: BedKind
    position: int
    state: BedState = BedState.AVAILABLE


@dataclass(frozen=True, slots=True)
class Room:
    id: UUID
    name: str
    corridor_side: CorridorSide
    position: int
    beds: tuple[Bed, ...] = ()


@dataclass(frozen=True, slots=True)
class Department:
    id: UUID
    name: str
    position: int
    rooms: tuple[Room, ...] = ()
    specialty: Specialty | None = None


@dataclass(frozen=True, slots=True)
class Floor:
    id: UUID
    name: str
    level: int
    departments: tuple[Department, ...] = ()


@dataclass(frozen=True, slots=True)
class Hospital:
    id: UUID
    name: str
    floors: tuple[Floor, ...] = ()


class RegistryError(Exception):
    """The registry refused a new place."""


class AlreadyRegisteredError(RegistryError):
    """The name or the position is already taken in the same place."""


class ParentNotFoundError(RegistryError):
    """The place that would hold the new one does not exist."""
