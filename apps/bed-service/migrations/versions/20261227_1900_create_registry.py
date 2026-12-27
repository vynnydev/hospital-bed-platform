"""create registry

Revision ID: 0001
Revises:
Create Date: 2026-12-27
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

POSITIVE_POSITION = "position > 0"


def upgrade() -> None:
    op.create_table(
        "hospitals",
        sa.Column("id", sa.Uuid, nullable=False),
        sa.Column("name", sa.Text, nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_hospitals"),
        sa.UniqueConstraint("name", name="uq_hospitals_name"),
    )
    op.create_table(
        "floors",
        sa.Column("id", sa.Uuid, nullable=False),
        sa.Column("hospital_id", sa.Uuid, nullable=False),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("level", sa.Integer, nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_floors"),
        sa.ForeignKeyConstraint(["hospital_id"], ["hospitals.id"], name="fk_floors_hospital_id"),
        sa.UniqueConstraint("hospital_id", "name", name="uq_floors_hospital_id_name"),
        sa.UniqueConstraint("hospital_id", "level", name="uq_floors_hospital_id_level"),
    )
    op.create_table(
        "departments",
        sa.Column("id", sa.Uuid, nullable=False),
        sa.Column("floor_id", sa.Uuid, nullable=False),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("position", sa.Integer, nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_departments"),
        sa.ForeignKeyConstraint(["floor_id"], ["floors.id"], name="fk_departments_floor_id"),
        sa.UniqueConstraint("floor_id", "name", name="uq_departments_floor_id_name"),
        sa.UniqueConstraint("floor_id", "position", name="uq_departments_floor_id_position"),
        sa.CheckConstraint(POSITIVE_POSITION, name=op.f("ck_departments_position_positive")),
    )
    op.create_table(
        "rooms",
        sa.Column("id", sa.Uuid, nullable=False),
        sa.Column("department_id", sa.Uuid, nullable=False),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("corridor_side", sa.String(20), nullable=False),
        sa.Column("position", sa.Integer, nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_rooms"),
        sa.ForeignKeyConstraint(
            ["department_id"], ["departments.id"], name="fk_rooms_department_id"
        ),
        sa.UniqueConstraint("department_id", "name", name="uq_rooms_department_id_name"),
        sa.UniqueConstraint(
            "department_id",
            "corridor_side",
            "position",
            name="uq_rooms_department_id_corridor_side_position",
        ),
        sa.CheckConstraint(POSITIVE_POSITION, name=op.f("ck_rooms_position_positive")),
        sa.CheckConstraint(
            "corridor_side IN ('left', 'right')", name=op.f("ck_rooms_corridor_side")
        ),
    )
    op.create_table(
        "beds",
        sa.Column("id", sa.Uuid, nullable=False),
        sa.Column("room_id", sa.Uuid, nullable=False),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("position", sa.Integer, nullable=False),
        sa.Column("state", sa.String(20), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_beds"),
        sa.ForeignKeyConstraint(["room_id"], ["rooms.id"], name="fk_beds_room_id"),
        sa.UniqueConstraint("room_id", "name", name="uq_beds_room_id_name"),
        sa.UniqueConstraint("room_id", "position", name="uq_beds_room_id_position"),
        sa.CheckConstraint(POSITIVE_POSITION, name=op.f("ck_beds_position_positive")),
        sa.CheckConstraint(
            "kind IN ('inpatient', 'observation', 'extra')", name=op.f("ck_beds_kind")
        ),
        sa.CheckConstraint(
            "state IN ('available', 'reserved', 'occupied', 'awaiting_cleaning', "
            "'cleaning', 'awaiting_release', 'blocked')",
            name=op.f("ck_beds_state"),
        ),
    )


def downgrade() -> None:
    for table in ("beds", "rooms", "departments", "floors", "hospitals"):
        op.drop_table(table)
