from typing import Annotated, Any
from uuid import UUID, uuid7

from fastapi import APIRouter, Depends, HTTPException, Path, status
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import Engine, Table

from bed_service.modules.beds.domain.layout import (
    AlreadyRegisteredError,
    Bed,
    BedKind,
    BedState,
    CorridorSide,
    Department,
    Floor,
    Hospital,
    ParentNotFoundError,
    Room,
    Specialty,
)
from bed_service.modules.beds.infrastructure import registry, tables
from bed_service.shared.api_docs import Problem, answers, example_id, not_found, refuses
from bed_service.shared.database import get_engine
from bed_service.shared.input import HospitalId

router = APIRouter(tags=["registry"])

Database = Annotated[Engine, Depends(get_engine)]
# Control characters are refused: PostgreSQL does not store all of them.
Name = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=60, pattern=r"^[^\x00-\x1f\x7f]+$"
    ),
]
Position = Annotated[int, Field(ge=1, le=999, description="Order in the map, from 1")]
FloorId = Annotated[UUID, Path(description="From `GET /hospitals`.")]
DepartmentId = Annotated[UUID, Path(description="From `GET /floors/{floor_id}`.")]
RoomId = Annotated[UUID, Path(description="From `GET /floors/{floor_id}`.")]


class NewPlace(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name


class NewFloor(NewPlace):
    model_config = ConfigDict(json_schema_extra={"examples": [{"name": "4º andar", "level": 4}]})

    level: Annotated[int, Field(ge=-9, le=99, description="0 is the ground floor")]


class NewDepartment(NewPlace):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [{"name": "Maternidade", "position": 1, "specialty": "internal_medicine"}]
        }
    )

    position: Position
    specialty: Annotated[
        Specialty | None,
        Field(description="Compared with what the patient needs. Null gives no warning"),
    ] = None


class NewRoom(NewPlace):
    model_config = ConfigDict(
        json_schema_extra={"examples": [{"name": "401", "corridor_side": "left", "position": 1}]}
    )

    corridor_side: Annotated[CorridorSide, Field(description="Where the map draws it")]
    position: Position


class NewBed(NewPlace):
    model_config = ConfigDict(
        json_schema_extra={"examples": [{"name": "A", "kind": "inpatient", "position": 1}]}
    )

    kind: BedKind = BedKind.INPATIENT
    position: Position


class Created(BaseModel):
    id: UUID


ADDED = (
    answers(Created(id=example_id(9)), status.HTTP_201_CREATED)
    | not_found("The place that would hold the new one does not exist")
    | refuses(
        (
            Problem(detail="already_registered"),
            "the name or the position is already taken in the same place",
        )
    )
)
HOSPITAL = Hospital(example_id(1), "Hospital Modelo", (Floor(example_id(2), "2º andar", 2),))
FLOOR = Floor(
    example_id(2),
    "2º andar",
    2,
    (
        Department(
            example_id(3),
            "UTI",
            1,
            (
                Room(
                    example_id(4),
                    "201",
                    CorridorSide.LEFT,
                    1,
                    (Bed(example_id(5), "A", BedKind.INPATIENT, 1, BedState.OCCUPIED),),
                ),
            ),
            Specialty.INTENSIVE_CARE,
        ),
    ),
)


@router.get("/hospitals", summary="List the hospitals", responses=answers([HOSPITAL]))
def list_hospitals(database: Database) -> list[Hospital]:
    """Hospitals and their floors, by name.

    `departments` is always empty here: it comes in `GET /floors/{floor_id}`.
    """
    with database.connect() as connection:
        return registry.list_hospitals(connection)


@router.get(
    "/floors/{floor_id}",
    summary="Read a floor",
    responses=answers(FLOOR) | not_found("The floor does not exist"),
)
def get_floor(floor_id: FloorId, database: Database) -> Floor:
    """A complete floor: departments, rooms and beds, in the order of the map."""
    with database.connect() as connection:
        floor = registry.find_floor(connection, floor_id)
    if floor is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    return floor


@router.post(
    "/hospitals/{hospital_id}/floors", status_code=201, summary="Add a floor", responses=ADDED
)
def add_floor(hospital_id: HospitalId, floor: NewFloor, database: Database) -> Created:
    """A new floor is empty. The name and the level are unique in the hospital."""
    return _add(database, tables.floors, floor, hospital_id=hospital_id)


@router.post(
    "/floors/{floor_id}/departments", status_code=201, summary="Add a department", responses=ADDED
)
def add_department(floor_id: FloorId, department: NewDepartment, database: Database) -> Created:
    """A new department is empty. The name and the position are unique on the floor."""
    return _add(database, tables.departments, department, floor_id=floor_id)


@router.post(
    "/departments/{department_id}/rooms", status_code=201, summary="Add a room", responses=ADDED
)
def add_room(department_id: DepartmentId, room: NewRoom, database: Database) -> Created:
    """A new room is empty. The name is unique in the department.

    The position is unique on each side of the corridor.
    """
    return _add(database, tables.rooms, room, department_id=department_id)


@router.post("/rooms/{room_id}/beds", status_code=201, summary="Add a bed", responses=ADDED)
def add_bed(room_id: RoomId, bed: NewBed, database: Database) -> Created:
    """A new bed starts available. Other states only come from the actions of the bed cycle.

    The name and the position are unique in the room.
    """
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
