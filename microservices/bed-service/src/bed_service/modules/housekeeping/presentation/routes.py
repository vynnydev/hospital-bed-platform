from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import Engine

from bed_service.modules.audit.application.audit_log import DEMO_CLEANER, DEMO_NURSE
from bed_service.modules.audit.domain.audit_event import Actor
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.housekeeping.application.clean_bed import (
    TaskNotFoundError,
    WaitingBed,
    list_waiting_beds,
    take_step,
)
from bed_service.modules.housekeeping.domain.cleaning import (
    CleaningRefusal,
    CleaningRefusedError,
    CleaningStep,
)
from bed_service.modules.housekeeping.infrastructure.cleaning_store import SqlCleaningStore
from bed_service.shared.api_docs import Responses, answers, example_id, not_found, refuses
from bed_service.shared.database import get_engine
from bed_service.shared.input import FreeText, HospitalId

router = APIRouter(tags=["cleaning"])

Database = Annotated[Engine, Depends(get_engine)]
TaskId = Annotated[
    UUID, Path(description="From `GET /hospitals/{hospital_id}/cleaning-tasks`. Never the bed.")
]


class OpenCleaningTask(BaseModel):
    """Where the bed is and how long it waits. Never who was in it, or why they left."""

    id: UUID
    bed_id: UUID
    bed_name: str
    room_name: str
    department_name: str
    floor_id: UUID
    floor_name: str
    state: BedState
    waiting_since: Annotated[
        datetime, Field(description="Gives the order. A rejected cleaning does not change it")
    ]
    step_started_at: Annotated[datetime, Field(description="When the bed entered this state")]
    started_by: Annotated[str | None, Field(description="Null while the bed waits")]
    rejection_note: Annotated[
        str | None, Field(description="Why the last cleaning was rejected, until a new one ends")
    ]


class Rejection(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={"examples": [{"note": "Falta trocar o lençol"}]},
    )

    note: Annotated[FreeText, Field(description="What is missing. Required. No personal data")] = ""


class StepTaken(BaseModel):
    id: UUID
    state: BedState


class CleaningRefused(BaseModel):
    detail: CleaningRefusal


def _taken(state: BedState) -> Responses:
    return answers(StepTaken(id=example_id(30), state=state))


NO_TASK = not_found("The cleaning task does not exist")
STEP_REFUSALS = (
    (
        CleaningRefused(detail=CleaningRefusal.STEP_CHANGED),
        "somebody took this step before, or it is not time for it",
    ),
    (CleaningRefused(detail=CleaningRefusal.TASK_CLOSED), "the bed was released or blocked"),
)
TASK = OpenCleaningTask(
    id=example_id(30),
    bed_id=example_id(5),
    bed_name="A",
    room_name="201",
    department_name="UTI",
    floor_id=example_id(2),
    floor_name="2º andar",
    state=BedState.CLEANING,
    waiting_since=datetime(2027, 1, 4, 13, 0, tzinfo=UTC),
    step_started_at=datetime(2027, 1, 4, 13, 20, tzinfo=UTC),
    started_by="demo-cleaner",
    rejection_note=None,
)


@router.get(
    "/hospitals/{hospital_id}/cleaning-tasks",
    summary="List the cleaning queue",
    responses=answers([TASK]),
)
def list_cleaning_tasks(hospital_id: HospitalId, database: Database) -> list[OpenCleaningTask]:
    """Beds that wait for cleaning, are in cleaning or wait for the release. Longest wait first.

    Empty when the hospital does not exist.
    """
    with database.connect() as connection:
        waiting = list_waiting_beds(
            hospital_id, SqlBedStore(connection), SqlCleaningStore(connection)
        )
    return [_to_answer(bed) for bed in waiting]


@router.post(
    "/cleaning-tasks/{task_id}/start",
    summary="Start the cleaning",
    responses=_taken(BedState.CLEANING) | NO_TASK | refuses(*STEP_REFUSALS),
)
def start_cleaning(task_id: TaskId, database: Database) -> StepTaken:
    """The bed goes from `awaiting_cleaning` to `cleaning`."""
    return _take(database, task_id, CleaningStep.START, DEMO_CLEANER)


@router.post(
    "/cleaning-tasks/{task_id}/finish",
    summary="Finish the cleaning",
    responses=_taken(BedState.AWAITING_RELEASE) | NO_TASK | refuses(*STEP_REFUSALS),
)
def finish_cleaning(task_id: TaskId, database: Database) -> StepTaken:
    """The bed goes from `cleaning` to `awaiting_release`. It is not available yet."""
    return _take(database, task_id, CleaningStep.FINISH, DEMO_CLEANER)


@router.post(
    "/cleaning-tasks/{task_id}/release",
    summary="Release a clean bed",
    responses=_taken(BedState.AVAILABLE) | NO_TASK | refuses(*STEP_REFUSALS),
)
def release_bed(task_id: TaskId, database: Database) -> StepTaken:
    """Somebody checked the bed: it goes from `awaiting_release` to `available`."""
    return _take(database, task_id, CleaningStep.RELEASE, DEMO_NURSE)


@router.post(
    "/cleaning-tasks/{task_id}/reject",
    summary="Reject a cleaning",
    responses=_taken(BedState.AWAITING_CLEANING)
    | NO_TASK
    | refuses(
        *STEP_REFUSALS,
        (CleaningRefused(detail=CleaningRefusal.NOTE_REQUIRED), "say what is missing"),
    ),
)
def reject_cleaning(task_id: TaskId, rejection: Rejection, database: Database) -> StepTaken:
    """The bed goes from `awaiting_release` back to the queue, in the same place."""
    return _take(database, task_id, CleaningStep.REJECT, DEMO_NURSE, rejection.note or None)


def _take(
    database: Engine, task_id: UUID, step: CleaningStep, actor: Actor, note: str | None = None
) -> StepTaken:
    try:
        # Commits here, before the answer: 200 means the step is saved.
        with database.begin() as connection:
            state = take_step(
                task_id,
                step,
                actor,
                datetime.now(UTC),
                SqlBedStore(connection),
                SqlCleaningStore(connection),
                SqlAuditLog(connection),
                note,
            )
    except TaskNotFoundError as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found") from error
    except CleaningRefusedError as error:
        raise HTTPException(status.HTTP_409_CONFLICT, error.refusal) from error
    return StepTaken(id=task_id, state=state)


def _to_answer(bed: WaitingBed) -> OpenCleaningTask:
    task, place = bed.task, bed.place
    return OpenCleaningTask(
        id=task.id,
        bed_id=place.bed_id,
        bed_name=place.bed_name,
        room_name=place.room_name,
        department_name=place.department_name,
        floor_id=place.floor_id,
        floor_name=place.floor_name,
        state=place.state,
        waiting_since=task.waiting_since,
        step_started_at=task.step_started_at,
        started_by=task.started_by,
        rejection_note=task.rejection_note,
    )
