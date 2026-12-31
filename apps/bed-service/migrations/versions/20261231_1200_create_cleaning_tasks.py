"""create cleaning tasks

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-31
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

MOMENT = sa.DateTime(timezone=True)
OLD_ACTIONS = "'patient_admitted', 'bed_blocked', 'bed_unblocked'"
NEW_ACTIONS = "'cleaning_started', 'cleaning_finished', 'cleaning_rejected', 'bed_released'"


def upgrade() -> None:
    op.create_table(
        "cleaning_tasks",
        sa.Column("id", sa.Uuid, nullable=False),
        sa.Column("bed_id", sa.Uuid, nullable=False),
        sa.Column("waiting_since", MOMENT, nullable=False),
        sa.Column("step_started_at", MOMENT, nullable=False),
        sa.Column("started_by", sa.Text),
        sa.Column("rejection_note", sa.Text),
        sa.Column("closed_at", MOMENT),
        sa.Column("outcome", sa.String(20)),
        sa.PrimaryKeyConstraint("id", name="pk_cleaning_tasks"),
        sa.ForeignKeyConstraint(["bed_id"], ["beds.id"], name="fk_cleaning_tasks_bed_id"),
        sa.CheckConstraint(
            "outcome IN ('released', 'cancelled')", name=op.f("ck_cleaning_tasks_outcome")
        ),
        sa.CheckConstraint(
            "(closed_at IS NULL) = (outcome IS NULL)",
            name=op.f("ck_cleaning_tasks_closed_with_outcome"),
        ),
    )
    op.create_index(
        "uq_cleaning_tasks_open_bed",
        "cleaning_tasks",
        ["bed_id"],
        unique=True,
        postgresql_where=sa.text("closed_at IS NULL"),
    )
    # Until now, unblocking left the bed waiting without a task, and nobody could clean it.
    # The wait counts from the end of the last block. No bed changes, so there is no audit event.
    op.execute(
        """
        INSERT INTO cleaning_tasks (id, bed_id, waiting_since, step_started_at)
        SELECT gen_random_uuid(), beds.id, last_block.ended_at, last_block.ended_at
        FROM beds
        CROSS JOIN LATERAL (
          SELECT coalesce(max(bed_blocks.ended_at), now()) AS ended_at
          FROM bed_blocks
          WHERE bed_blocks.bed_id = beds.id
        ) AS last_block
        WHERE beds.state = 'awaiting_cleaning'
        """
    )
    _accept("actor_role", "'bed_manager', 'nursing', 'cleaning'")
    _accept("action", f"{OLD_ACTIONS}, {NEW_ACTIONS}")


def downgrade() -> None:
    """Fails, and changes nothing, after any cleaning: audit events are never deleted."""
    _accept("action", OLD_ACTIONS)
    _accept("actor_role", "'bed_manager'")
    op.drop_table("cleaning_tasks")


def _accept(column: str, values: str) -> None:
    name = op.f(f"ck_audit_events_{column}")
    op.drop_constraint(name, "audit_events", type_="check")
    op.create_check_constraint(name, "audit_events", f"{column} IN ({values})")
