from collections.abc import Callable
from datetime import UTC, date, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import Connection, Engine

from bed_service.modules.admissions.application.list_transfers import (
    ListedTransfer,
    list_transfers,
)
from bed_service.modules.admissions.application.move_patient import (
    CompleteTransfer,
    StartTransfer,
    complete_transfer,
    start_transfer,
)
from bed_service.modules.admissions.application.transfer_patient import (
    ApproveTransfer,
    EndTransfer,
    RequestTransfer,
    Stores,
    TransferNotFoundError,
    approve_transfer,
    cancel_transfer,
    preview_transfer,
    reject_transfer,
    request_transfer,
    withdraw_transfer,
)
from bed_service.modules.admissions.domain.admission import (
    CompatibilityWarning,
    Gender,
    Patient,
)
from bed_service.modules.admissions.domain.transfer import (
    TransferRefusal,
    TransferRefusedError,
    TransferState,
)
from bed_service.modules.admissions.infrastructure.admission_store import SqlAdmissionStore
from bed_service.modules.admissions.infrastructure.transfer_store import SqlTransferStore
from bed_service.modules.audit.application.audit_log import DEMO_BED_MANAGER, DEMO_NURSE
from bed_service.modules.audit.domain.audit_event import Actor
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.beds.domain.layout import Specialty
from bed_service.modules.beds.domain.placed_bed import BedNotAvailableError, BedPlace
from bed_service.modules.beds.domain.reservation import (
    ReservationRefusal,
    ReservationRefusedError,
)
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.beds.infrastructure.reservation_store import SqlReservationStore
from bed_service.modules.housekeeping.infrastructure.cleaning_store import SqlCleaningStore
from bed_service.shared.api_docs import answers, example_id, not_found, refuses
from bed_service.shared.database import get_engine
from bed_service.shared.input import FreeText, HospitalId

router = APIRouter(tags=["transfers"])

Database = Annotated[Engine, Depends(get_engine)]
AdmissionId = Annotated[
    UUID, Path(description="From `GET /beds/{bed_id}/occupant`. Never the bed.")
]
TransferId = Annotated[
    UUID, Path(description="From `GET /hospitals/{hospital_id}/transfers`. Never the bed.")
]


class NewTransfer(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "examples": [
                {
                    "needed_specialty": "internal_medicine",
                    "reason": "Ar-condicionado do quarto com defeito",
                }
            ]
        },
    )

    needed_specialty: Annotated[
        Specialty | None,
        Field(description="What the patient needs in the new bed. Null gives no warning"),
    ] = None
    reason: Annotated[FreeText, Field(description="Required. No personal or health data")] = ""


class Approval(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "examples": [
                {
                    "bed_id": str(example_id(8)),
                    "minutes": 120,
                    "justification": "Único leito livre no andar",
                }
            ]
        },
    )

    bed_id: Annotated[
        UUID, Field(description="Where the patient goes. An available bed of the same hospital")
    ]
    minutes: Annotated[
        int | None,
        Field(description="From 1 to 1440, which is 24 hours. Two hours when it is not informed"),
    ] = None
    justification: Annotated[
        FreeText, Field(description="Required when there are warnings. No personal data")
    ] = ""


class TransferStart(BaseModel):
    model_config = ConfigDict(
        extra="forbid", json_schema_extra={"examples": [{"justification": ""}]}
    )

    justification: Annotated[
        FreeText,
        Field(
            description="Required when there are warnings that nobody justified in the approval. "
            "No personal data"
        ),
    ] = ""


class TransferEnd(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={"examples": [{"reason": "O quarto foi consertado"}]},
    )

    reason: Annotated[FreeText, Field(description="Required. No personal or health data")] = ""


class TransferChanged(BaseModel):
    id: UUID


class TransferApproved(BaseModel):
    id: UUID
    reservation_id: UUID
    expires_at: datetime


class TransferRefused(BaseModel):
    detail: TransferRefusal
    warnings: list[CompatibilityWarning] = []


class TransferCheck(BaseModel):
    """`refusal` is what no justification changes."""

    refusal: TransferRefusal | None = None
    warnings: list[CompatibilityWarning] = []


class TransferBed(BaseModel):
    """Where somebody finds the bed. Its state comes from `GET /floors/{floor_id}`."""

    model_config = ConfigDict(from_attributes=True)

    bed_id: UUID
    bed_name: str
    room_name: str
    department_name: str
    floor_id: UUID
    floor_name: str


class ExpiredChoice(BaseModel):
    bed: TransferBed
    expired_at: datetime


class TransferOfToday(BaseModel):
    id: UUID
    admission_id: UUID
    patient: Patient
    state: TransferState
    origin: Annotated[TransferBed, Field(description="Where the patient was when somebody asked")]
    destination: Annotated[
        TransferBed | None,
        Field(description="The chosen bed. Null while nobody chose one, or after its deadline"),
    ]
    reserved_until: Annotated[
        datetime | None, Field(description="Only while approved. Then it is pending again")
    ]
    transit_started_at: Annotated[
        datetime | None, Field(description="When the patient left the first bed")
    ]
    expired_choice: Annotated[
        ExpiredChoice | None,
        Field(description="Why an approved transfer is pending again"),
    ]
    needed_specialty: Specialty | None
    reason: str
    requested_by: str
    requested_at: datetime
    discharge_ordered_at: Annotated[
        datetime | None, Field(description="The patient is about to leave the hospital")
    ]
    ended_at: datetime | None
    end_reason: Annotated[
        str | None,
        Field(description="Null while open, when completed, or when the patient left the hospital"),
    ]


ORIGIN = TransferBed(
    bed_id=example_id(5),
    bed_name="A",
    room_name="201",
    department_name="UTI",
    floor_id=example_id(2),
    floor_name="2º andar",
)
TRANSFER = TransferOfToday(
    id=example_id(50),
    admission_id=example_id(10),
    patient=Patient(example_id(6), "Íris Modelo", date(1958, 3, 12), Gender.FEMALE),
    state=TransferState.PENDING,
    origin=ORIGIN,
    destination=None,
    reserved_until=None,
    transit_started_at=None,
    expired_choice=None,
    needed_specialty=Specialty.INTERNAL_MEDICINE,
    reason="Ar-condicionado do quarto com defeito",
    requested_by="demo-nurse",
    requested_at=datetime(2027, 1, 4, 16, 0, tzinfo=UTC),
    discharge_ordered_at=None,
    ended_at=None,
    end_reason=None,
)
NO_TRANSFER = not_found("The transfer does not exist")
CHANGED = answers(TransferChanged(id=TRANSFER.id))
REASON_REQUIRED = (TransferRefused(detail=TransferRefusal.REASON_REQUIRED), "say why")
CLOSED = (
    TransferRefused(detail=TransferRefusal.TRANSFER_CLOSED),
    "it was completed, rejected or cancelled, or the patient left",
)
NOT_PENDING = (
    TransferRefused(detail=TransferRefusal.STEP_CHANGED),
    "somebody approved it before. Read it again",
)
NOT_JUSTIFIED = (
    TransferRefused(
        detail=TransferRefusal.JUSTIFICATION_REQUIRED,
        warnings=[CompatibilityWarning.ROOM_GENDER],
    ),
    "there are warnings, and the justification is empty",
)
EXPIRED = (
    TransferRefused(detail=TransferRefusal.RESERVATION_EXPIRED),
    "the deadline of the chosen bed passed. Choose a bed again",
)


@router.get(
    "/hospitals/{hospital_id}/transfers",
    summary="List the transfers between beds",
    responses=answers([TRANSFER]),
)
def get_transfers(hospital_id: HospitalId, database: Database) -> list[TransferOfToday]:
    """The open ones, oldest first, and then those that ended today. The order is not a priority.

    Empty when the hospital does not exist.
    """
    with database.connect() as connection:
        found = list_transfers(
            hospital_id,
            SqlTransferStore(connection),
            SqlReservationStore(connection),
            SqlBedStore(connection),
        )
    return [_to_answer(listed) for listed in found]


@router.post(
    "/admissions/{admission_id}/transfers",
    status_code=201,
    summary="Ask for another bed",
    response_model=TransferChanged,
    responses=answers(TransferChanged(id=TRANSFER.id), status.HTTP_201_CREATED)
    | not_found("The admission does not exist")
    | refuses(
        (TransferRefused(detail=TransferRefusal.ADMISSION_CLOSED), "the patient already left"),
        (
            TransferRefused(detail=TransferRefusal.ALREADY_REQUESTED),
            "the patient has an open transfer",
        ),
        (
            TransferRefused(detail=TransferRefusal.STEP_CHANGED),
            "the patient went to another bed meanwhile. Read it again",
        ),
        REASON_REQUIRED,
    ),
)
def create_transfer(
    admission_id: AdmissionId, new: NewTransfer, database: Database
) -> TransferChanged | JSONResponse:
    """The nursing team asks. No bed is held until the bed manager chooses one."""
    command = RequestTransfer(admission_id, new.needed_specialty, new.reason or None, DEMO_NURSE)
    return _change(database, lambda stores: TransferChanged(id=request_transfer(command, stores)))


@router.get(
    "/transfers/{transfer_id}/check",
    summary="Check a bed before approving",
    responses=answers(TransferCheck(warnings=[CompatibilityWarning.ROOM_GENDER]))
    | not_found("The transfer or the bed does not exist"),
)
def check_transfer(
    transfer_id: TransferId,
    bed_id: Annotated[UUID, Query(description="Where the patient would go.")],
    database: Database,
) -> TransferCheck:
    """What to show before approving. It saves nothing, and approving checks everything again.

    - `refusal`: why this bed is not possible, even with a justification.
    - `warnings`: what needs a justification.
    """
    try:
        with database.connect() as connection:
            warnings = preview_transfer(transfer_id, bed_id, _stores(connection))
    except TransferNotFoundError as error:
        raise _not_found() from error
    except TransferRefusedError as error:
        return TransferCheck(refusal=error.refusal)
    return TransferCheck(warnings=list(warnings))


@router.post(
    "/transfers/{transfer_id}/approve",
    summary="Approve a transfer and hold the new bed",
    response_model=TransferApproved,
    responses=answers(
        TransferApproved(
            id=TRANSFER.id,
            reservation_id=example_id(41),
            expires_at=datetime(2027, 1, 4, 18, 30, tzinfo=UTC),
        )
    )
    | not_found("The transfer or the bed does not exist")
    | refuses(
        CLOSED,
        NOT_PENDING,
        (
            TransferRefused(detail=TransferRefusal.BED_NOT_AVAILABLE),
            "it is in use, held, blocked or in cleaning",
        ),
        (
            TransferRefused(detail=TransferRefusal.DIFFERENT_HOSPITAL),
            "going to another hospital is a departure",
        ),
        NOT_JUSTIFIED,
        (
            TransferRefused(detail=TransferRefusal.INVALID_DURATION),
            "less than 1 minute or more than 24 hours",
        ),
    ),
)
def approve(
    transfer_id: TransferId, approval: Approval, database: Database
) -> TransferApproved | JSONResponse:
    """The patient stays in the same bed. At the deadline, the transfer is pending again."""
    command = ApproveTransfer(
        transfer_id,
        approval.bed_id,
        DEMO_BED_MANAGER,
        approval.minutes,
        approval.justification or None,
    )

    def change(stores: Stores) -> TransferApproved:
        held = approve_transfer(command, stores)
        return TransferApproved(id=transfer_id, reservation_id=held.id, expires_at=held.expires_at)

    return _change(database, change)


@router.post(
    "/transfers/{transfer_id}/reject",
    summary="Reject a transfer",
    response_model=TransferChanged,
    responses=CHANGED | NO_TRANSFER | refuses(CLOSED, NOT_PENDING, REASON_REQUIRED),
)
def reject(
    transfer_id: TransferId, end: TransferEnd, database: Database
) -> TransferChanged | JSONResponse:
    """The bed manager says no while it is pending. The patient stays in the same bed."""
    return _end(database, transfer_id, end, DEMO_BED_MANAGER, reject_transfer)


@router.post(
    "/transfers/{transfer_id}/withdraw",
    summary="Give up a transfer",
    response_model=TransferChanged,
    responses=CHANGED | NO_TRANSFER | refuses(CLOSED, NOT_PENDING, REASON_REQUIRED),
)
def withdraw(
    transfer_id: TransferId, end: TransferEnd, database: Database
) -> TransferChanged | JSONResponse:
    """The nursing team gives up while it is pending. Then only the bed manager cancels."""
    return _end(database, transfer_id, end, DEMO_NURSE, withdraw_transfer)


@router.post(
    "/transfers/{transfer_id}/start",
    summary="Start the way to the new bed",
    response_model=TransferChanged,
    responses=CHANGED
    | NO_TRANSFER
    | refuses(
        CLOSED,
        (
            TransferRefused(detail=TransferRefusal.STEP_CHANGED),
            "nobody approved it yet, or it already started",
        ),
        EXPIRED,
        NOT_JUSTIFIED,
    ),
)
def start(
    transfer_id: TransferId, begin: TransferStart, database: Database
) -> TransferChanged | JSONResponse:
    """The patient left the first bed. The new one is held until the end, without a deadline.

    The warnings are checked again, and only a new one needs a justification.
    """
    command = StartTransfer(transfer_id, DEMO_BED_MANAGER, begin.justification or None)

    def change(stores: Stores) -> TransferChanged:
        start_transfer(command, stores)
        return TransferChanged(id=transfer_id)

    return _change(database, change)


@router.post(
    "/transfers/{transfer_id}/complete",
    summary="Complete the change of beds",
    response_model=TransferChanged,
    responses=CHANGED
    | NO_TRANSFER
    | refuses(
        CLOSED,
        (
            TransferRefused(detail=TransferRefusal.STEP_CHANGED),
            "the patient did not leave the first bed yet",
        ),
        EXPIRED,
    ),
)
def complete(transfer_id: TransferId, database: Database) -> TransferChanged | JSONResponse:
    """The patient is in the new bed, and the other one goes to cleaning. Both change, or none.

    A warning never prevents it: it goes to the audit.
    """
    command = CompleteTransfer(transfer_id, DEMO_BED_MANAGER)

    def change(stores: Stores) -> TransferChanged:
        complete_transfer(command, stores)
        return TransferChanged(id=transfer_id)

    return _change(database, change)


@router.post(
    "/transfers/{transfer_id}/cancel",
    summary="Cancel an approved or started transfer",
    response_model=TransferChanged,
    responses=CHANGED
    | NO_TRANSFER
    | refuses(
        CLOSED,
        (
            TransferRefused(detail=TransferRefusal.STEP_CHANGED),
            "it is pending: nobody approved it, or the deadline of the bed passed",
        ),
        REASON_REQUIRED,
    ),
)
def cancel(
    transfer_id: TransferId, end: TransferEnd, database: Database
) -> TransferChanged | JSONResponse:
    """The chosen bed is available again, without cleaning.

    The patient stays in the first bed, or goes back to it.
    """
    return _end(database, transfer_id, end, DEMO_BED_MANAGER, cancel_transfer)


def _end(
    database: Engine,
    transfer_id: UUID,
    end: TransferEnd,
    actor: Actor,
    action: Callable[[EndTransfer, Stores], None],
) -> TransferChanged | JSONResponse:
    def change(stores: Stores) -> TransferChanged:
        action(EndTransfer(transfer_id, end.reason or None, actor), stores)
        return TransferChanged(id=transfer_id)

    return _change(database, change)


def _change[T](database: Engine, change: Callable[[Stores], T]) -> T | JSONResponse:
    try:
        # Commits here, before the answer: success means the change is saved.
        with database.begin() as connection:
            return change(_stores(connection))
    except TransferNotFoundError as error:
        raise _not_found() from error
    except TransferRefusedError as error:
        return _refused(error.refusal, error.warnings)
    except BedNotAvailableError:
        return _refused(TransferRefusal.BED_NOT_AVAILABLE)
    except ReservationRefusedError as error:
        if error.refusal is ReservationRefusal.INVALID_DURATION:
            return _refused(TransferRefusal.INVALID_DURATION)
        # The index found another reservation of the patient: somebody approved it before.
        return _refused(TransferRefusal.STEP_CHANGED)


def _refused(
    refusal: TransferRefusal, warnings: tuple[CompatibilityWarning, ...] = ()
) -> JSONResponse:
    body = TransferRefused(detail=refusal, warnings=list(warnings))
    return JSONResponse(body.model_dump(), status.HTTP_409_CONFLICT)


def _stores(connection: Connection) -> Stores:
    return Stores(
        SqlBedStore(connection),
        SqlAdmissionStore(connection),
        SqlReservationStore(connection),
        SqlTransferStore(connection),
        SqlCleaningStore(connection),
        SqlAuditLog(connection),
    )


def _to_answer(listed: ListedTransfer) -> TransferOfToday:
    transfer, lost = listed.found.transfer, listed.lost_bed
    chosen = listed.destination
    return TransferOfToday(
        id=transfer.id,
        admission_id=transfer.admission_id,
        patient=listed.found.patient,
        state=listed.state,
        origin=_to_bed(listed.origin),
        destination=_to_bed(chosen) if chosen else None,
        reserved_until=listed.reserved_until,
        transit_started_at=listed.transit_started_at,
        expired_choice=(
            ExpiredChoice(bed=_to_bed(lost.place), expired_at=lost.expired_at) if lost else None
        ),
        needed_specialty=transfer.needed_specialty,
        reason=transfer.reason,
        requested_by=transfer.requested_by,
        requested_at=transfer.requested_at,
        discharge_ordered_at=listed.found.discharge_ordered_at,
        ended_at=transfer.ended_at,
        end_reason=transfer.end_reason,
    )


def _to_bed(place: BedPlace) -> TransferBed:
    return TransferBed.model_validate(place)


def _not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
