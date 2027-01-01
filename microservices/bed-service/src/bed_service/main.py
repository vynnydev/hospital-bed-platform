from fastapi import FastAPI

from bed_service.modules.admissions.presentation.discharge_routes import (
    router as discharge_router,
)
from bed_service.modules.admissions.presentation.reservation_routes import (
    router as reservation_router,
)
from bed_service.modules.admissions.presentation.routes import router as admissions_router
from bed_service.modules.beds.presentation.block_routes import router as blocks_router
from bed_service.modules.beds.presentation.routes import router as beds_router
from bed_service.modules.housekeeping.presentation.routes import router as cleaning_router
from bed_service.shared.health import router as health_router


def create_app() -> FastAPI:
    app = FastAPI(title="Bed Service")
    app.include_router(health_router)
    app.include_router(beds_router)
    app.include_router(blocks_router)
    app.include_router(admissions_router)
    app.include_router(reservation_router)
    app.include_router(discharge_router)
    app.include_router(cleaning_router)
    return app


app = create_app()
