import datetime
from collections.abc import Callable
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import Connection, Engine

from bed_service.modules.admissions.application.discharge_patient import (
    AdmissionNotFoundError,
    Request,
    cancel_discharge,
    confirm_departure,
    expect_discharge,
    order_discharge,
)
from bed_service.modules.admissions.domain.discharge import (
    DepartureReason,
    DischargeRefusal,
    DischargeRefusedError,
)
from bed_service.modules.admissions.infrastructure.admission_store import SqlAdmissionStore
from bed_service.modules.audit.application.audit_log import DEMO_NURSE
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.housekeeping.infrastructure.cleaning_store import SqlCleaningStore
from bed_service.shared.database import get_engine
from bed_service.shared.input import FreeText

router = APIRouter(prefix="/admissions/{admission_id}", tags=["discharge"])

Database = Annotated[Engine, Depends(get_engine)]


class ExpectedDischarge(BaseModel):
    """An estimate of the team. Null removes it."""

    model_config = ConfigDict(extra="forbid")

    date: datetime.date | None


class Cancellation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: FreeText = ""


class Departure(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: DepartureReason


class AdmissionChanged(BaseModel):
    id: UUID


class Refusal(BaseModel):
    detail: DischargeRefusal


REFUSED: dict[int | str, dict[str, Any]] = {
    status.HTTP_404_NOT_FOUND: {"description": "The admission does not exist"},
    status.HTTP_409_CONFLICT: {"model": Refusal},
}


@router.post("/expected-discharge", responses=REFUSED)
def change_expected_discharge(
    admission_id: UUID, expected: ExpectedDischarge, database: Database
) -> AdmissionChanged:
    return _change(
        database,
        admission_id,
        lambda request, connection: expect_discharge(
            request,
            expected.date,
            SqlBedStore(connection),
            SqlAdmissionStore(connection),
            SqlAuditLog(connection),
        ),
    )


@router.post("/discharge", responses=REFUSED)
def create_discharge(admission_id: UUID, database: Database) -> AdmissionChanged:
    """Records the decision of the doctor. The patient is still in the bed."""
    return _change(
        database,
        admission_id,
        lambda request, connection: order_discharge(
            request,
            SqlBedStore(connection),
            SqlAdmissionStore(connection),
            SqlAuditLog(connection),
        ),
    )


@router.post("/discharge/cancel", responses=REFUSED)
def undo_discharge(
    admission_id: UUID, cancellation: Cancellation, database: Database
) -> AdmissionChanged:
    return _change(
        database,
        admission_id,
        lambda request, connection: cancel_discharge(
            request,
            cancellation.reason or None,
            SqlBedStore(connection),
            SqlAdmissionStore(connection),
            SqlAuditLog(connection),
        ),
    )


@router.post("/departure", responses=REFUSED)
def create_departure(
    admission_id: UUID, departure: Departure, database: Database
) -> AdmissionChanged:
    """The patient left. The bed goes to cleaning, never straight to available."""
    return _change(
        database,
        admission_id,
        lambda request, connection: confirm_departure(
            request,
            departure.reason,
            SqlBedStore(connection),
            SqlAdmissionStore(connection),
            SqlCleaningStore(connection),
            SqlAuditLog(connection),
        ),
    )


def _change(
    database: Engine, admission_id: UUID, change: Callable[[Request, Connection], None]
) -> AdmissionChanged:
    request = Request(admission_id, DEMO_NURSE, datetime.datetime.now(datetime.UTC))
    try:
        # Commits here, before the answer: 200 means the change is saved.
        with database.begin() as connection:
            change(request, connection)
    except AdmissionNotFoundError as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found") from error
    except DischargeRefusedError as error:
        raise HTTPException(status.HTTP_409_CONFLICT, error.refusal) from error
    return AdmissionChanged(id=admission_id)
