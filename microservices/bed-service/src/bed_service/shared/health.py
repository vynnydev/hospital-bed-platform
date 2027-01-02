from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel

from bed_service.shared.api_docs import answers
from bed_service.shared.database import is_database_ready

router = APIRouter(prefix="/health", tags=["health"])


class Health(BaseModel):
    status: Literal["ok", "unavailable"]


@router.get("/live", summary="Is it running?", responses=answers(Health(status="ok")))
def live() -> Health:
    """The process is running. Does not touch the database."""
    return Health(status="ok")


@router.get(
    "/ready",
    summary="Can it answer now?",
    responses=answers(Health(status="ok"))
    | {
        status.HTTP_503_SERVICE_UNAVAILABLE: {
            "model": Health,
            "description": "The database does not answer",
            "content": {"application/json": {"example": {"status": "unavailable"}}},
        }
    },
)
def ready(
    response: Response, database_ready: Annotated[bool, Depends(is_database_ready)]
) -> Health:
    """The service can serve requests, which requires the database."""
    if not database_ready:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return Health(status="unavailable")
    return Health(status="ok")
