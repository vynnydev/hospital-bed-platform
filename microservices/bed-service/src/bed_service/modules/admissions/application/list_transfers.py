"""The transfers a screen shows: the open ones and those that ended today."""

from collections.abc import Collection
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol
from uuid import UUID

from bed_service.modules.admissions.domain.admission import Patient
from bed_service.modules.admissions.domain.discharge import BRASILIA
from bed_service.modules.admissions.domain.transfer import Transfer, TransferState
from bed_service.modules.beds.domain.placed_bed import BedPlace
from bed_service.modules.beds.domain.reservation import Reservation, ReservationOutcome


@dataclass(frozen=True, slots=True)
class PatientTransfer:
    transfer: Transfer
    patient: Patient
    discharge_ordered_at: datetime | None


@dataclass(frozen=True, slots=True)
class LostBed:
    place: BedPlace
    expired_at: datetime


@dataclass(frozen=True, slots=True)
class ListedTransfer:
    found: PatientTransfer
    state: TransferState
    origin: BedPlace
    # The chosen bed: held now, used, or freed when the transfer was cancelled.
    destination: BedPlace | None
    reserved_until: datetime | None
    transit_started_at: datetime | None
    # Why an approved transfer is pending again.
    lost_bed: LostBed | None


class Transfers(Protocol):
    def now(self) -> datetime: ...

    def list_since(self, hospital_id: UUID, start: datetime) -> list[PatientTransfer]:
        """The open ones, oldest first, and then those that ended since the start."""


class Reservations(Protocol):
    def list_last(self, transfer_ids: Collection[UUID]) -> list[Reservation]:
        """The most recent one of each transfer."""


class Places(Protocol):
    def places_of(self, bed_ids: Collection[UUID]) -> list[BedPlace]: ...


def list_transfers(
    hospital_id: UUID, transfers: Transfers, reservations: Reservations, beds: Places
) -> list[ListedTransfer]:
    now = transfers.now()
    today = now.astimezone(BRASILIA).replace(hour=0, minute=0, second=0, microsecond=0)
    found = transfers.list_since(hospital_id, today)
    last = {r.transfer_id: r for r in reservations.list_last([f.transfer.id for f in found])}
    bed_ids = {f.transfer.from_bed_id for f in found} | {r.bed_id for r in last.values()}
    places = {place.bed_id: place for place in beds.places_of(bed_ids)}
    return [_describe(f, last.get(f.transfer.id), places, now) for f in found]


def _describe(
    found: PatientTransfer, last: Reservation | None, places: dict[UUID, BedPlace], now: datetime
) -> ListedTransfer:
    held = last if last and last.is_active(now) else None
    state = found.transfer.state(held)
    destination = lost_bed = None
    if last and (
        held or last.outcome in (ReservationOutcome.CANCELLED, ReservationOutcome.FULFILLED)
    ):
        destination = places[last.bed_id]
    elif last and state is TransferState.PENDING:
        lost_bed = LostBed(places[last.bed_id], last.expires_at)
    return ListedTransfer(
        found,
        state,
        places[found.transfer.from_bed_id],
        destination,
        last.expires_at if last and state is TransferState.APPROVED else None,
        last.transit_started_at if last else None,
        lost_bed,
    )
