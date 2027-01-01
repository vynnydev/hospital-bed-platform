import pytest
from fastapi.testclient import TestClient

from bed_service.main import create_app
from bed_service.shared.database import is_database_ready


def client_with_database(ready: bool) -> TestClient:
    app = create_app()
    app.dependency_overrides[is_database_ready] = lambda: ready
    return TestClient(app)


def test_api_is_live_even_when_the_database_is_down() -> None:
    response = client_with_database(ready=False).get("/health/live")

    assert response.status_code == 200


@pytest.mark.parametrize(
    ("database_ready", "status_code", "body"),
    [(True, 200, {"status": "ok"}), (False, 503, {"status": "unavailable"})],
)
def test_api_is_ready_only_when_the_database_answers(
    database_ready: bool, status_code: int, body: dict[str, str]
) -> None:
    response = client_with_database(database_ready).get("/health/ready")

    assert response.status_code == status_code
    assert response.json() == body
