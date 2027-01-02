from dataclasses import dataclass
from datetime import UTC, date, datetime
from enum import StrEnum
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import Engine

from bed_service.modules.admissions.application.admit_patient import (
    AdmitPatient,
    NotFoundError,
    admit_patient,
    preview_warnings,
)
from bed_service.modules.admissions.domain.admission import (
    BedRequest,
    CompatibilityWarning,
    DifferentHospitalError,
    Gender,
    JustificationRequiredError,
    Patient,
    PatientAlreadyAdmittedError,
    ReservedElsewhereError,
)
from bed_service.modules.admissions.infrastructure.admission_store import (
    Occupant,
    SqlAdmissionStore,
)
from bed_service.modules.audit.application.audit_log import DEMO_BED_MANAGER
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.beds.domain.layout import Specialty
from bed_service.modules.beds.domain.placed_bed import BedNotAvailableError
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.beds.infrastructure.reservation_store import SqlReservationStore
from bed_service.shared.api_docs import answers, example_id, not_found, refuses
from bed_service.shared.database import get_engine
from bed_service.shared.input import BedId, FreeText, HospitalId

router = APIRouter(tags=["admissions"])

Database = Annotated[Engine, Depends(get_engine)]


class NewAdmission(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "examples": [
                {
                    "bed_request_id": str(example_id(7)),
                    "justification": "Único leito livre com monitor",
                }
            ]
        },
    )

    bed_request_id: Annotated[
        UUID, Field(description="From `GET /hospitals/{hospital_id}/bed-requests`")
    ]
    justification: Annotated[
        FreeText, Field(description="Required when there are warnings. No personal data")
    ] = ""


class Admitted(BaseModel):
    id: UUID


class AdmissionReason(StrEnum):
    BED_NOT_AVAILABLE = "bed_not_available"
    PATIENT_ALREADY_ADMITTED = "patient_already_admitted"
    DIFFERENT_HOSPITAL = "different_hospital"
    RESERVED_ELSEWHERE = "reserved_elsewhere"
    JUSTIFICATION_REQUIRED = "justification_required"


class AdmissionRefused(BaseModel):
    detail: AdmissionReason
    warnings: list[CompatibilityWarning] = []


class AdmissionCheck(BaseModel):
    """`refusal` is what no justification changes."""

    refusal: AdmissionReason | None = None
    warnings: list[CompatibilityWarning] = []


@dataclass(frozen=True, slots=True)
class HeldBed:
    reservation_id: UUID
    bed_id: UUID
    expires_at: datetime


@dataclass(frozen=True, slots=True)
class WaitingRequest(BedRequest):
    reservation: HeldBed | None = None


NOTHING_TO_ADMIT = not_found("The bed or the bed request does not exist")
PATIENT = Patient(example_id(6), "Íris Modelo", date(1958, 3, 12), Gender.FEMALE)
REQUEST = WaitingRequest(
    example_id(7),
    PATIENT,
    example_id(1),
    Specialty.INTERNAL_MEDICINE,
    datetime(2027, 1, 4, 11, 10, tzinfo=UTC),
    reservation=HeldBed(example_id(40), example_id(5), datetime(2027, 1, 4, 15, 30, tzinfo=UTC)),
)
OCCUPANT = Occupant(
    example_id(10),
    datetime(2027, 1, 4, 14, 20, tzinfo=UTC),
    PATIENT,
    expected_discharge_date=date(2027, 1, 8),
    discharge_ordered_at=None,
)


@router.get(
    "/hospitals/{hospital_id}/bed-requests",
    summary="List who waits for a bed",
    responses=answers([REQUEST]),
)
def list_bed_requests(hospital_id: HospitalId, database: Database) -> list[WaitingRequest]:
    """Patients waiting for a bed, by time of the request. The order is not a priority.

    `reservation` is null when no bed is held for the patient. The list is empty when the
    hospital does not exist.
    """
    with database.connect() as connection:
        requests = SqlAdmissionStore(connection).list_open_requests(hospital_id)
        active = SqlReservationStore(connection).list_active([request.id for request in requests])
    held = {r.bed_request_id: HeldBed(r.id, r.bed_id, r.expires_at) for r in active}
    return [
        WaitingRequest(
            request.id,
            request.patient,
            request.hospital_id,
            request.needed_specialty,
            request.requested_at,
            request.is_open,
            held.get(request.id),
        )
        for request in requests
    ]


@router.get(
    "/beds/{bed_id}/occupant",
    summary="Read who is in a bed",
    responses=answers(OCCUPANT) | not_found("The bed does not exist, or nobody is in it"),
)
def get_occupant(bed_id: BedId, database: Database) -> Occupant:
    """The patient, the admission and what the team already decided about the discharge."""
    with database.connect() as connection:
        occupant = SqlAdmissionStore(connection).find_occupant(bed_id)
    if occupant is None:
        raise _not_found()
    return occupant


@router.get(
    "/beds/{bed_id}/admission-check",
    summary="Check an admission before confirming",
    responses=answers(AdmissionCheck(warnings=[CompatibilityWarning.ROOM_GENDER]))
    | NOTHING_TO_ADMIT,
)
def check_admission(
    bed_id: BedId,
    bed_request_id: Annotated[
        UUID, Query(description="From `GET /hospitals/{hospital_id}/bed-requests`.")
    ],
    database: Database,
) -> AdmissionCheck:
    """What to show before confirming. It saves nothing, and admitting checks everything again.

    - `refusal`: why the admission is not possible, even with a justification.
    - `warnings`: what needs a justification.
    """
    try:
        with database.connect() as connection:
            warnings = preview_warnings(
                bed_id,
                bed_request_id,
                SqlBedStore(connection),
                SqlAdmissionStore(connection),
                SqlReservationStore(connection),
            )
    except NotFoundError as error:
        raise _not_found() from error
    except REFUSALS as error:
        return AdmissionCheck(refusal=_refusal(error).detail)
    return AdmissionCheck(warnings=list(warnings))


@router.post(
    "/beds/{bed_id}/admissions",
    status_code=201,
    summary="Admit a patient",
    response_model=Admitted,
    responses=answers(Admitted(id=example_id(10)), status.HTTP_201_CREATED)
    | NOTHING_TO_ADMIT
    | refuses(
        (
            AdmissionRefused(detail=AdmissionReason.BED_NOT_AVAILABLE),
            "it is in use, blocked, in cleaning or held for another patient",
        ),
        (
            AdmissionRefused(detail=AdmissionReason.PATIENT_ALREADY_ADMITTED),
            "the patient is in a bed, or the request was answered",
        ),
        (
            AdmissionRefused(detail=AdmissionReason.DIFFERENT_HOSPITAL),
            "the bed is not in the hospital of the request",
        ),
        (
            AdmissionRefused(detail=AdmissionReason.RESERVED_ELSEWHERE),
            "another bed is held for the patient. Cancel that reservation first",
        ),
        (
            AdmissionRefused(
                detail=AdmissionReason.JUSTIFICATION_REQUIRED,
                warnings=[CompatibilityWarning.ROOM_GENDER],
            ),
            "there are warnings, and the justification is empty",
        ),
    ),
)
def create_admission(
    bed_id: BedId, admission: NewAdmission, database: Database
) -> Admitted | JSONResponse:
    """Puts the patient of a request in an available bed, or in the bed held for them.

    Two requests at the same time for the same bed: only one is saved.
    """
    command = AdmitPatient(
        bed_id=bed_id,
        request_id=admission.bed_request_id,
        actor=DEMO_BED_MANAGER,
        at=datetime.now(UTC),
        justification=admission.justification or None,
    )
    try:
        # Commits here, before the answer: 201 means the patient is in the bed.
        with database.begin() as connection:
            admission_id = admit_patient(
                command,
                SqlBedStore(connection),
                SqlAdmissionStore(connection),
                SqlReservationStore(connection),
                SqlAuditLog(connection),
            )
    except NotFoundError as error:
        raise _not_found() from error
    except REFUSALS as error:
        return JSONResponse(_refusal(error).model_dump(), status.HTTP_409_CONFLICT)
    return Admitted(id=admission_id)


REFUSALS = (
    BedNotAvailableError,
    PatientAlreadyAdmittedError,
    DifferentHospitalError,
    ReservedElsewhereError,
    JustificationRequiredError,
)


def _refusal(error: Exception) -> AdmissionRefused:
    match error:
        case BedNotAvailableError():
            return AdmissionRefused(detail=AdmissionReason.BED_NOT_AVAILABLE)
        case PatientAlreadyAdmittedError():
            return AdmissionRefused(detail=AdmissionReason.PATIENT_ALREADY_ADMITTED)
        case DifferentHospitalError():
            return AdmissionRefused(detail=AdmissionReason.DIFFERENT_HOSPITAL)
        case ReservedElsewhereError():
            return AdmissionRefused(detail=AdmissionReason.RESERVED_ELSEWHERE)
        case JustificationRequiredError(warnings=warnings):
            return AdmissionRefused(
                detail=AdmissionReason.JUSTIFICATION_REQUIRED, warnings=list(warnings)
            )
        case _:
            raise error


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
