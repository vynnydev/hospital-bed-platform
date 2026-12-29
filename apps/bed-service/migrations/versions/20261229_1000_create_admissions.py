"""create admissions and audit

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SPECIALTIES = "('intensive_care', 'internal_medicine', 'surgery', 'pediatrics')"
MOMENT = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.add_column("departments", sa.Column("specialty", sa.String(20)))
    op.create_check_constraint(
        op.f("ck_departments_specialty"), "departments", f"specialty IN {SPECIALTIES}"
    )
    op.create_table(
        "patients",
        sa.Column("id", sa.Uuid, nullable=False),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("birth_date", sa.Date, nullable=False),
        sa.Column("gender", sa.String(20), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_patients"),
        sa.CheckConstraint(
            "gender IN ('female', 'male', 'other', 'not_informed')", name=op.f("ck_patients_gender")
        ),
    )
    op.create_table(
        "bed_requests",
        sa.Column("id", sa.Uuid, nullable=False),
        sa.Column("patient_id", sa.Uuid, nullable=False),
        sa.Column("hospital_id", sa.Uuid, nullable=False),
        sa.Column("needed_specialty", sa.String(20)),
        sa.Column("requested_at", MOMENT, nullable=False),
        sa.Column("closed_at", MOMENT),
        sa.PrimaryKeyConstraint("id", name="pk_bed_requests"),
        sa.ForeignKeyConstraint(["patient_id"], ["patients.id"], name="fk_bed_requests_patient_id"),
        sa.ForeignKeyConstraint(
            ["hospital_id"], ["hospitals.id"], name="fk_bed_requests_hospital_id"
        ),
        sa.CheckConstraint(
            f"needed_specialty IN {SPECIALTIES}", name=op.f("ck_bed_requests_needed_specialty")
        ),
    )
    op.create_index("ix_bed_requests_hospital_id", "bed_requests", ["hospital_id"])
    op.create_table(
        "admissions",
        sa.Column("id", sa.Uuid, nullable=False),
        sa.Column("patient_id", sa.Uuid, nullable=False),
        sa.Column("bed_request_id", sa.Uuid, nullable=False),
        sa.Column("admitted_at", MOMENT, nullable=False),
        sa.Column("closed_at", MOMENT),
        sa.PrimaryKeyConstraint("id", name="pk_admissions"),
        sa.ForeignKeyConstraint(["patient_id"], ["patients.id"], name="fk_admissions_patient_id"),
        sa.ForeignKeyConstraint(
            ["bed_request_id"], ["bed_requests.id"], name="fk_admissions_bed_request_id"
        ),
        sa.UniqueConstraint("bed_request_id", name="uq_admissions_bed_request_id"),
    )
    op.create_table(
        "bed_occupancies",
        sa.Column("id", sa.Uuid, nullable=False),
        sa.Column("admission_id", sa.Uuid, nullable=False),
        sa.Column("bed_id", sa.Uuid, nullable=False),
        sa.Column("started_at", MOMENT, nullable=False),
        sa.Column("ended_at", MOMENT),
        sa.PrimaryKeyConstraint("id", name="pk_bed_occupancies"),
        sa.ForeignKeyConstraint(
            ["admission_id"], ["admissions.id"], name="fk_bed_occupancies_admission_id"
        ),
        sa.ForeignKeyConstraint(["bed_id"], ["beds.id"], name="fk_bed_occupancies_bed_id"),
    )
    # At most one open row. Two patients never share a bed, even if the code has a bug.
    for name, table, column, end in (
        ("uq_bed_requests_open_patient", "bed_requests", "patient_id", "closed_at"),
        ("uq_admissions_open_patient", "admissions", "patient_id", "closed_at"),
        ("uq_bed_occupancies_open_bed", "bed_occupancies", "bed_id", "ended_at"),
        ("uq_bed_occupancies_open_admission", "bed_occupancies", "admission_id", "ended_at"),
    ):
        op.create_index(
            name, table, [column], unique=True, postgresql_where=sa.text(f"{end} IS NULL")
        )
    op.create_table(
        "audit_events",
        sa.Column("id", sa.Uuid, nullable=False),
        sa.Column("occurred_at", MOMENT, nullable=False),
        sa.Column("actor_name", sa.Text, nullable=False),
        sa.Column("actor_role", sa.String(20), nullable=False),
        sa.Column("action", sa.String(20), nullable=False),
        sa.Column("bed_id", sa.Uuid, nullable=False),
        sa.Column("admission_id", sa.Uuid, nullable=False),
        sa.Column("details", postgresql.JSONB, nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_audit_events"),
        sa.ForeignKeyConstraint(["bed_id"], ["beds.id"], name="fk_audit_events_bed_id"),
        sa.ForeignKeyConstraint(
            ["admission_id"], ["admissions.id"], name="fk_audit_events_admission_id"
        ),
        sa.CheckConstraint(
            "actor_role IN ('bed_manager')", name=op.f("ck_audit_events_actor_role")
        ),
        sa.CheckConstraint("action IN ('patient_admitted')", name=op.f("ck_audit_events_action")),
    )
    op.create_index("ix_audit_events_bed_id", "audit_events", ["bed_id"])
    op.execute(
        """
        CREATE FUNCTION refuse_audit_change() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          RAISE EXCEPTION 'audit events cannot be changed or deleted';
        END $$
        """
    )
    op.execute(
        """
        CREATE TRIGGER audit_events_are_final
        BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_events
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_audit_change()
        """
    )


def downgrade() -> None:
    for table in ("audit_events", "bed_occupancies", "admissions", "bed_requests", "patients"):
        op.drop_table(table)
    op.execute("DROP FUNCTION refuse_audit_change()")
    op.drop_constraint(op.f("ck_departments_specialty"), "departments", type_="check")
    op.drop_column("departments", "specialty")
