"""move patients between beds

Revision ID: 0008
Revises: 0007
Create Date: 2027-01-02
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

EARLIER_ACTIONS = (
    "'patient_admitted', "
    "'discharge_planned', 'discharge_ordered', 'discharge_cancelled', 'patient_departed', "
    "'bed_blocked', 'bed_unblocked', "
    "'cleaning_started', 'cleaning_finished', 'cleaning_rejected', 'bed_released', "
    "'bed_reserved', 'bed_unreserved', 'reservation_expired', "
    "'transfer_requested', 'transfer_approved', 'transfer_rejected', "
    "'transfer_withdrawn', 'transfer_cancelled'"
)
EARLIER_OUTCOMES = "'rejected', 'cancelled'"
TRANSIT_CHECK = "ck_bed_reservations_transit_of_transfer"


def upgrade() -> None:
    op.add_column("bed_reservations", sa.Column("transit_started_at", sa.DateTime(timezone=True)))
    op.create_check_constraint(
        op.f(TRANSIT_CHECK),
        "bed_reservations",
        "transit_started_at IS NULL OR transfer_id IS NOT NULL",
    )
    # A transfer approved before this asks for the justification again when it starts.
    op.add_column(
        "bed_transfers",
        sa.Column("accepted_warnings", JSONB, nullable=False, server_default=sa.text("'[]'")),
    )
    _accept("bed_transfers", "outcome", f"{EARLIER_OUTCOMES}, 'completed'")
    _accept(
        "audit_events", "action", f"{EARLIER_ACTIONS}, 'transfer_started', 'transfer_completed'"
    )


def downgrade() -> None:
    """Fails, and changes nothing, after any transfer started: audit events are never deleted."""
    _accept("audit_events", "action", EARLIER_ACTIONS)
    _accept("bed_transfers", "outcome", EARLIER_OUTCOMES)
    op.drop_column("bed_transfers", "accepted_warnings")
    op.drop_constraint(op.f(TRANSIT_CHECK), "bed_reservations", type_="check")
    op.drop_column("bed_reservations", "transit_started_at")


def _accept(table: str, column: str, values: str) -> None:
    name = op.f(f"ck_{table}_{column}")
    op.drop_constraint(name, table, type_="check")
    op.create_check_constraint(name, table, f"{column} IN ({values})")
