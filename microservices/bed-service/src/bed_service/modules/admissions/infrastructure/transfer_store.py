from collections.abc import Mapping
from datetime import datetime
from typing import Any
from uuid import UUID

from psycopg.errors import UniqueViolation
from sqlalchemy import ColumnElement, Connection, insert, or_, select, update
from sqlalchemy.exc import IntegrityError

from bed_service.modules.admissions.application.list_transfers import PatientTransfer
from bed_service.modules.admissions.domain.admission import CompatibilityWarning, Patient
from bed_service.modules.admissions.domain.transfer import (
    Transfer,
    TransferRefusal,
    TransferRefusedError,
)
from bed_service.modules.admissions.infrastructure.tables import (
    admissions,
    bed_requests,
    bed_transfers,
    patients,
)
from bed_service.modules.beds.infrastructure.tables import DATABASE_TIME


class SqlTransferStore:
    def __init__(self, connection: Connection) -> None:
        self._connection = connection

    def now(self) -> datetime:
        return self._connection.execute(select(DATABASE_TIME)).scalar_one()

    def find(self, transfer_id: UUID) -> Transfer | None:
        return self._find_one(bed_transfers.c.id == transfer_id)

    def find_open(self, admission_id: UUID) -> Transfer | None:
        return self._find_one(
            (bed_transfers.c.admission_id == admission_id) & bed_transfers.c.ended_at.is_(None)
        )

    def add(self, transfer: Transfer) -> None:
        try:
            self._connection.execute(
                insert(bed_transfers).values(
                    id=transfer.id,
                    admission_id=transfer.admission_id,
                    from_bed_id=transfer.from_bed_id,
                    needed_specialty=transfer.needed_specialty,
                    reason=transfer.reason,
                    requested_by=transfer.requested_by,
                    requested_at=transfer.requested_at,
                )
            )
        except IntegrityError as error:
            if not isinstance(error.orig, UniqueViolation):
                raise
            raise TransferRefusedError(TransferRefusal.ALREADY_REQUESTED) from error

    def save(self, transfer: Transfer) -> None:
        self._connection.execute(
            update(bed_transfers)
            .where(bed_transfers.c.id == transfer.id)
            .values(
                ended_at=transfer.ended_at,
                outcome=transfer.outcome,
                end_reason=transfer.end_reason,
                accepted_warnings=list(transfer.accepted_warnings),
            )
        )

    def list_since(self, hospital_id: UUID, start: datetime) -> list[PatientTransfer]:
        rows = self._connection.execute(
            select(
                bed_transfers,
                admissions.c.discharge_ordered_at,
                patients.c.id.label("patient_id"),
                patients.c.name,
                patients.c.birth_date,
                patients.c.gender,
            )
            .select_from(
                bed_transfers.join(admissions)
                .join(bed_requests)
                .join(patients, patients.c.id == admissions.c.patient_id)
            )
            .where(
                bed_requests.c.hospital_id == hospital_id,
                or_(bed_transfers.c.ended_at.is_(None), bed_transfers.c.ended_at >= start),
            )
            .order_by(
                bed_transfers.c.ended_at.desc().nulls_first(),
                bed_transfers.c.requested_at,
                bed_transfers.c.id,
            )
        )
        return [
            PatientTransfer(
                _to_transfer({c.name: row._mapping[c] for c in bed_transfers.c}),
                Patient(row.patient_id, row.name, row.birth_date, row.gender),
                row.discharge_ordered_at,
            )
            for row in rows
        ]

    def _find_one(self, condition: ColumnElement[bool]) -> Transfer | None:
        row = self._connection.execute(select(bed_transfers).where(condition)).one_or_none()
        return _to_transfer(row._asdict()) if row else None


def _to_transfer(columns: Mapping[str, Any]) -> Transfer:
    accepted = tuple(CompatibilityWarning(value) for value in columns["accepted_warnings"])
    return Transfer(**{**columns, "accepted_warnings": accepted})
