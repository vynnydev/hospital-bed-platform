from typing import Protocol

from bed_service.modules.audit.domain.audit_event import Actor, AuditEvent, Role

# Fictional and always the same. It is not security: the login comes in phase 2.
DEMO_BED_MANAGER = Actor("demo-bed-manager", Role.BED_MANAGER)
DEMO_NURSE = Actor("demo-nurse", Role.NURSING)
DEMO_CLEANER = Actor("demo-cleaner", Role.CLEANING)
# What happens with the time, without a person.
SYSTEM = Actor("system", Role.SYSTEM)


class AuditLog(Protocol):
    def record(self, event: AuditEvent) -> None:
        """Saves in the transaction of the change: without the event, there is no change."""
