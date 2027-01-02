"""What the tests of transfers between beds need."""

from datetime import timedelta
from typing import Any
from uuid import UUID

from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, select, update
from support import BED, HOSPITAL, admit, ask_for_bed

from bed_service.modules.admissions.application.transfer_patient import Stores
from bed_service.modules.admissions.domain.admission import Gender
from bed_service.modules.admissions.infrastructure.admission_store import SqlAdmissionStore
from bed_service.modules.admissions.infrastructure.tables import (
    admissions,
    bed_occupancies,
    bed_transfers,
)
from bed_service.modules.admissions.infrastructure.transfer_store import SqlTransferStore
from bed_service.modules.audit.application.audit_log import AuditLog
from bed_service.modules.audit.infrastructure.audit_log import SqlAuditLog
from bed_service.modules.audit.infrastructure.tables import audit_events
from bed_service.modules.beds.infrastructure.bed_store import SqlBedStore
from bed_service.modules.beds.infrastructure.reservation_store import SqlReservationStore
from bed_service.modules.beds.infrastructure.tables import bed_reservations, beds
from bed_service.modules.housekeeping.infrastructure.cleaning_store import SqlCleaningStore

FLOOR = HOSPITAL.floors[1]
# Rooms with one bed each, and then two rooms with two beds.
SINGLE = [room.beds[0].id for room in FLOOR.departments[0].rooms]
ROOM, OTHER_ROOM = ([bed.id for bed in room.beds] for room in FLOOR.departments[1].rooms[:2])
FREE = SINGLE[-1]
REASON = "Ar-condicionado do quarto com defeito"
LIST = f"/hospitals/{HOSPITAL.id}/transfers"

type Answer = tuple[int, Any]


def admitted(
    api: TestClient, database: Engine, bed_id: UUID = BED, gender: Gender = Gender.NOT_INFORMED
) -> str:
    code, body = admit(api, bed_id, ask_for_bed(database, gender), justification="Teste")
    assert code == 201, body
    admission_id: str = body["id"]
    return admission_id


def ask(api: TestClient, admission_id: str, reason: str = REASON, **body: Any) -> Answer:
    response = api.post(f"/admissions/{admission_id}/transfers", json={"reason": reason, **body})
    return response.status_code, response.json()


def asked(api: TestClient, admission_id: str, **body: Any) -> str:
    code, answer = ask(api, admission_id, **body)
    assert code == 201, answer
    transfer_id: str = answer["id"]
    return transfer_id


def approve(api: TestClient, transfer_id: str, bed_id: UUID = FREE, **body: Any) -> Answer:
    response = api.post(f"/transfers/{transfer_id}/approve", json={"bed_id": str(bed_id), **body})
    return response.status_code, response.json()


def approved(api: TestClient, transfer_id: str, bed_id: UUID = FREE, **body: Any) -> str:
    code, answer = approve(api, transfer_id, bed_id, **body)
    assert code == 200, answer
    reservation_id: str = answer["reservation_id"]
    return reservation_id


def end(api: TestClient, transfer_id: str, how: str, reason: str = "Mudou de plano") -> Answer:
    response = api.post(f"/transfers/{transfer_id}/{how}", json={"reason": reason})
    return response.status_code, response.json()


def depart(api: TestClient, admission_id: str, reason: str = "death") -> Answer:
    response = api.post(f"/admissions/{admission_id}/departure", json={"reason": reason})
    return response.status_code, response.json()


def refused(reason: str) -> Answer:
    return 409, {"detail": reason, "warnings": []}


def expire(database: Engine, reservation_id: str) -> None:
    """Moves the reservation to the past, so no test waits for the time to pass."""
    with database.begin() as connection:
        connection.execute(
            update(bed_reservations)
            .where(bed_reservations.c.id == UUID(reservation_id))
            .values(
                reserved_at=func.now() - timedelta(hours=3),
                expires_at=func.now() - timedelta(hours=1),
            )
        )


def saved(api: TestClient, database: Engine) -> dict[str, str]:
    """State of each transfer in the list, and what must always be true in the database."""
    with database.connect() as connection:

        def ids(column: Any, *conditions: Any) -> list[Any]:
            return sorted(connection.scalars(select(column).where(*conditions)))

        is_open = bed_occupancies.c.ended_at.is_(None)
        # Who is admitted is in exactly one bed, and only those beds are occupied.
        assert ids(bed_occupancies.c.admission_id, is_open) == ids(
            admissions.c.id, admissions.c.closed_at.is_(None)
        )
        assert ids(bed_occupancies.c.bed_id, is_open) == ids(beds.c.id, beds.c.state == "occupied")
        # No bed waits for a transfer that ended, or for a patient who left.
        assert (
            connection.scalar(
                select(func.count())
                .select_from(
                    bed_reservations.join(
                        bed_transfers, bed_transfers.c.id == bed_reservations.c.transfer_id
                    )
                )
                .where(bed_reservations.c.ended_at.is_(None), bed_transfers.c.ended_at.isnot(None))
            )
            == 0
        )
        assert (
            connection.scalar(
                select(func.count())
                .select_from(bed_transfers.join(admissions))
                .where(bed_transfers.c.ended_at.is_(None), admissions.c.closed_at.isnot(None))
            )
            == 0
        )
    return {transfer["id"]: transfer["state"] for transfer in api.get(LIST).json()}


def state_of(api: TestClient, bed_id: UUID) -> str:
    """What the map shows."""
    floor = api.get(f"/floors/{FLOOR.id}").json()
    states = {
        bed["id"]: bed["state"]
        for area in floor["departments"]
        for room in area["rooms"]
        for bed in room["beds"]
    }
    found: str = states[str(bed_id)]
    return found


def actions(database: Engine) -> list[str]:
    """Without the admissions, which every test needs."""
    with database.connect() as connection:
        found = connection.scalars(select(audit_events.c.action).order_by(audit_events.c.id))
        return [action.value for action in found if action.value != "patient_admitted"]


def stores_of(connection: Any, audit: AuditLog | None = None) -> Stores:
    return Stores(
        SqlBedStore(connection),
        SqlAdmissionStore(connection),
        SqlReservationStore(connection),
        SqlTransferStore(connection),
        SqlCleaningStore(connection),
        audit or SqlAuditLog(connection),
    )
