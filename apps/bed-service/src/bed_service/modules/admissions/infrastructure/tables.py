from sqlalchemy import Column, Date, DateTime, ForeignKey, Index, Table, Text
from sqlalchemy import Uuid as UuidType

from bed_service.modules.admissions.domain.admission import Gender
from bed_service.modules.beds.domain.layout import Specialty
from bed_service.shared.tables import enum_column, metadata

# Only fictional people. No document number and no health data.
patients = Table(
    "patients",
    metadata,
    Column("id", UuidType, primary_key=True),
    Column("name", Text, nullable=False),
    Column("birth_date", Date, nullable=False),
    Column("gender", enum_column(Gender, "gender"), nullable=False),
)

bed_requests = Table(
    "bed_requests",
    metadata,
    Column("id", UuidType, primary_key=True),
    Column("patient_id", ForeignKey("patients.id"), nullable=False),
    Column("hospital_id", ForeignKey("hospitals.id"), nullable=False, index=True),
    Column("needed_specialty", enum_column(Specialty, "needed_specialty")),
    Column("requested_at", DateTime(timezone=True), nullable=False),
    Column("closed_at", DateTime(timezone=True)),
)

admissions = Table(
    "admissions",
    metadata,
    Column("id", UuidType, primary_key=True),
    Column("patient_id", ForeignKey("patients.id"), nullable=False),
    Column("bed_request_id", ForeignKey("bed_requests.id"), nullable=False, unique=True),
    Column("admitted_at", DateTime(timezone=True), nullable=False),
    Column("closed_at", DateTime(timezone=True)),
)

bed_occupancies = Table(
    "bed_occupancies",
    metadata,
    Column("id", UuidType, primary_key=True),
    Column("admission_id", ForeignKey("admissions.id"), nullable=False),
    Column("bed_id", ForeignKey("beds.id"), nullable=False),
    Column("started_at", DateTime(timezone=True), nullable=False),
    Column("ended_at", DateTime(timezone=True)),
)


def _one_open(name: str, column: Column[object], end: Column[object]) -> Index:
    """The final guarantee: the database refuses a second open row, whatever the code does."""
    return Index(name, column, unique=True, postgresql_where=end.is_(None))


ONE_OPEN_REQUEST_PER_PATIENT = _one_open(
    "uq_bed_requests_open_patient", bed_requests.c.patient_id, bed_requests.c.closed_at
)
ONE_OPEN_ADMISSION_PER_PATIENT = _one_open(
    "uq_admissions_open_patient", admissions.c.patient_id, admissions.c.closed_at
)
ONE_OPEN_OCCUPANCY_PER_BED = _one_open(
    "uq_bed_occupancies_open_bed", bed_occupancies.c.bed_id, bed_occupancies.c.ended_at
)
ONE_OPEN_OCCUPANCY_PER_ADMISSION = _one_open(
    "uq_bed_occupancies_open_admission",
    bed_occupancies.c.admission_id,
    bed_occupancies.c.ended_at,
)
