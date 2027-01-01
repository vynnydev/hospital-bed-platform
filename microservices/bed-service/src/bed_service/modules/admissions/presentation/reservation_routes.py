from datetime import datetime
from enum import StrEnum
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import Engine

from bed_service.modules.admissions.application.admit_patient import NotFoundError
from bed_service.modules.admissions.application.reserve_bed import (
    ReserveBed,
    cancel_reservation,
    reserve_bed,
)
from bed_service.modules.admissions.domain.admission import (
    DifferentHospitalError,
    Patient,
    PatientAlreadyAdmittedError,
)
from bed_service.modules.admissions.infrastructure.admission_store import SqlAdmissionStore
from bed_service.modules.audit.application.audit_log import DEMO_BED_MANAGER
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.beds.domain.placed_bed import BedNotAvailableError
from bed_service.modules.beds.domain.reservation import ReservationRefusedError
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.beds.infrastructure.reservation_store import SqlReservationStore
from bed_service.shared.database import get_engine
from bed_service.shared.input import FreeText

router = APIRouter(tags=["reservations"])

Database = Annotated[Engine, Depends(get_engine)]


class NewReservation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    bed_request_id: UUID
    reason: FreeText = ""
    # Two hours when it is not informed. At most 24 hours.
    minutes: int | None = None


class Cancellation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: FreeText = ""


class Reserved(BaseModel):
    id: UUID
    expires_at: datetime


class Cancelled(BaseModel):
    id: UUID


class ActiveReservation(BaseModel):
    id: UUID
    bed_request_id: UUID
    patient: Patient
    reason: str
    reserved_at: datetime
    expires_at: datetime


class Reason(StrEnum):
    BED_NOT_AVAILABLE = "bed_not_available"
    PATIENT_ALREADY_ADMITTED = "patient_already_admitted"
    PATIENT_ALREADY_RESERVED = "patient_already_reserved"
    DIFFERENT_HOSPITAL = "different_hospital"
    RESERVATION_ENDED = "reservation_ended"
    REASON_REQUIRED = "reason_required"
    INVALID_DURATION = "invalid_duration"


class Refusal(BaseModel):
    detail: Reason


NOT_FOUND: dict[int | str, dict[str, Any]] = {
    status.HTTP_404_NOT_FOUND: {"description": "Something in the request does not exist"}
}
REFUSED: dict[int | str, dict[str, Any]] = {
    **NOT_FOUND,
    status.HTTP_409_CONFLICT: {"model": Refusal},
}


@router.get("/beds/{bed_id}/reservation", responses=NOT_FOUND)
def get_reservation(bed_id: UUID, database: Database) -> ActiveReservation:
    """Who the bed is held for. Not found once the deadline passes."""
    with database.connect() as connection:
        bed = SqlBedStore(connection).find(bed_id)
        if bed is None or bed.reserved_for is None:
            raise _not_found()
        held = SqlReservationStore(connection).list_active([bed.reserved_for])
        request = SqlAdmissionStore(connection).find_request(bed.reserved_for)
    for reservation in held:
        if request and reservation.bed_id == bed_id:
            return ActiveReservation(
                id=reservation.id,
                bed_request_id=request.id,
                patient=request.patient,
                reason=reservation.reason,
                reserved_at=reservation.reserved_at,
                expires_at=reservation.expires_at,
            )
    # It ended between the two reads.
    raise _not_found()


@router.post("/beds/{bed_id}/reservation", status_code=201, responses=REFUSED)
def create_reservation(bed_id: UUID, new: NewReservation, database: Database) -> Reserved:
    command = ReserveBed(
        bed_id, new.bed_request_id, DEMO_BED_MANAGER, new.reason or None, new.minutes
    )
    try:
        # Commits here, before the answer: 201 means the bed is reserved.
        with database.begin() as connection:
            reservation = reserve_bed(
                command,
                SqlBedStore(connection),
                SqlAdmissionStore(connection),
                SqlReservationStore(connection),
                SqlAuditLog(connection),
            )
    except NotFoundError as error:
        raise _not_found() from error
    except BedNotAvailableError as error:
        raise _refused(Reason.BED_NOT_AVAILABLE) from error
    except PatientAlreadyAdmittedError as error:
        raise _refused(Reason.PATIENT_ALREADY_ADMITTED) from error
    except DifferentHospitalError as error:
        raise _refused(Reason.DIFFERENT_HOSPITAL) from error
    except ReservationRefusedError as error:
        raise _refused(Reason(error.refusal)) from error
    return Reserved(id=reservation.id, expires_at=reservation.expires_at)


@router.post("/reservations/{reservation_id}/cancel", responses=REFUSED)
def end_reservation(
    reservation_id: UUID, cancellation: Cancellation, database: Database
) -> Cancelled:
    """The bed is available again. It does not need cleaning: nobody used it."""
    try:
        with database.begin() as connection:
            cancel_reservation(
                reservation_id,
                cancellation.reason or None,
                DEMO_BED_MANAGER,
                SqlBedStore(connection),
                SqlReservationStore(connection),
                SqlAuditLog(connection),
            )
    except NotFoundError as error:
        raise _not_found() from error
    except ReservationRefusedError as error:
        raise _refused(Reason(error.refusal)) from error
    return Cancelled(id=reservation_id)


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "not_found")


def _refused(reason: Reason) -> HTTPException:
    return HTTPException(status.HTTP_409_CONFLICT, reason)
