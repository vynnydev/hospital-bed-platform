import datetime
from collections.abc import Callable
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path, status
from pydantic import BaseModel, ConfigDict, Field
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
from bed_service.modules.admissions.infrastructure.transfer_store import SqlTransferStore
from bed_service.modules.audit.application.audit_log import DEMO_NURSE
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.beds.infrastructure.reservation_store import SqlReservationStore
from bed_service.modules.housekeeping.infrastructure.cleaning_store import SqlCleaningStore
from bed_service.shared.api_docs import answers, example_id, not_found, refuses
from bed_service.shared.database import get_engine
from bed_service.shared.input import FreeText

router = APIRouter(prefix="/admissions/{admission_id}", tags=["discharge"])

Database = Annotated[Engine, Depends(get_engine)]
AdmissionId = Annotated[
    UUID, Path(description="From `GET /beds/{bed_id}/occupant`. Never the bed.")
]


class ExpectedDischarge(BaseModel):
    """An estimate of the team. Null removes it."""

    model_config = ConfigDict(
        extra="forbid", json_schema_extra={"examples": [{"date": "2027-01-08"}]}
    )

    date: datetime.date | None


class DischargeCancellation(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={"examples": [{"reason": "A equipe decidiu manter a internação"}]},
    )

    reason: Annotated[FreeText, Field(description="Required. No personal data")] = ""


class Departure(BaseModel):
    model_config = ConfigDict(
        extra="forbid", json_schema_extra={"examples": [{"reason": "discharge"}]}
    )

    reason: Annotated[
        DepartureReason, Field(description="Only `discharge` needs the discharge ordered before")
    ]


class AdmissionChanged(BaseModel):
    id: UUID


class DischargeRefused(BaseModel):
    detail: DischargeRefusal


CHANGED = answers(AdmissionChanged(id=example_id(10))) | not_found("The admission does not exist")
# Every operation here can give these two.
CHANGED_MEANWHILE = (
    (DischargeRefused(detail=DischargeRefusal.ADMISSION_CLOSED), "the patient already left"),
    (
        DischargeRefused(detail=DischargeRefusal.BED_CHANGED),
        "the patient went to another bed meanwhile. Read it again",
    ),
)
ALREADY_ORDERED = (
    DischargeRefused(detail=DischargeRefusal.DISCHARGE_ALREADY_ORDERED),
    "cancel the discharge first",
)
NOT_ORDERED = (
    DischargeRefused(detail=DischargeRefusal.DISCHARGE_NOT_ORDERED),
    "the discharge was not ordered",
)


@router.post(
    "/expected-discharge",
    summary="Save the expected day of the discharge",
    responses=CHANGED
    | refuses(
        *CHANGED_MEANWHILE,
        ALREADY_ORDERED,
        (
            DischargeRefused(detail=DischargeRefusal.INVALID_DATE),
            "before the day of the admission, in the time of Brasília",
        ),
    ),
)
def change_expected_discharge(
    admission_id: AdmissionId, expected: ExpectedDischarge, database: Database
) -> AdmissionChanged:
    """An estimate of the team, optional. Null removes it. The bed does not change."""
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


@router.post(
    "/discharge",
    summary="Order the discharge",
    responses=CHANGED | refuses(*CHANGED_MEANWHILE, ALREADY_ORDERED),
)
def create_discharge(admission_id: AdmissionId, database: Database) -> AdmissionChanged:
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


@router.post(
    "/discharge/cancel",
    summary="Cancel the discharge",
    responses=CHANGED
    | refuses(
        *CHANGED_MEANWHILE,
        NOT_ORDERED,
        (DischargeRefused(detail=DischargeRefusal.REASON_REQUIRED), "say why"),
    ),
)
def undo_discharge(
    admission_id: AdmissionId, cancellation: DischargeCancellation, database: Database
) -> AdmissionChanged:
    """The patient stays. The expected day, if there is one, does not change."""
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


@router.post(
    "/departure",
    summary="Confirm that the patient left",
    responses=CHANGED | refuses(*CHANGED_MEANWHILE, NOT_ORDERED),
)
def create_departure(
    admission_id: AdmissionId, departure: Departure, database: Database
) -> AdmissionChanged:
    """Closes the admission. The bed goes to cleaning, never straight to available.

    An open transfer is cancelled, and the bed chosen for it is available again.
    """
    return _change(
        database,
        admission_id,
        lambda request, connection: confirm_departure(
            request,
            departure.reason,
            SqlBedStore(connection),
            SqlAdmissionStore(connection),
            SqlCleaningStore(connection),
            SqlReservationStore(connection),
            SqlTransferStore(connection),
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
