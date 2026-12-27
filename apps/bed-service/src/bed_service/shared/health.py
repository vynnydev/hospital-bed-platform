from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel

from bed_service.shared.database import is_database_ready

router = APIRouter(prefix="/health", tags=["health"])


class Health(BaseModel):
    status: Literal["ok", "unavailable"]


@router.get("/live")
def live() -> Health:
    """The process is running. Does not touch the database."""
    return Health(status="ok")


@router.get("/ready", responses={status.HTTP_503_SERVICE_UNAVAILABLE: {"model": Health}})
def ready(
    response: Response, database_ready: Annotated[bool, Depends(is_database_ready)]
) -> Health:
    """The service can serve requests, which requires the database."""
    if not database_ready:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return Health(status="unavailable")
    return Health(status="ok")
