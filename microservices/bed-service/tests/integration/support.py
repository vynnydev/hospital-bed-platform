"""What more than one integration test needs."""

from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime
from threading import Barrier
from typing import Any
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import Engine

from bed_service.modules.admissions.domain.admission import BedRequest, Gender, Patient
from bed_service.modules.admissions.infrastructure.admission_store import SqlAdmissionStore
from bed_service.modules.beds.application.example_hospital import build_example_hospital
from bed_service.modules.beds.domain.layout import Specialty

HOSPITAL = build_example_hospital()
BED = HOSPITAL.floors[1].departments[0].rooms[0].beds[0].id
NAME = "Paciente Fictício de Teste"
NOW = datetime(2026, 12, 29, 12, tzinfo=UTC)


def ask_for_bed(
    database: Engine,
    gender: Gender = Gender.NOT_INFORMED,
    specialty: Specialty | None = None,
    hospital_id: UUID = HOSPITAL.id,
) -> UUID:
    patient = Patient(uuid4(), NAME, date(1980, 5, 17), gender)
    request = BedRequest(uuid4(), patient, hospital_id, specialty, NOW)
    with database.begin() as connection:
        SqlAdmissionStore(connection).add_request(request)
    return request.id


def admit(api: TestClient, bed_id: UUID, request_id: UUID, **body: Any) -> tuple[int, Any]:
    response = api.post(
        f"/beds/{bed_id}/admissions", json={"bed_request_id": str(request_id), **body}
    )
    return response.status_code, response.json()


def together[T](attempts: list[Callable[[], T]]) -> list[T]:
    """Runs all the attempts at the same time: nobody starts before everybody is ready."""
    ready = Barrier(len(attempts))

    def run(attempt: Callable[[], T]) -> T:
        ready.wait(timeout=30)
        return attempt()

    with ThreadPoolExecutor(len(attempts)) as pool:
        return list(pool.map(run, attempts))


def block(api: TestClient, bed_id: UUID = BED, **body: Any) -> tuple[int, Any]:
    response = api.post(f"/beds/{bed_id}/block", json={"reason": "maintenance", **body})
    return response.status_code, response.json()


def unblock(api: TestClient, bed_id: UUID = BED) -> tuple[int, Any]:
    response = api.post(f"/beds/{bed_id}/unblock", json={})
    return response.status_code, response.json()
