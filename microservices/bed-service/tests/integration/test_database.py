import pytest
from fastapi.testclient import TestClient

from bed_service.main import create_app

pytestmark = pytest.mark.integration


def test_api_is_ready_with_a_real_database() -> None:
    response = TestClient(create_app()).get("/health/ready")

    assert response.status_code == 200
