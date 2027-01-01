"""Loads the fictional hospital and its patients: `python -m bed_service.seed`.

Running it again changes nothing.
"""

from datetime import UTC, datetime

from sqlalchemy import Engine

from bed_service.modules.admissions.application.admit_patient import AdmitPatient, admit_patient
from bed_service.modules.admissions.application.example_patients import build_example_patients
from bed_service.modules.admissions.infrastructure.admission_store import SqlAdmissionStore
from bed_service.modules.audit.application.audit_log import DEMO_BED_MANAGER
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.beds.application.example_hospital import build_example_hospital
from bed_service.modules.beds.domain.layout import AlreadyRegisteredError
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.beds.infrastructure.registry import add_hospital, fill_missing_specialties
from bed_service.modules.beds.infrastructure.reservation_store import SqlReservationStore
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
    now = datetime.now(UTC)
    patients = build_example_patients(build_example_hospital(), now)
    with engine.begin() as connection:
        admissions = SqlAdmissionStore(connection)
        if admissions.find_request(patients[0].request.id):
            return False
        for example in patients:
            admissions.add_request(example.request)
            if example.bed_id:
                # The same rule the bed manager uses, never a shortcut.
                admit_patient(
                    AdmitPatient(example.bed_id, example.request.id, DEMO_BED_MANAGER, now),
                    SqlBedStore(connection),
                    admissions,
                    SqlReservationStore(connection),
                    SqlAuditLog(connection),
                )
    return True


if __name__ == "__main__":
    print("Dados fictícios criados." if seed(get_engine()) else "Dados fictícios já existem.")
