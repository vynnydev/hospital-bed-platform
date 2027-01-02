from datetime import UTC, date, datetime
from enum import StrEnum
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import Engine

from bed_service.modules.admissions.application.admit_patient import NotFoundError
from bed_service.modules.admissions.application.reserve_bed import (
    ReserveBed,
    cancel_reservation,
    reserve_bed,
)
from bed_service.modules.admissions.domain.admission import (
    DifferentHospitalError,
    Gender,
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
from bed_service.shared.api_docs import answers, example_id, not_found, refuses
from bed_service.shared.database import get_engine
from bed_service.shared.input import BedId, FreeText

router = APIRouter(tags=["reservations"])

Database = Annotated[Engine, Depends(get_engine)]
ReservationId = Annotated[
    UUID, Path(description="From `GET /beds/{bed_id}/reservation`. Never the bed.")
]


class NewReservation(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "examples": [
                {
                    "bed_request_id": str(example_id(7)),
                    "reason": "Paciente em transporte",
                    "minutes": 90,
                }
            ]
        },
    )

    bed_request_id: Annotated[
        UUID, Field(description="From `GET /hospitals/{hospital_id}/bed-requests`")
    ]
    reason: Annotated[FreeText, Field(description="Required. No personal data")] = ""
    minutes: Annotated[
        int | None,
        Field(description="From 1 to 1440, which is 24 hours. Two hours when it is not informed"),
    ] = None


class ReservationCancellation(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={"examples": [{"reason": "O transporte foi cancelado"}]},
    )

    reason: Annotated[FreeText, Field(description="Required. No personal data")] = ""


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
    transfer_id: Annotated[
        UUID | None,
        Field(description="Null when the patient waits for a bed, and not for a transfer"),
    ]
    transit_started_at: Annotated[
        datetime | None,
        Field(description="The patient is on the way: `expires_at` does not count anymore"),
    ]


class ReservationReason(StrEnum):
    BED_NOT_AVAILABLE = "bed_not_available"
    PATIENT_ALREADY_ADMITTED = "patient_already_admitted"
    PATIENT_ALREADY_RESERVED = "patient_already_reserved"
    DIFFERENT_HOSPITAL = "different_hospital"
    RESERVATION_ENDED = "reservation_ended"
    REASON_REQUIRED = "reason_required"
    INVALID_DURATION = "invalid_duration"
    HELD_FOR_TRANSFER = "held_for_transfer"


class ReservationRefused(BaseModel):
    detail: ReservationReason


REASON_REQUIRED = (ReservationRefused(detail=ReservationReason.REASON_REQUIRED), "say why")
RESERVATION = ActiveReservation(
    id=example_id(40),
    bed_request_id=example_id(7),
    patient=Patient(example_id(6), "Íris Modelo", date(1958, 3, 12), Gender.FEMALE),
    reason="Paciente em transporte",
    reserved_at=datetime(2027, 1, 4, 14, 0, tzinfo=UTC),
    expires_at=datetime(2027, 1, 4, 15, 30, tzinfo=UTC),
    transfer_id=None,
    transit_started_at=None,
)


@router.get(
    "/beds/{bed_id}/reservation",
    summary="Read who a bed is held for",
    responses=answers(RESERVATION) | not_found("The bed does not exist, or is not reserved"),
)
def get_reservation(bed_id: BedId, database: Database) -> ActiveReservation:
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
                transfer_id=reservation.transfer_id,
                transit_started_at=reservation.transit_started_at,
            )
    # It ended between the two reads.
    raise _not_found()


@router.post(
    "/beds/{bed_id}/reservation",
    status_code=201,
    summary="Reserve a bed",
    responses=answers(
        Reserved(id=RESERVATION.id, expires_at=RESERVATION.expires_at), status.HTTP_201_CREATED
    )
    | not_found("The bed or the bed request does not exist")
    | refuses(
        (
            ReservationRefused(detail=ReservationReason.BED_NOT_AVAILABLE),
            "only an available bed can be reserved",
        ),
        (
            ReservationRefused(detail=ReservationReason.PATIENT_ALREADY_ADMITTED),
            "the patient is in a bed, or the request was answered",
        ),
        (
            ReservationRefused(detail=ReservationReason.PATIENT_ALREADY_RESERVED),
            "another bed is held for the patient",
        ),
        (
            ReservationRefused(detail=ReservationReason.DIFFERENT_HOSPITAL),
            "the bed is not in the hospital of the request",
        ),
        REASON_REQUIRED,
        (
            ReservationRefused(detail=ReservationReason.INVALID_DURATION),
            "less than 1 minute or more than 24 hours",
        ),
    ),
)
def create_reservation(bed_id: BedId, new: NewReservation, database: Database) -> Reserved:
    """Holds an available bed for one patient. At the deadline, the bed is available again."""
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
        raise _refused(ReservationReason.BED_NOT_AVAILABLE) from error
    except PatientAlreadyAdmittedError as error:
        raise _refused(ReservationReason.PATIENT_ALREADY_ADMITTED) from error
    except DifferentHospitalError as error:
        raise _refused(ReservationReason.DIFFERENT_HOSPITAL) from error
    except ReservationRefusedError as error:
        raise _refused(ReservationReason(error.refusal)) from error
    return Reserved(id=reservation.id, expires_at=reservation.expires_at)


@router.post(
    "/reservations/{reservation_id}/cancel",
    summary="Cancel a reservation",
    responses=answers(Cancelled(id=RESERVATION.id))
    | not_found("The reservation does not exist")
    | refuses(
        (
            ReservationRefused(detail=ReservationReason.RESERVATION_ENDED),
            "it was used or cancelled, or its deadline passed",
        ),
        (
            ReservationRefused(detail=ReservationReason.HELD_FOR_TRANSFER),
            "cancel the transfer, which frees the bed",
        ),
        REASON_REQUIRED,
    ),
)
def end_reservation(
    reservation_id: ReservationId, cancellation: ReservationCancellation, database: Database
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
        raise _refused(ReservationReason(error.refusal)) from error
    return Cancelled(id=reservation_id)


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "not_found")


def _refused(reason: ReservationReason) -> HTTPException:
    return HTTPException(status.HTTP_409_CONFLICT, reason)
