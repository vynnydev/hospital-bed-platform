from collections.abc import Collection
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any
from uuid import UUID, uuid7

from psycopg.errors import UniqueViolation
from sqlalchemy import Connection, Row, Select, insert, select, update
from sqlalchemy.exc import IntegrityError

from bed_service.modules.admissions.domain.admission import (
    BedRequest,
    Gender,
    Patient,
    PatientAlreadyAdmittedError,
)
from bed_service.modules.admissions.domain.discharge import Admission
from bed_service.modules.admissions.infrastructure.tables import (
    ONE_OPEN_OCCUPANCY_PER_BED,
    admissions,
    bed_occupancies,
    bed_requests,
    patients,
)
from bed_service.modules.beds.domain.placed_bed import BedNotAvailableError


@dataclass(frozen=True, slots=True)
class Occupant:
    admission_id: UUID
    admitted_at: datetime
    patient: Patient
    expected_discharge_date: date | None
    discharge_ordered_at: datetime | None


class SqlAdmissionStore:
    def __init__(self, connection: Connection) -> None:
        self._connection = connection

    def find_request(self, request_id: UUID) -> BedRequest | None:
        row = self._connection.execute(
            _requests().where(bed_requests.c.id == request_id)
        ).one_or_none()
        return _to_request(row) if row else None

    def lock_request(self, request_id: UUID) -> BedRequest | None:
        self._connection.execute(
            select(bed_requests.c.id)
            .where(bed_requests.c.id == request_id)
            .with_for_update(key_share=True)
        )
        return self.find_request(request_id)

    def has_open_admission(self, patient_id: UUID) -> bool:
        found = self._connection.execute(
            select(admissions.c.id).where(
                admissions.c.patient_id == patient_id, admissions.c.closed_at.is_(None)
            )
        )
        return found.first() is not None

    def genders_in(self, bed_ids: Collection[UUID]) -> set[Gender]:
        return set(
            self._connection.scalars(
                select(patients.c.gender)
                .select_from(bed_occupancies.join(admissions).join(patients))
                .where(bed_occupancies.c.bed_id.in_(bed_ids), bed_occupancies.c.ended_at.is_(None))
            )
        )

    def open_admission(self, request: BedRequest, bed_id: UUID, at: datetime) -> UUID:
        admission_id = uuid7()
        try:
            self._connection.execute(
                insert(admissions).values(
                    id=admission_id,
                    patient_id=request.patient.id,
                    bed_request_id=request.id,
                    admitted_at=at,
                )
            )
            self._connection.execute(
                insert(bed_occupancies).values(
                    id=uuid7(), admission_id=admission_id, bed_id=bed_id, started_at=at
                )
            )
        except IntegrityError as error:
            if not isinstance(error.orig, UniqueViolation):
                raise
            if error.orig.diag.constraint_name == ONE_OPEN_OCCUPANCY_PER_BED.name:
                raise BedNotAvailableError from error
            raise PatientAlreadyAdmittedError from error
        self._connection.execute(
            update(bed_requests).where(bed_requests.c.id == request.id).values(closed_at=at)
        )
        return admission_id

    def list_open_requests(self, hospital_id: UUID) -> list[BedRequest]:
        """By time of the request. The order is only for reading: it is not a priority."""
        rows = self._connection.execute(
            _requests()
            .where(bed_requests.c.hospital_id == hospital_id, bed_requests.c.closed_at.is_(None))
            .order_by(bed_requests.c.requested_at, bed_requests.c.id)
        )
        return [_to_request(row) for row in rows]

    def find_occupant(self, bed_id: UUID) -> Occupant | None:
        row = self._connection.execute(
            select(
                admissions.c.id.label("admission_id"),
                admissions.c.admitted_at,
                admissions.c.expected_discharge_date,
                admissions.c.discharge_ordered_at,
                *_PATIENT,
            )
            .select_from(bed_occupancies.join(admissions).join(patients))
            .where(bed_occupancies.c.bed_id == bed_id, bed_occupancies.c.ended_at.is_(None))
        ).one_or_none()
        if row is None:
            return None
        return Occupant(
            row.admission_id,
            row.admitted_at,
            _to_patient(row),
            row.expected_discharge_date,
            row.discharge_ordered_at,
        )

    def find_admission(self, admission_id: UUID) -> Admission | None:
        row = self._connection.execute(
            select(
                admissions.c.id,
                bed_occupancies.c.bed_id,
                admissions.c.bed_request_id,
                admissions.c.admitted_at,
                admissions.c.expected_discharge_date,
                admissions.c.discharge_ordered_at,
                admissions.c.closed_at,
                admissions.c.departure_reason,
            )
            .select_from(admissions.join(bed_occupancies))
            .where(admissions.c.id == admission_id)
            # The open occupancy, or the last one.
            .order_by(
                bed_occupancies.c.ended_at.desc().nulls_first(),
                bed_occupancies.c.started_at.desc(),
            )
            .limit(1)
        ).one_or_none()
        return Admission(**row._mapping) if row else None

    def save_admission(self, admission: Admission) -> None:
        self._connection.execute(
            update(admissions)
            .where(admissions.c.id == admission.id)
            .values(
                expected_discharge_date=admission.expected_discharge_date,
                discharge_ordered_at=admission.discharge_ordered_at,
                closed_at=admission.closed_at,
                departure_reason=admission.departure_reason,
            )
        )
        if admission.closed_at:
            self._connection.execute(
                update(bed_occupancies)
                .where(
                    bed_occupancies.c.admission_id == admission.id,
                    bed_occupancies.c.ended_at.is_(None),
                )
                .values(ended_at=admission.closed_at)
            )

    def move(self, admission_id: UUID, to_bed_id: UUID, at: datetime) -> None:
        # In this order: the index accepts one open occupancy for each admission.
        self._connection.execute(
            update(bed_occupancies)
            .where(
                bed_occupancies.c.admission_id == admission_id,
                bed_occupancies.c.ended_at.is_(None),
            )
            .values(ended_at=at)
        )
        self._connection.execute(
            insert(bed_occupancies).values(
                id=uuid7(), admission_id=admission_id, bed_id=to_bed_id, started_at=at
            )
        )

    def add_request(self, request: BedRequest) -> None:
        """Adds the patient and the request. Only the example data uses it for now."""
        patient = request.patient
        self._connection.execute(
            insert(patients).values(
                id=patient.id,
                name=patient.name,
                birth_date=patient.birth_date,
                gender=patient.gender,
            )
        )
        self._connection.execute(
            insert(bed_requests).values(
                id=request.id,
                patient_id=patient.id,
                hospital_id=request.hospital_id,
                needed_specialty=request.needed_specialty,
                requested_at=request.requested_at,
            )
        )


_PATIENT = (
    patients.c.id.label("patient_id"),
    patients.c.name,
    patients.c.birth_date,
    patients.c.gender,
)


def _requests() -> Select[Any]:
    return select(
        bed_requests.c.id,
        bed_requests.c.hospital_id,
        bed_requests.c.needed_specialty,
        bed_requests.c.requested_at,
        bed_requests.c.closed_at,
        *_PATIENT,
    ).select_from(bed_requests.join(patients))


def _to_patient(row: Row[*tuple[Any, ...]]) -> Patient:
    return Patient(row.patient_id, row.name, row.birth_date, row.gender)


def _to_request(row: Row[*tuple[Any, ...]]) -> BedRequest:
    return BedRequest(
        id=row.id,
        patient=_to_patient(row),
        hospital_id=row.hospital_id,
        needed_specialty=row.needed_specialty,
        requested_at=row.requested_at,
        is_open=row.closed_at is None,
    )
