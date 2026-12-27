"""Loads the fictional hospital: `python -m bed_service.seed`. Running it again changes nothing."""

from sqlalchemy import Engine

from bed_service.modules.beds.application.example_hospital import build_example_hospital
from bed_service.modules.beds.domain.layout import AlreadyRegisteredError
from bed_service.modules.beds.infrastructure.registry import add_hospital
from bed_service.shared.database import get_engine


def seed(engine: Engine) -> bool:
    """Returns False when the hospital was already there."""
    try:
        with engine.begin() as connection:
            add_hospital(connection, build_example_hospital())
    except AlreadyRegisteredError:
        return False
    return True


if __name__ == "__main__":
    print("Hospital fictício criado." if seed(get_engine()) else "Hospital fictício já existe.")
