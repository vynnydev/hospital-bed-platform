"""Loads the fictional hospital and its patients: `python -m bed_service.seed`.

Running it again changes nothing.
"""

from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import Connection, Engine

from bed_service.modules.admissions.application.admit_patient import AdmitPatient, admit_patient
from bed_service.modules.admissions.application.discharge_patient import (
    Request,
    confirm_departure,
    order_discharge,
)
from bed_service.modules.admissions.application.example_patients import (
    ExampleDeparture,
    ExamplePatient,
    build_example_patients,
)
from bed_service.modules.admissions.domain.admission import JustificationRequiredError
from bed_service.modules.admissions.domain.discharge import DepartureReason
from bed_service.modules.admissions.infrastructure.admission_store import SqlAdmissionStore
from bed_service.modules.admissions.infrastructure.transfer_store import SqlTransferStore
from bed_service.modules.audit.application.audit_log import (
    DEMO_BED_MANAGER,
    DEMO_CLEANER,
    DEMO_NURSE,
)
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.beds.application.example_hospital import build_example_hospital
from bed_service.modules.beds.domain.layout import AlreadyRegisteredError
from bed_service.modules.beds.domain.placed_bed import BedNotAvailableError
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.beds.infrastructure.registry import add_hospital, fill_missing_specialties
from bed_service.modules.beds.infrastructure.reservation_store import SqlReservationStore
from bed_service.modules.housekeeping.application.clean_bed import take_step
from bed_service.modules.housekeeping.domain.cleaning import CleaningStep
from bed_service.modules.housekeeping.infrastructure.cleaning_store import SqlCleaningStore
from bed_service.shared.database import get_engine


def seed(engine: Engine) -> bool:
    """Returns False when everything was already there."""
    new_hospital = _seed_hospital(engine)
    new_patients = _seed_patients(engine)
    return new_hospital or new_patients


def _seed_hospital(engine: Engine) -> bool:
    hospital = build_example_hospital()
    try:
        with engine.begin() as connection:
            add_hospital(connection, hospital)
    except AlreadyRegisteredError:
        # Loaded before departments had a specialty.
        with engine.begin() as connection:
            fill_missing_specialties(connection, hospital)
        return False
    return True


def _seed_patients(engine: Engine) -> bool:
    patients = build_example_patients(build_example_hospital(), datetime.now(UTC))
    # All of them first: `any` alone would stop after the first new patient.
    loaded = [_seed_patient(engine, example) for example in patients]
    return any(loaded)


def _seed_patient(engine: Engine, example: ExamplePatient) -> bool:
    """One transaction for each, so data loaded by an older version gets only what it lacks."""
    try:
        with engine.begin() as connection:
            admissions = SqlAdmissionStore(connection)
            if admissions.find_request(example.request.id):
                return False
            admissions.add_request(example.request)
            if example.bed_id:
                at = example.departure.admitted_at if example.departure else datetime.now(UTC)
                # The same rules the hospital uses, never a shortcut.
                admission_id = admit_patient(
                    AdmitPatient(example.bed_id, example.request.id, DEMO_BED_MANAGER, at),
                    SqlBedStore(connection),
                    admissions,
                    SqlReservationStore(connection),
                    SqlAuditLog(connection),
                )
                if example.departure:
                    _seed_departure(connection, example.bed_id, admission_id, example.departure)
    except BedNotAvailableError, JustificationRequiredError:
        # Somebody already uses this room on this machine: nothing of theirs changes.
        return False
    return True


def _seed_departure(
    connection: Connection, bed_id: UUID, admission_id: UUID, departure: ExampleDeparture
) -> None:
    beds, audit = SqlBedStore(connection), SqlAuditLog(connection)
    admissions, tasks = SqlAdmissionStore(connection), SqlCleaningStore(connection)
    request = Request(admission_id, DEMO_NURSE, departure.left_at)
    order_discharge(request, beds, admissions, audit)
    confirm_departure(
        request,
        DepartureReason.DISCHARGE,
        beds,
        admissions,
        tasks,
        SqlReservationStore(connection),
        SqlTransferStore(connection),
        audit,
    )
    for task in tasks.list_open([bed_id]):
        for done in departure.steps:
            actor = DEMO_NURSE if done.step is CleaningStep.REJECT else DEMO_CLEANER
            take_step(task.id, done.step, actor, done.at, beds, tasks, audit, done.note)


if __name__ == "__main__":
    print("Dados fictícios criados." if seed(get_engine()) else "Dados fictícios já existem.")
