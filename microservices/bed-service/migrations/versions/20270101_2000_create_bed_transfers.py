"""create bed transfers

Revision ID: 0007
Revises: 0006
Create Date: 2027-01-01
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

MOMENT = sa.DateTime(timezone=True)
EARLIER_ACTIONS = (
    "'patient_admitted', "
    "'discharge_planned', 'discharge_ordered', 'discharge_cancelled', 'patient_departed', "
    "'bed_blocked', 'bed_unblocked', "
    "'cleaning_started', 'cleaning_finished', 'cleaning_rejected', 'bed_released', "
    "'bed_reserved', 'bed_unreserved', 'reservation_expired'"
)
# All of them need the admission, so the check admission_known does not change.
TRANSFER_ACTIONS = (
    "'transfer_requested', 'transfer_approved', 'transfer_rejected', "
    "'transfer_withdrawn', 'transfer_cancelled'"
)


def upgrade() -> None:
    op.create_table(
        "bed_transfers",
        sa.Column("id", sa.Uuid, nullable=False),
        sa.Column("admission_id", sa.Uuid, nullable=False),
        sa.Column("from_bed_id", sa.Uuid, nullable=False),
        sa.Column("needed_specialty", sa.String(20)),
        sa.Column("reason", sa.Text, nullable=False),
        sa.Column("requested_by", sa.Text, nullable=False),
        sa.Column("requested_at", MOMENT, nullable=False),
        sa.Column("ended_at", MOMENT),
        sa.Column("outcome", sa.String(20)),
        sa.Column("end_reason", sa.Text),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_bed_transfers")),
        sa.ForeignKeyConstraint(
            ["admission_id"], ["admissions.id"], name=op.f("fk_bed_transfers_admission_id")
        ),
        sa.ForeignKeyConstraint(
            ["from_bed_id"], ["beds.id"], name=op.f("fk_bed_transfers_from_bed_id")
        ),
        sa.CheckConstraint(
            "needed_specialty IN ('intensive_care', 'internal_medicine', 'surgery', 'pediatrics')",
            name=op.f("ck_bed_transfers_needed_specialty"),
        ),
        sa.CheckConstraint(
            "outcome IN ('rejected', 'cancelled')", name=op.f("ck_bed_transfers_outcome")
        ),
        sa.CheckConstraint(
            "(ended_at IS NULL) = (outcome IS NULL)",
            name=op.f("ck_bed_transfers_ended_with_outcome"),
        ),
    )
    op.create_index(
        "uq_bed_transfers_open_admission",
        "bed_transfers",
        ["admission_id"],
        unique=True,
        postgresql_where=sa.text("ended_at IS NULL"),
    )
    op.create_index(op.f("ix_bed_transfers_ended_at"), "bed_transfers", ["ended_at"])
    _add_reference("bed_reservations", "transfer_id", "bed_transfers")
    # The events already saved have no other bed, so they do not change.
    _add_reference("audit_events", "related_bed_id", "beds")
    _accept_actions(f"{EARLIER_ACTIONS}, {TRANSFER_ACTIONS}")


def downgrade() -> None:
    """Fails, and changes nothing, after any transfer: audit events are never deleted."""
    _accept_actions(EARLIER_ACTIONS)
    op.drop_column("audit_events", "related_bed_id")
    op.drop_column("bed_reservations", "transfer_id")
    op.drop_table("bed_transfers")


def _add_reference(table: str, column: str, referred: str) -> None:
    op.add_column(table, sa.Column(column, sa.Uuid))
    op.create_foreign_key(op.f(f"fk_{table}_{column}"), table, referred, [column], ["id"])
    op.create_index(op.f(f"ix_{table}_{column}"), table, [column])


def _accept_actions(actions: str) -> None:
    name = op.f("ck_audit_events_action")
    op.drop_constraint(name, "audit_events", type_="check")
    op.create_check_constraint(name, "audit_events", f"action IN ({actions})")
