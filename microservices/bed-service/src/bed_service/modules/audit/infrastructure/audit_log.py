from uuid import uuid7

from sqlalchemy import Connection, insert

from bed_service.modules.audit.domain.audit_event import AuditEvent
from bed_service.modules.audit.infrastructure.tables import audit_events


class SqlAuditLog:
    def __init__(self, connection: Connection) -> None:
        self._connection = connection

    def record(self, event: AuditEvent) -> None:
        self._connection.execute(
            insert(audit_events).values(
                id=uuid7(),
                occurred_at=event.occurred_at,
                actor_name=event.actor.name,
                actor_role=event.actor.role,
                action=event.action,
                bed_id=event.bed_id,
                admission_id=event.admission_id,
                related_bed_id=event.related_bed_id,
                details=dict(event.details),
            )
        )
