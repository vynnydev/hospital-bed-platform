from datetime import UTC, datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict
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
from bed_service.shared.database import get_engine
from bed_service.shared.input import FreeText

router = APIRouter(tags=["cleaning"])

Database = Annotated[Engine, Depends(get_engine)]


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
    waiting_since: datetime
    step_started_at: datetime
    started_by: str | None
    rejection_note: str | None


class Rejection(BaseModel):
    model_config = ConfigDict(extra="forbid")

    note: FreeText = ""


class StepTaken(BaseModel):
    id: UUID
    state: BedState


class Refusal(BaseModel):
    detail: CleaningRefusal


REFUSED: dict[int | str, dict[str, Any]] = {
    status.HTTP_404_NOT_FOUND: {"description": "The cleaning task does not exist"},
    status.HTTP_409_CONFLICT: {"model": Refusal},
}


@router.get("/hospitals/{hospital_id}/cleaning-tasks")
def list_cleaning_tasks(hospital_id: UUID, database: Database) -> list[OpenCleaningTask]:
    """Beds that wait for cleaning, are in cleaning or wait for the release. Longest wait first."""
    with database.connect() as connection:
        waiting = list_waiting_beds(
            hospital_id, SqlBedStore(connection), SqlCleaningStore(connection)
        )
    return [_to_answer(bed) for bed in waiting]


@router.post("/cleaning-tasks/{task_id}/start", responses=REFUSED)
def start_cleaning(task_id: UUID, database: Database) -> StepTaken:
    return _take(database, task_id, CleaningStep.START, DEMO_CLEANER)


@router.post("/cleaning-tasks/{task_id}/finish", responses=REFUSED)
def finish_cleaning(task_id: UUID, database: Database) -> StepTaken:
    return _take(database, task_id, CleaningStep.FINISH, DEMO_CLEANER)


@router.post("/cleaning-tasks/{task_id}/release", responses=REFUSED)
def release_bed(task_id: UUID, database: Database) -> StepTaken:
    return _take(database, task_id, CleaningStep.RELEASE, DEMO_NURSE)


@router.post("/cleaning-tasks/{task_id}/reject", responses=REFUSED)
def reject_cleaning(task_id: UUID, rejection: Rejection, database: Database) -> StepTaken:
    """The bed goes back to the queue, in the same place."""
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
