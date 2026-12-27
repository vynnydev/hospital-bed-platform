from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from bed_service.main import create_app
from bed_service.shared.database import get_engine

VALID = {"name": "A", "kind": "inpatient", "position": 1}


@pytest.mark.parametrize(
    "change",
    [
        {"name": ""},
        {"name": "   "},
        {"name": "A\x00"},
        {"name": "A" * 61},
        {"kind": "sofa"},
        {"position": 0},
        {"position": 1000},
        {"state": "occupied"},
    ],
)
def test_invalid_beds_are_refused(change: dict[str, Any]) -> None:
    app = create_app()
    app.dependency_overrides[get_engine] = lambda: None

    response = TestClient(app).post(f"/rooms/{uuid4()}/beds", json=VALID | change)

    assert response.status_code == 422
