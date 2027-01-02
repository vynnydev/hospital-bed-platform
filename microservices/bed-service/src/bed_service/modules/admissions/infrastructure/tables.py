from sqlalchemy import CheckConstraint, Column, Date, DateTime, ForeignKey, Table, Text, text
from sqlalchemy import Uuid as UuidType
from sqlalchemy.dialects.postgresql import JSONB

from bed_service.modules.admissions.domain.admission import Gender
from bed_service.modules.admissions.domain.discharge import DepartureReason
from bed_service.modules.admissions.domain.transfer import TransferOutcome
from bed_service.modules.beds.domain.layout import Specialty
from bed_service.shared.tables import enum_column, metadata, one_open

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
    Column("expected_discharge_date", Date),
    Column("discharge_ordered_at", DateTime(timezone=True)),
    # When the patient left.
    Column("closed_at", DateTime(timezone=True)),
    Column("departure_reason", enum_column(DepartureReason, "departure_reason")),
    CheckConstraint("(closed_at IS NULL) = (departure_reason IS NULL)", name="closed_with_reason"),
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

# To another bed of the same hospital. Pending or approved comes from the reservation: see Transfer.
bed_transfers = Table(
    "bed_transfers",
    metadata,
    Column("id", UuidType, primary_key=True),
    Column("admission_id", ForeignKey("admissions.id"), nullable=False),
    Column("from_bed_id", ForeignKey("beds.id"), nullable=False),
    Column("needed_specialty", enum_column(Specialty, "needed_specialty")),
    Column("reason", Text, nullable=False),
    Column("requested_by", Text, nullable=False),
    Column("requested_at", DateTime(timezone=True), nullable=False),
    Column("ended_at", DateTime(timezone=True), index=True),
    Column("outcome", enum_column(TransferOutcome, "outcome")),
    Column("end_reason", Text),
    Column("accepted_warnings", JSONB, nullable=False, server_default=text("'[]'")),
    CheckConstraint("(ended_at IS NULL) = (outcome IS NULL)", name="ended_with_outcome"),
)

ONE_OPEN_REQUEST_PER_PATIENT = one_open(
    "uq_bed_requests_open_patient", bed_requests.c.patient_id, bed_requests.c.closed_at
)
ONE_OPEN_ADMISSION_PER_PATIENT = one_open(
    "uq_admissions_open_patient", admissions.c.patient_id, admissions.c.closed_at
)
ONE_OPEN_OCCUPANCY_PER_BED = one_open(
    "uq_bed_occupancies_open_bed", bed_occupancies.c.bed_id, bed_occupancies.c.ended_at
)
ONE_OPEN_OCCUPANCY_PER_ADMISSION = one_open(
    "uq_bed_occupancies_open_admission",
    bed_occupancies.c.admission_id,
    bed_occupancies.c.ended_at,
)
ONE_OPEN_TRANSFER_PER_ADMISSION = one_open(
    "uq_bed_transfers_open_admission", bed_transfers.c.admission_id, bed_transfers.c.ended_at
)
