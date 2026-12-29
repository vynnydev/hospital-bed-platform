from sqlalchemy import Column, DateTime, ForeignKey, Table, Text
from sqlalchemy import Uuid as UuidType
from sqlalchemy.dialects.postgresql import JSONB

from bed_service.modules.audit.domain.audit_event import AuditAction, Role
from bed_service.shared.tables import enum_column, metadata

# A trigger, created by the migration, refuses to change or delete events.
audit_events = Table(
    "audit_events",
    metadata,
    Column("id", UuidType, primary_key=True),
    Column("occurred_at", DateTime(timezone=True), nullable=False),
    Column("actor_name", Text, nullable=False),
    Column("actor_role", enum_column(Role, "actor_role"), nullable=False),
    Column("action", enum_column(AuditAction, "action"), nullable=False),
    Column("bed_id", ForeignKey("beds.id"), nullable=False, index=True),
    Column("admission_id", ForeignKey("admissions.id"), nullable=False),
    Column("details", JSONB, nullable=False),
)
