from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Table, Text
from sqlalchemy import Uuid as UuidType

from bed_service.modules.housekeeping.domain.cleaning import CleaningOutcome
from bed_service.shared.tables import enum_column, metadata, one_open

# The step is not here: it is the state of the bed, so the two never disagree.
cleaning_tasks = Table(
    "cleaning_tasks",
    metadata,
    Column("id", UuidType, primary_key=True),
    Column("bed_id", ForeignKey("beds.id"), nullable=False),
    Column("waiting_since", DateTime(timezone=True), nullable=False),
    Column("step_started_at", DateTime(timezone=True), nullable=False),
    Column("started_by", Text),
    Column("rejection_note", Text),
    Column("closed_at", DateTime(timezone=True)),
    Column("outcome", enum_column(CleaningOutcome, "outcome")),
    CheckConstraint("(closed_at IS NULL) = (outcome IS NULL)", name="closed_with_outcome"),
)

ONE_OPEN_TASK_PER_BED = one_open(
    "uq_cleaning_tasks_open_bed", cleaning_tasks.c.bed_id, cleaning_tasks.c.closed_at
)
