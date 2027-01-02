"""Reads and writes the registry of places."""

from collections import defaultdict
from collections.abc import Iterable
from typing import Any
from uuid import UUID

from psycopg.errors import ForeignKeyViolation, UniqueViolation
from sqlalchemy import Connection, Row, Table, insert, select, update
from sqlalchemy.exc import IntegrityError

from bed_service.modules.beds.domain.layout import (
    AlreadyRegisteredError,
    Bed,
    Department,
    Floor,
    Hospital,
    ParentNotFoundError,
    Room,
)
from bed_service.modules.beds.domain.reservation import current_state
from bed_service.modules.beds.infrastructure.tables import (
    DATABASE_TIME,
    bed_reservations,
    beds,
    beds_with_reservation,
    departments,
    floors,
    hospitals,
    rooms,
)


def list_hospitals(connection: Connection) -> list[Hospital]:
    """Every hospital with its floors, without what is inside each floor."""
    floors_of = _group(connection.execute(select(floors).order_by(floors.c.level)), "hospital_id")
    return [
        Hospital(
            row.id,
            row.name,
            floors=tuple(Floor(f.id, f.name, f.level) for f in floors_of[row.id]),
        )
        for row in connection.execute(select(hospitals).order_by(hospitals.c.name))
    ]


def find_floor(connection: Connection, floor_id: UUID) -> Floor | None:
    """One floor with everything in it. Always four queries, whatever its size."""
    floor = connection.execute(select(floors).where(floors.c.id == floor_id)).one_or_none()
    if floor is None:
        return None

    in_floor = departments.c.floor_id == floor_id
    beds_of = _group(
        connection.execute(
            select(
                beds,
                bed_reservations.c.expires_at,
                bed_reservations.c.transit_started_at,
                DATABASE_TIME.label("checked_at"),
            )
            .select_from(
                beds_with_reservation.join(rooms, rooms.c.id == beds.c.room_id).join(
                    departments, departments.c.id == rooms.c.department_id
                )
            )
            .where(in_floor)
            .order_by(beds.c.position)
        ),
        "room_id",
    )
    rooms_of = _group(
        connection.execute(
            select(rooms)
            .select_from(rooms.join(departments))
            .where(in_floor)
            .order_by(rooms.c.corridor_side, rooms.c.position)
        ),
        "department_id",
    )
    return Floor(
        floor.id,
        floor.name,
        floor.level,
        departments=tuple(
            Department(
                row.id,
                row.name,
                row.position,
                rooms=tuple(
                    Room(
                        room.id,
                        room.name,
                        room.corridor_side,
                        room.position,
                        beds=tuple(
                            Bed(
                                bed.id,
                                bed.name,
                                bed.kind,
                                bed.position,
                                current_state(
                                    bed.state,
                                    bed.expires_at,
                                    bed.transit_started_at,
                                    bed.checked_at,
                                ),
                            )
                            for bed in beds_of[room.id]
                        ),
                    )
                    for room in rooms_of[row.id]
                ),
                specialty=row.specialty,
            )
            for row in connection.execute(
                select(departments).where(in_floor).order_by(departments.c.position)
            )
        ),
    )


def add_place(connection: Connection, table: Table, **values: Any) -> None:
    """Adds one row. The database decides whether it fits, even with simultaneous requests."""
    try:
        connection.execute(insert(table).values(**values))
    except IntegrityError as error:
        if isinstance(error.orig, UniqueViolation):
            raise AlreadyRegisteredError from error
        if isinstance(error.orig, ForeignKeyViolation):
            raise ParentNotFoundError from error
        raise


def add_hospital(connection: Connection, hospital: Hospital) -> None:
    """Adds a hospital with everything in it."""
    add_place(connection, hospitals, id=hospital.id, name=hospital.name)
    for floor in hospital.floors:
        add_place(
            connection,
            floors,
            id=floor.id,
            hospital_id=hospital.id,
            name=floor.name,
            level=floor.level,
        )
        for department in floor.departments:
            add_place(
                connection,
                departments,
                id=department.id,
                floor_id=floor.id,
                name=department.name,
                position=department.position,
                specialty=department.specialty,
            )
            for room in department.rooms:
                add_place(
                    connection,
                    rooms,
                    id=room.id,
                    department_id=department.id,
                    name=room.name,
                    corridor_side=room.corridor_side,
                    position=room.position,
                )
                for bed in room.beds:
                    add_place(
                        connection,
                        beds,
                        id=bed.id,
                        room_id=room.id,
                        name=bed.name,
                        kind=bed.kind,
                        position=bed.position,
                        state=bed.state,
                    )


def fill_missing_specialties(connection: Connection, hospital: Hospital) -> None:
    for floor in hospital.floors:
        for department in floor.departments:
            connection.execute(
                update(departments)
                .where(departments.c.id == department.id, departments.c.specialty.is_(None))
                .values(specialty=department.specialty)
            )


def _group(rows: Iterable[Row[Any]], key: str) -> defaultdict[UUID, list[Row[Any]]]:
    groups = defaultdict(list)
    for row in rows:
        groups[getattr(row, key)].append(row)
    return groups
