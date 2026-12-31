from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    Table,
    Text,
    UniqueConstraint,
)
from sqlalchemy import Uuid as UuidType

from bed_service.modules.beds.domain.bed_block import BlockReason
from bed_service.modules.beds.domain.layout import BedKind, BedState, CorridorSide, Specialty
from bed_service.shared.tables import enum_column, metadata, one_open

POSITIVE_POSITION = "position > 0"

hospitals = Table(
    "hospitals",
    metadata,
    Column("id", UuidType, primary_key=True),
    Column("name", Text, nullable=False),
    UniqueConstraint("name"),
)

floors = Table(
    "floors",
    metadata,
    Column("id", UuidType, primary_key=True),
    Column("hospital_id", ForeignKey("hospitals.id"), nullable=False),
    Column("name", Text, nullable=False),
    Column("level", Integer, nullable=False),
    UniqueConstraint("hospital_id", "name"),
    UniqueConstraint("hospital_id", "level"),
)

departments = Table(
    "departments",
    metadata,
    Column("id", UuidType, primary_key=True),
    Column("floor_id", ForeignKey("floors.id"), nullable=False),
    Column("name", Text, nullable=False),
    Column("position", Integer, nullable=False),
    Column("specialty", enum_column(Specialty, "specialty")),
    UniqueConstraint("floor_id", "name"),
    UniqueConstraint("floor_id", "position"),
    CheckConstraint(POSITIVE_POSITION, name="position_positive"),
)

rooms = Table(
    "rooms",
    metadata,
    Column("id", UuidType, primary_key=True),
    Column("department_id", ForeignKey("departments.id"), nullable=False),
    Column("name", Text, nullable=False),
    Column("corridor_side", enum_column(CorridorSide, "corridor_side"), nullable=False),
    Column("position", Integer, nullable=False),
    UniqueConstraint("department_id", "name"),
    UniqueConstraint("department_id", "corridor_side", "position"),
    CheckConstraint(POSITIVE_POSITION, name="position_positive"),
)

beds = Table(
    "beds",
    metadata,
    Column("id", UuidType, primary_key=True),
    Column("room_id", ForeignKey("rooms.id"), nullable=False),
    Column("name", Text, nullable=False),
    Column("kind", enum_column(BedKind, "kind"), nullable=False),
    Column("position", Integer, nullable=False),
    Column("state", enum_column(BedState, "state"), nullable=False),
    UniqueConstraint("room_id", "name"),
    UniqueConstraint("room_id", "position"),
    CheckConstraint(POSITIVE_POSITION, name="position_positive"),
)

bed_blocks = Table(
    "bed_blocks",
    metadata,
    Column("id", UuidType, primary_key=True),
    Column("bed_id", ForeignKey("beds.id"), nullable=False),
    Column("reason", enum_column(BlockReason, "reason"), nullable=False),
    Column("note", Text),
    Column("started_at", DateTime(timezone=True), nullable=False),
    Column("ended_at", DateTime(timezone=True)),
)

ONE_OPEN_BLOCK_PER_BED = one_open(
    "uq_bed_blocks_open_bed", bed_blocks.c.bed_id, bed_blocks.c.ended_at
)
