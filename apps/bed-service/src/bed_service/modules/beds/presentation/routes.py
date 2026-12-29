from typing import Annotated, Any
from uuid import UUID, uuid7

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import Engine, Table

from bed_service.modules.beds.domain.layout import (
    AlreadyRegisteredError,
    BedKind,
    BedState,
    CorridorSide,
    Floor,
    Hospital,
    ParentNotFoundError,
    Specialty,
)
from bed_service.modules.beds.infrastructure import registry, tables
from bed_service.shared.database import get_engine

router = APIRouter(tags=["registry"])

Database = Annotated[Engine, Depends(get_engine)]
# Control characters are refused: PostgreSQL does not store all of them.
Name = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=60, pattern=r"^[^\x00-\x1f\x7f]+$"
    ),
]
Position = Annotated[int, Field(ge=1, le=999)]


class NewPlace(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name


class NewFloor(NewPlace):
    level: Annotated[int, Field(ge=-9, le=99, description="0 is the ground floor")]


class NewDepartment(NewPlace):
    position: Position
    specialty: Specialty | None = None


class NewRoom(NewPlace):
    corridor_side: CorridorSide
    position: Position


class NewBed(NewPlace):
    kind: BedKind = BedKind.INPATIENT
    position: Position


class Created(BaseModel):
    id: UUID


class Problem(BaseModel):
    detail: str


NOT_FOUND: dict[int | str, dict[str, Any]] = {status.HTTP_404_NOT_FOUND: {"model": Problem}}
REFUSED = NOT_FOUND | {status.HTTP_409_CONFLICT: {"model": Problem}}


@router.get("/hospitals")
def list_hospitals(database: Database) -> list[Hospital]:
    """Hospitals and their floors. The departments of each floor come in `GET /floors/{id}`."""
    with database.connect() as connection:
        return registry.list_hospitals(connection)


@router.get("/floors/{floor_id}", responses=NOT_FOUND)
def get_floor(floor_id: UUID, database: Database) -> Floor:
    """A complete floor: departments, rooms and beds, in the order of the map."""
    with database.connect() as connection:
        floor = registry.find_floor(connection, floor_id)
    if floor is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    return floor


@router.post("/hospitals/{hospital_id}/floors", status_code=201, responses=REFUSED)
def add_floor(hospital_id: UUID, floor: NewFloor, database: Database) -> Created:
    return _add(database, tables.floors, floor, hospital_id=hospital_id)


@router.post("/floors/{floor_id}/departments", status_code=201, responses=REFUSED)
def add_department(floor_id: UUID, department: NewDepartment, database: Database) -> Created:
    return _add(database, tables.departments, department, floor_id=floor_id)


@router.post("/departments/{department_id}/rooms", status_code=201, responses=REFUSED)
def add_room(department_id: UUID, room: NewRoom, database: Database) -> Created:
    return _add(database, tables.rooms, room, department_id=department_id)


@router.post("/rooms/{room_id}/beds", status_code=201, responses=REFUSED)
def add_bed(room_id: UUID, bed: NewBed, database: Database) -> Created:
    """A new bed starts available. Other states only come from the actions of the bed cycle."""
    return _add(database, tables.beds, bed, room_id=room_id, state=BedState.AVAILABLE)


def _add(database: Engine, table: Table, place: NewPlace, **values: Any) -> Created:
    new_id = uuid7()
    try:
        # Commits here, before the answer: 201 means the place is saved.
        with database.begin() as connection:
            registry.add_place(connection, table, id=new_id, **place.model_dump(), **values)
    except ParentNotFoundError as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found") from error
    except AlreadyRegisteredError as error:
        raise HTTPException(status.HTTP_409_CONFLICT, "already_registered") from error
    return Created(id=new_id)
