from typing import Any

import pytest
from sqlalchemy import Engine, func, select, update

from bed_service.modules.admissions.infrastructure.admission_store import SqlAdmissionStore
from bed_service.modules.audit.domain.audit_event import AuditAction
from bed_service.modules.audit.infrastructure.tables import audit_events
from bed_service.modules.beds.application.example_hospital import build_example_hospital
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.beds.infrastructure.registry import add_hospital
from bed_service.modules.beds.infrastructure.tables import beds, departments
from bed_service.modules.housekeeping.application.clean_bed import list_waiting_beds
from bed_service.modules.housekeeping.infrastructure.cleaning_store import SqlCleaningStore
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
        departed = connection.scalar(
            select(func.count())
            .select_from(audit_events)
            .where(audit_events.c.action == AuditAction.PATIENT_DEPARTED)
        )
    assert occupied == 37
    assert departed == 6
    # Of each one who left: the admission, the discharge and the departure. And 7 steps of cleaning.
    assert events == 37 + 6 * 3 + 7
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


def test_there_are_beds_to_clean_in_every_step(engine: Engine) -> None:
    seed(engine)

    with engine.connect() as connection:
        queue = list_waiting_beds(
            build_example_hospital().id, SqlBedStore(connection), SqlCleaningStore(connection)
        )
    found = [(bed.place.room_name, bed.place.state, bed.task.rejection_note) for bed in queue]
    assert found == [
        ("104", BedState.AWAITING_CLEANING, "Piso ainda molhado perto da janela"),
        ("314", BedState.AWAITING_RELEASE, None),
        ("206", BedState.AWAITING_CLEANING, None),
        ("214", BedState.CLEANING, None),
        ("308", BedState.CLEANING, None),
        ("304", BedState.AWAITING_CLEANING, None),
    ]


def test_data_of_an_older_version_gets_the_queue_and_keeps_the_rest(engine: Engine) -> None:
    """Without the patients who left, as it was before. One of their beds is in use."""
    hospital = build_example_hospital()
    in_use = next(
        room.beds[0].id
        for floor in hospital.floors
        for department in floor.departments
        for room in department.rooms
        if room.name == "206"
    )
    with engine.begin() as connection:
        add_hospital(connection, hospital)
        connection.execute(update(beds).where(beds.c.id == in_use).values(state=BedState.BLOCKED))

    assert seed(engine) is True
    assert seed(engine) is False

    with engine.connect() as connection:
        state = connection.scalar(select(beds.c.state).where(beds.c.id == in_use))
        queue = list_waiting_beds(
            hospital.id, SqlBedStore(connection), SqlCleaningStore(connection)
        )
    assert state == BedState.BLOCKED
    assert len(queue) == 5
