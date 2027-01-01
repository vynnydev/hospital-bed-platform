from typing import Any

import pytest
from sqlalchemy import Engine, func, select, update

from bed_service.modules.admissions.infrastructure.admission_store import SqlAdmissionStore
from bed_service.modules.audit.infrastructure.tables import audit_events
from bed_service.modules.beds.application.example_hospital import build_example_hospital
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.infrastructure.registry import add_hospital
from bed_service.modules.beds.infrastructure.tables import beds, departments
from bed_service.seed import seed
from bed_service.shared.tables import metadata

pytestmark = pytest.mark.integration


def everything(engine: Engine) -> dict[str, list[Any]]:
    with engine.connect() as connection:
        return {
            name: sorted(map(tuple, connection.execute(select(table))), key=str)
            for name, table in metadata.tables.items()
        }


def test_loading_twice_changes_nothing(engine: Engine) -> None:
    assert seed(engine) is True
    first = everything(engine)

    assert seed(engine) is False
    assert everything(engine) == first


def test_patients_are_really_admitted_and_some_keep_waiting(engine: Engine) -> None:
    seed(engine)

    with engine.connect() as connection:
        occupied = connection.scalar(
            select(func.count()).select_from(beds).where(beds.c.state == BedState.OCCUPIED)
        )
        events = connection.scalar(select(func.count()).select_from(audit_events))
        waiting = SqlAdmissionStore(connection).list_open_requests(build_example_hospital().id)
    assert occupied == events == 37
    assert len(waiting) == 8
    assert waiting == sorted(waiting, key=lambda request: request.requested_at)


def test_a_hospital_loaded_before_the_admissions_is_completed(engine: Engine) -> None:
    with engine.begin() as connection:
        add_hospital(connection, build_example_hospital())
        connection.execute(update(departments).values(specialty=None))

    assert seed(engine) is True

    with engine.connect() as connection:
        saved = connection.scalars(
            select(departments.c.specialty).where(departments.c.specialty.is_not(None))
        ).all()
    assert len(saved) == 4
