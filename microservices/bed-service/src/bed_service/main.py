from fastapi import FastAPI

from bed_service.modules.admissions.presentation.discharge_routes import (
    router as discharge_router,
)
from bed_service.modules.admissions.presentation.reservation_routes import (
    router as reservation_router,
)
from bed_service.modules.admissions.presentation.routes import router as admissions_router
from bed_service.modules.admissions.presentation.transfer_routes import (
    router as transfer_router,
)
from bed_service.modules.beds.presentation.block_routes import router as blocks_router
from bed_service.modules.beds.presentation.routes import router as beds_router
from bed_service.modules.housekeeping.presentation.routes import router as cleaning_router
from bed_service.shared.health import router as health_router

DESCRIPTION = """
Beds of a hospital: who is in them, who they are held for, and when they can be used again.

- **Who calls it:** only the gateway. The web app never does.
- **Data:** always fictional. Never send data of a real person.
- **Login:** there is none yet: never open the service to a network. The audit records fictional
  users.
- **Refusals:** `409` means that a rule refused, and `detail` says which one. Nothing was saved.
- **No answer to a `POST`:** it may have worked. Read the bed before trying again.
- **Dates:** ISO 8601. A moment always says its time zone.
"""

# In the order of the pages.
SUBJECTS = [
    {"name": "registry", "description": "Hospitals, floors, departments, rooms and beds."},
    {"name": "admissions", "description": "Who waits for a bed, and who is in one."},
    {"name": "reservations", "description": "A bed held for one patient, for a limited time."},
    {
        "name": "transfers",
        "description": "Moving a patient to another bed of the same hospital.",
    },
    {"name": "discharge", "description": "How and when a patient leaves the bed."},
    {"name": "cleaning", "description": "From the empty bed to a bed that can be used again."},
    {"name": "blocks", "description": "Beds out of use, for example for maintenance."},
    {"name": "health", "description": "For who runs the service, not for the product."},
]


def create_app() -> FastAPI:
    app = FastAPI(title="Bed Service", description=DESCRIPTION, openapi_tags=SUBJECTS)
    app.include_router(health_router)
    app.include_router(beds_router)
    app.include_router(blocks_router)
    app.include_router(admissions_router)
    app.include_router(reservation_router)
    app.include_router(transfer_router)
    app.include_router(discharge_router)
    app.include_router(cleaning_router)
    return app


app = create_app()
