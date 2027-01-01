"""create bed reservations

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-31
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

MOMENT = sa.DateTime(timezone=True)
ROLES = "'bed_manager', 'nursing', 'cleaning'"
EMPTY_BED_ACTIONS = (
    "'bed_blocked', 'bed_unblocked', "
    "'cleaning_started', 'cleaning_finished', 'cleaning_rejected', 'bed_released'"
)
PATIENT_ACTIONS = (
    "'patient_admitted', "
    "'discharge_planned', 'discharge_ordered', 'discharge_cancelled', 'patient_departed'"
)
RESERVATION_ACTIONS = "'bed_reserved', 'bed_unreserved', 'reservation_expired'"


def upgrade() -> None:
    op.create_table(
        "bed_reservations",
        sa.Column("id", sa.Uuid, nullable=False),
        sa.Column("bed_id", sa.Uuid, nullable=False),
        sa.Column("bed_request_id", sa.Uuid, nullable=False),
        sa.Column("reason", sa.Text, nullable=False),
        sa.Column("reserved_at", MOMENT, nullable=False),
        sa.Column("expires_at", MOMENT, nullable=False),
        sa.Column("ended_at", MOMENT),
        sa.Column("outcome", sa.String(20)),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_bed_reservations")),
        sa.ForeignKeyConstraint(["bed_id"], ["beds.id"], name=op.f("fk_bed_reservations_bed_id")),
        sa.ForeignKeyConstraint(
            ["bed_request_id"],
            ["bed_requests.id"],
            name=op.f("fk_bed_reservations_bed_request_id"),
        ),
        sa.CheckConstraint(
            "outcome IN ('fulfilled', 'cancelled', 'expired')",
            name=op.f("ck_bed_reservations_outcome"),
        ),
        sa.CheckConstraint(
            "expires_at > reserved_at", name=op.f("ck_bed_reservations_deadline_after_start")
        ),
        sa.CheckConstraint(
            "(ended_at IS NULL) = (outcome IS NULL)",
            name=op.f("ck_bed_reservations_ended_with_outcome"),
        ),
    )
    for name, column in (
        ("uq_bed_reservations_open_bed", "bed_id"),
        ("uq_bed_reservations_open_request", "bed_request_id"),
    ):
        op.create_index(
            name,
            "bed_reservations",
            [column],
            unique=True,
            postgresql_where=sa.text("ended_at IS NULL"),
        )
    # Until now, nothing saved this state, so every row already follows this.
    op.create_check_constraint(op.f("ck_beds_state_not_reserved"), "beds", "state <> 'reserved'")
    _accept_events(
        roles=f"{ROLES}, 'system'",
        without_admission=f"{EMPTY_BED_ACTIONS}, {RESERVATION_ACTIONS}",
    )


def downgrade() -> None:
    """Fails, and changes nothing, after any reservation: audit events are never deleted."""
    _accept_events(roles=ROLES, without_admission=EMPTY_BED_ACTIONS)
    op.drop_constraint(op.f("ck_beds_state_not_reserved"), "beds", type_="check")
    op.drop_table("bed_reservations")


def _accept_events(roles: str, without_admission: str) -> None:
    for name, condition in (
        ("actor_role", f"actor_role IN ({roles})"),
        ("action", f"action IN ({PATIENT_ACTIONS}, {without_admission})"),
        ("admission_known", f"admission_id IS NOT NULL OR action IN ({without_admission})"),
    ):
        full_name = op.f(f"ck_audit_events_{name}")
        op.drop_constraint(full_name, "audit_events", type_="check")
        op.create_check_constraint(full_name, "audit_events", condition)
