from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum
from uuid import UUID


class Role(StrEnum):
    BED_MANAGER = "bed_manager"
    NURSING = "nursing"
    CLEANING = "cleaning"
    SYSTEM = "system"


class AuditAction(StrEnum):
    PATIENT_ADMITTED = "patient_admitted"
    BED_BLOCKED = "bed_blocked"
    BED_UNBLOCKED = "bed_unblocked"
    CLEANING_STARTED = "cleaning_started"
    CLEANING_FINISHED = "cleaning_finished"
    CLEANING_REJECTED = "cleaning_rejected"
    BED_RELEASED = "bed_released"
    DISCHARGE_PLANNED = "discharge_planned"
    DISCHARGE_ORDERED = "discharge_ordered"
    DISCHARGE_CANCELLED = "discharge_cancelled"
    PATIENT_DEPARTED = "patient_departed"
    BED_RESERVED = "bed_reserved"
    BED_UNRESERVED = "bed_unreserved"
    RESERVATION_EXPIRED = "reservation_expired"
    TRANSFER_REQUESTED = "transfer_requested"
    TRANSFER_APPROVED = "transfer_approved"
    TRANSFER_REJECTED = "transfer_rejected"
    TRANSFER_WITHDRAWN = "transfer_withdrawn"
    TRANSFER_CANCELLED = "transfer_cancelled"
    TRANSFER_STARTED = "transfer_started"
    TRANSFER_COMPLETED = "transfer_completed"


@dataclass(frozen=True, slots=True)
class Actor:
    name: str
    role: Role


@dataclass(frozen=True, slots=True)
class AuditEvent:
    """Who did what, when and in which bed. Never carries the name of the patient."""

    actor: Actor
    action: AuditAction
    occurred_at: datetime
    bed_id: UUID
    # Only what happens to a patient has one.
    admission_id: UUID | None = None
    # The other bed of a transfer: one event is in the history of both.
    related_bed_id: UUID | None = None
    details: Mapping[str, object] = field(default_factory=dict)
