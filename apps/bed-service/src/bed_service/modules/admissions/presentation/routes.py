from datetime import UTC, datetime
from enum import StrEnum
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, StringConstraints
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
    JustificationRequiredError,
    PatientAlreadyAdmittedError,
)
from bed_service.modules.admissions.infrastructure.admission_store import (
    Occupant,
    SqlAdmissionStore,
)
from bed_service.modules.audit.application.audit_log import DEMO_BED_MANAGER
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.beds.domain.placed_bed import BedNotAvailableError
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.shared.database import get_engine

router = APIRouter(tags=["admissions"])

Database = Annotated[Engine, Depends(get_engine)]


class NewAdmission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    bed_request_id: UUID
    # PostgreSQL does not store the null character.
    justification: Annotated[
        str, StringConstraints(strip_whitespace=True, max_length=500, pattern=r"^[^\x00]*$")
    ] = ""


class Admitted(BaseModel):
    id: UUID


class Reason(StrEnum):
    BED_NOT_AVAILABLE = "bed_not_available"
    PATIENT_ALREADY_ADMITTED = "patient_already_admitted"
    DIFFERENT_HOSPITAL = "different_hospital"
    JUSTIFICATION_REQUIRED = "justification_required"


class Refusal(BaseModel):
    detail: Reason
    warnings: list[CompatibilityWarning] = []


class AdmissionCheck(BaseModel):
    """`refusal` is what no justification changes."""

    refusal: Reason | None = None
    warnings: list[CompatibilityWarning] = []


NOT_FOUND: dict[int | str, dict[str, Any]] = {
    status.HTTP_404_NOT_FOUND: {"description": "Something in the request does not exist"}
}
REFUSED: dict[int | str, dict[str, Any]] = {
    **NOT_FOUND,
    status.HTTP_409_CONFLICT: {"model": Refusal},
}


@router.get("/hospitals/{hospital_id}/bed-requests")
def list_bed_requests(hospital_id: UUID, database: Database) -> list[BedRequest]:
    """Patients waiting for a bed, by time of the request. The order is not a priority."""
    with database.connect() as connection:
        return SqlAdmissionStore(connection).list_open_requests(hospital_id)


@router.get("/beds/{bed_id}/occupant", responses=NOT_FOUND)
def get_occupant(bed_id: UUID, database: Database) -> Occupant:
    with database.connect() as connection:
        occupant = SqlAdmissionStore(connection).find_occupant(bed_id)
    if occupant is None:
        raise _not_found()
    return occupant


@router.get("/beds/{bed_id}/admission-check", responses=NOT_FOUND)
def check_admission(bed_id: UUID, bed_request_id: UUID, database: Database) -> AdmissionCheck:
    """What to show before confirming. Admitting checks everything again."""
    try:
        with database.connect() as connection:
            warnings = preview_warnings(
                bed_id, bed_request_id, SqlBedStore(connection), SqlAdmissionStore(connection)
            )
    except NotFoundError as error:
        raise _not_found() from error
    except REFUSALS as error:
        return AdmissionCheck(refusal=_refusal(error).detail)
    return AdmissionCheck(warnings=list(warnings))


@router.post(
    "/beds/{bed_id}/admissions", status_code=201, response_model=Admitted, responses=REFUSED
)
def create_admission(
    bed_id: UUID, admission: NewAdmission, database: Database
) -> Admitted | JSONResponse:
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
    JustificationRequiredError,
)


def _refusal(error: Exception) -> Refusal:
    match error:
        case BedNotAvailableError():
            return Refusal(detail=Reason.BED_NOT_AVAILABLE)
        case PatientAlreadyAdmittedError():
            return Refusal(detail=Reason.PATIENT_ALREADY_ADMITTED)
        case DifferentHospitalError():
            return Refusal(detail=Reason.DIFFERENT_HOSPITAL)
        case JustificationRequiredError(warnings=warnings):
            return Refusal(detail=Reason.JUSTIFICATION_REQUIRED, warnings=list(warnings))
        case _:
            raise error


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
