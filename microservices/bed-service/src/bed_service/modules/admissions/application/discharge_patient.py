"""Each function runs inside one transaction: everything is saved, or nothing is.

They receive the admission, never the bed: an old screen cannot send the wrong patient away.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date, datetime
from typing import Protocol
from uuid import UUID

from bed_service.modules.admissions.domain.discharge import (
    Admission,
    DepartureReason,
    DischargeRefusal,
    DischargeRefusedError,
)
from bed_service.modules.audit.application.audit_log import AuditLog
from bed_service.modules.audit.domain.audit_event import Actor, AuditAction, AuditEvent
from bed_service.modules.beds.application.bed_store import BedStore
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.housekeeping.application.cleaning_store import CleaningStore


class AdmissionNotFoundError(Exception):
    """The admission does not exist."""


class OpenAdmissions(Protocol):
    def find_admission(self, admission_id: UUID) -> Admission | None: ...

    def save_admission(self, admission: Admission) -> None:
        """Closing the admission also ends its occupancy, at the same moment."""


@dataclass(frozen=True, slots=True)
class Request:
    """Who asks for the change, when and for which admission."""

    admission_id: UUID
    actor: Actor
    at: datetime


def expect_discharge(
    request: Request,
    day: date | None,
    beds: BedStore,
    admissions: OpenAdmissions,
    audit: AuditLog,
) -> None:
    before = _lock(request.admission_id, beds, admissions)
    after = before.expect_discharge(day)
    admissions.save_admission(after)
    days = {
        "from": _text(before.expected_discharge_date),
        "to": _text(after.expected_discharge_date),
    }
    _record(audit, request, after, AuditAction.DISCHARGE_PLANNED, days)


def order_discharge(
    request: Request, beds: BedStore, admissions: OpenAdmissions, audit: AuditLog
) -> None:
    """The patient is still in the bed, so the bed does not change."""
    admission = _lock(request.admission_id, beds, admissions).order_discharge(request.at)
    admissions.save_admission(admission)
    _record(audit, request, admission, AuditAction.DISCHARGE_ORDERED, {})


def cancel_discharge(
    request: Request,
    reason: str | None,
    beds: BedStore,
    admissions: OpenAdmissions,
    audit: AuditLog,
) -> None:
    admission = _lock(request.admission_id, beds, admissions).cancel_discharge(reason)
    admissions.save_admission(admission)
    _record(audit, request, admission, AuditAction.DISCHARGE_CANCELLED, {"reason": reason})


def confirm_departure(
    request: Request,
    reason: DepartureReason,
    beds: BedStore,
    admissions: OpenAdmissions,
    tasks: CleaningStore,
    audit: AuditLog,
) -> None:
    admission = _lock(request.admission_id, beds, admissions).close(reason, request.at)
    admissions.save_admission(admission)
    # Never straight to available, whatever the reason.
    beds.change_state(admission.bed_id, BedState.AWAITING_CLEANING)
    task_id = tasks.open_task(admission.bed_id, request.at)
    details = {"reason": reason, "cleaning_task_id": str(task_id)}
    _record(audit, request, admission, AuditAction.PATIENT_DEPARTED, details)


def _lock(admission_id: UUID, beds: BedStore, admissions: OpenAdmissions) -> Admission:
    found = admissions.find_admission(admission_id)
    if found is None:
        raise AdmissionNotFoundError
    beds.lock(found.bed_id)
    # Read again after the lock: somebody may have changed it while this one waited.
    admission = admissions.find_admission(admission_id)
    if admission is None:
        raise AdmissionNotFoundError
    if admission.bed_id != found.bed_id:
        raise DischargeRefusedError(DischargeRefusal.BED_CHANGED)
    return admission


def _record(
    audit: AuditLog,
    request: Request,
    admission: Admission,
    action: AuditAction,
    details: Mapping[str, object],
) -> None:
    audit.record(
        AuditEvent(
            actor=request.actor,
            action=action,
            occurred_at=request.at,
            bed_id=admission.bed_id,
            admission_id=admission.id,
            details=details,
        )
    )


def _text(day: date | None) -> str | None:
    return day.isoformat() if day else None
