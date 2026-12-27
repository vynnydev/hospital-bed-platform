from fastapi import FastAPI

from bed_service.shared.health import router as health_router


def create_app() -> FastAPI:
    app = FastAPI(title="Bed Service")
    app.include_router(health_router)
    return app


app = create_app()
