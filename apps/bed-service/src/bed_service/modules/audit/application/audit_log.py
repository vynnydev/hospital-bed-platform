from typing import Protocol

from bed_service.modules.audit.domain.audit_event import Actor, AuditEvent, Role

# Fictional and always the same. It is not security: the login comes in phase 2.
DEMO_BED_MANAGER = Actor("demo-bed-manager", Role.BED_MANAGER)


class AuditLog(Protocol):
    def record(self, event: AuditEvent) -> None:
        """Saves in the transaction of the change: without the event, there is no change."""
