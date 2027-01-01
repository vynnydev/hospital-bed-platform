from collections.abc import Collection
from uuid import UUID

from sqlalchemy import Connection, select, update

from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.domain.placed_bed import BedPlace, PlacedBed
from bed_service.modules.beds.infrastructure.tables import beds, departments, floors, rooms


class SqlBedStore:
    def __init__(self, connection: Connection) -> None:
        self._connection = connection

    def find(self, bed_id: UUID) -> PlacedBed | None:
        row = self._connection.execute(
            select(beds.c.state, beds.c.room_id, departments.c.specialty, floors.c.hospital_id)
            .select_from(beds.join(rooms).join(departments).join(floors))
            .where(beds.c.id == bed_id)
        ).one_or_none()
        if row is None:
            return None
        in_room = select(beds.c.id).where(beds.c.room_id == row.room_id)
        return PlacedBed(
            id=bed_id,
            state=row.state,
            hospital_id=row.hospital_id,
            department_specialty=row.specialty,
            room_bed_ids=tuple(self._connection.scalars(in_room)),
        )

    def lock(self, bed_id: UUID) -> PlacedBed | None:
        # The room comes first: the gender warning depends on who is in the other beds.
        # Always in this order, so two transactions never wait for each other.
        room_id = select(beds.c.room_id).where(beds.c.id == bed_id).scalar_subquery()
        for row in (
            select(rooms.c.id).where(rooms.c.id == room_id),
            select(beds.c.id).where(beds.c.id == bed_id),
        ):
            # key_share: new rows may still point to the locked one.
            self._connection.execute(row.with_for_update(key_share=True))
        # Read after the lock, so it sees what the previous transaction saved.
        return self.find(bed_id)

    def places_in(self, hospital_id: UUID, states: Collection[BedState]) -> list[BedPlace]:
        rows = self._connection.execute(
            select(
                beds.c.id.label("bed_id"),
                beds.c.state,
                beds.c.name.label("bed_name"),
                rooms.c.name.label("room_name"),
                departments.c.name.label("department_name"),
                floors.c.id.label("floor_id"),
                floors.c.name.label("floor_name"),
            )
            .select_from(beds.join(rooms).join(departments).join(floors))
            .where(floors.c.hospital_id == hospital_id, beds.c.state.in_(states))
        )
        return [BedPlace(**row._mapping) for row in rows]

    def change_state(self, bed_id: UUID, state: BedState) -> None:
        self._connection.execute(update(beds).where(beds.c.id == bed_id).values(state=state))
