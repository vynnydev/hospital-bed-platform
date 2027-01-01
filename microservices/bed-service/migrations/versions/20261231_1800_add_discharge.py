"""add discharge and departure

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-31
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

MOMENT = sa.DateTime(timezone=True)
EMPTY_BED_ACTIONS = (
    "'bed_blocked', 'bed_unblocked', "
    "'cleaning_started', 'cleaning_finished', 'cleaning_rejected', 'bed_released'"
)
DISCHARGE_ACTIONS = (
    "'discharge_planned', 'discharge_ordered', 'discharge_cancelled', 'patient_departed'"
)


def upgrade() -> None:
    op.add_column("admissions", sa.Column("expected_discharge_date", sa.Date))
    op.add_column("admissions", sa.Column("discharge_ordered_at", MOMENT))
    op.add_column("admissions", sa.Column("departure_reason", sa.String(20)))
    op.create_check_constraint(
        op.f("ck_admissions_departure_reason"),
        "admissions",
        "departure_reason IN ('discharge', 'withdrawal', 'evasion', 'external_transfer', 'death')",
    )
    # Until now, nothing closed an admission, so every row already follows this.
    op.create_check_constraint(
        op.f("ck_admissions_closed_with_reason"),
        "admissions",
        "(closed_at IS NULL) = (departure_reason IS NULL)",
    )
    _replace_audit_check(
        "action", f"action IN ('patient_admitted', {EMPTY_BED_ACTIONS}, {DISCHARGE_ACTIONS})"
    )
    _replace_audit_check(
        "admission_known", f"admission_id IS NOT NULL OR action IN ({EMPTY_BED_ACTIONS})"
    )


def downgrade() -> None:
    """Fails, and changes nothing, after any discharge: audit events are never deleted."""
    _replace_audit_check(
        "admission_known", "action <> 'patient_admitted' OR admission_id IS NOT NULL"
    )
    _replace_audit_check("action", f"action IN ('patient_admitted', {EMPTY_BED_ACTIONS})")
    op.drop_constraint(op.f("ck_admissions_closed_with_reason"), "admissions", type_="check")
    op.drop_constraint(op.f("ck_admissions_departure_reason"), "admissions", type_="check")
    for column in ("departure_reason", "discharge_ordered_at", "expected_discharge_date"):
        op.drop_column("admissions", column)


def _replace_audit_check(name: str, condition: str) -> None:
    full_name = op.f(f"ck_audit_events_{name}")
    op.drop_constraint(full_name, "audit_events", type_="check")
    op.create_check_constraint(full_name, "audit_events", condition)
