from collections.abc import Collection
from typing import Any
from uuid import UUID

from psycopg.errors import UniqueViolation
from sqlalchemy import Connection, Select, insert, or_, select, update
from sqlalchemy.exc import IntegrityError

from bed_service.modules.beds.domain.placed_bed import BedNotAvailableError
from bed_service.modules.beds.domain.reservation import (
    Reservation,
    ReservationRefusal,
    ReservationRefusedError,
)
from bed_service.modules.beds.infrastructure.tables import (
    DATABASE_TIME,
    ONE_OPEN_RESERVATION_PER_BED,
    bed_reservations,
)


class SqlReservationStore:
    def __init__(self, connection: Connection) -> None:
        self._connection = connection

    def find(self, reservation_id: UUID) -> Reservation | None:
        found = self._read(select(bed_reservations).where(bed_reservations.c.id == reservation_id))
        return found[0] if found else None

    def list_open(self, bed_id: UUID, request_id: UUID | None) -> list[Reservation]:
        return self._read(_open(bed_id, request_id))

    def lock_open(self, bed_id: UUID, request_id: UUID | None) -> list[Reservation]:
        # Another transaction may be ending the same ones without the lock of the bed.
        # The fixed order keeps the two from waiting for each other.
        return self._read(_open(bed_id, request_id).with_for_update(key_share=True))

    def list_active(self, request_ids: Collection[UUID]) -> list[Reservation]:
        return self._read(
            select(bed_reservations).where(
                bed_reservations.c.bed_request_id.in_(request_ids),
                bed_reservations.c.ended_at.is_(None),
                # The same rule of Reservation.is_active.
                or_(
                    bed_reservations.c.transit_started_at.is_not(None),
                    bed_reservations.c.expires_at > DATABASE_TIME,
                ),
            )
        )

    def find_last(self, transfer_id: UUID) -> Reservation | None:
        return next(iter(self.list_last([transfer_id])), None)

    def list_last(self, transfer_ids: Collection[UUID]) -> list[Reservation]:
        return self._read(
            select(bed_reservations)
            .distinct(bed_reservations.c.transfer_id)
            .where(bed_reservations.c.transfer_id.in_(transfer_ids))
            .order_by(bed_reservations.c.transfer_id, bed_reservations.c.reserved_at.desc())
        )

    def add(self, reservation: Reservation) -> None:
        try:
            self._connection.execute(
                insert(bed_reservations).values(
                    id=reservation.id,
                    bed_id=reservation.bed_id,
                    bed_request_id=reservation.bed_request_id,
                    reason=reservation.reason,
                    reserved_at=reservation.reserved_at,
                    expires_at=reservation.expires_at,
                    transfer_id=reservation.transfer_id,
                )
            )
        except IntegrityError as error:
            if not isinstance(error.orig, UniqueViolation):
                raise
            if error.orig.diag.constraint_name == ONE_OPEN_RESERVATION_PER_BED.name:
                raise BedNotAvailableError from error
            raise ReservationRefusedError(ReservationRefusal.PATIENT_ALREADY_RESERVED) from error

    def save_transit(self, reservation: Reservation) -> None:
        self._connection.execute(
            update(bed_reservations)
            .where(bed_reservations.c.id == reservation.id)
            .values(transit_started_at=reservation.transit_started_at)
        )

    def save_end(self, reservation: Reservation) -> None:
        self._connection.execute(
            update(bed_reservations)
            .where(bed_reservations.c.id == reservation.id)
            .values(ended_at=reservation.ended_at, outcome=reservation.outcome)
        )

    def _read(self, query: Select[Any]) -> list[Reservation]:
        return [Reservation(**row._mapping) for row in self._connection.execute(query)]


def _open(bed_id: UUID, request_id: UUID | None) -> Select[Any]:
    return (
        select(bed_reservations)
        .where(
            bed_reservations.c.ended_at.is_(None),
            or_(
                bed_reservations.c.bed_id == bed_id,
                bed_reservations.c.bed_request_id == request_id,
            ),
        )
        .order_by(bed_reservations.c.id)
    )
