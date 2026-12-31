"""create bed blocks

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

MOMENT = sa.DateTime(timezone=True)
ACTION_CHECK = "ck_audit_events_action"


def upgrade() -> None:
    op.create_table(
        "bed_blocks",
        sa.Column("id", sa.Uuid, nullable=False),
        sa.Column("bed_id", sa.Uuid, nullable=False),
        sa.Column("reason", sa.String(20), nullable=False),
        sa.Column("note", sa.Text),
        sa.Column("started_at", MOMENT, nullable=False),
        sa.Column("ended_at", MOMENT),
        sa.PrimaryKeyConstraint("id", name="pk_bed_blocks"),
        sa.ForeignKeyConstraint(["bed_id"], ["beds.id"], name="fk_bed_blocks_bed_id"),
        sa.CheckConstraint(
            "reason IN ('maintenance', 'isolation', 'staff_shortage', 'other')",
            name=op.f("ck_bed_blocks_reason"),
        ),
    )
    op.create_index(
        "uq_bed_blocks_open_bed",
        "bed_blocks",
        ["bed_id"],
        unique=True,
        postgresql_where=sa.text("ended_at IS NULL"),
    )
    # A block has no admission. Admitting still needs one.
    op.alter_column("audit_events", "admission_id", nullable=True)
    op.create_check_constraint(
        op.f("ck_audit_events_admission_known"),
        "audit_events",
        "action <> 'patient_admitted' OR admission_id IS NOT NULL",
    )
    _accept_actions("'patient_admitted', 'bed_blocked', 'bed_unblocked'")


def downgrade() -> None:
    """Fails, and changes nothing, if a bed was ever blocked: audit events are never deleted."""
    _accept_actions("'patient_admitted'")
    op.drop_constraint(op.f("ck_audit_events_admission_known"), "audit_events", type_="check")
    op.alter_column("audit_events", "admission_id", nullable=False)
    op.drop_table("bed_blocks")


def _accept_actions(actions: str) -> None:
    op.drop_constraint(op.f(ACTION_CHECK), "audit_events", type_="check")
    op.create_check_constraint(op.f(ACTION_CHECK), "audit_events", f"action IN ({actions})")
