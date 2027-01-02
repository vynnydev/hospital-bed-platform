"""The contract in openapi.json is current, and each operation explains itself."""

from collections import defaultdict
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from bed_service.main import SUBJECTS, create_app
from bed_service.openapi import contract
from bed_service.shared.database import get_engine

API: dict[str, Any] = create_app().openapi()
SCHEMAS = API["components"]["schemas"]
OPERATIONS: list[tuple[str, str, dict[str, Any]]] = [
    (path, method, operation)
    for path, methods in API["paths"].items()
    for method, operation in methods.items()
]


def for_each(operations: list[tuple[str, str, dict[str, Any]]]) -> pytest.MarkDecorator:
    return pytest.mark.parametrize(
        ("path", "method", "operation"),
        operations,
        ids=[f"{method} {path}" for path, method, _ in operations],
    )


def json_of(answer: dict[str, Any]) -> dict[str, Any]:
    found: dict[str, Any] = answer["content"]["application/json"]
    return found


def schema_of(content: dict[str, Any]) -> dict[str, Any]:
    found: dict[str, Any] = SCHEMAS[content["schema"]["$ref"].rsplit("/", 1)[-1]]
    return found


def test_the_file_is_current() -> None:
    saved = Path(__file__).parents[2] / "openapi.json"

    assert saved.read_text(encoding="utf-8") == contract(), (
        "Run: uv run python -m bed_service.openapi > openapi.json"
    )


@for_each(OPERATIONS)
def test_each_operation_explains_itself(path: str, method: str, operation: dict[str, Any]) -> None:
    default_summary = operation["operationId"].split(f"_{path.split('/')[1]}")[0]

    assert operation["description"]
    assert operation["summary"].lower().replace(" ", "_") != default_summary
    assert set(operation["tags"]) < {subject["name"] for subject in SUBJECTS}
    assert all(parameter["description"] for parameter in operation.get("parameters", []))
    for status, answer in operation["responses"].items():
        # FastAPI writes the 422 by itself.
        if status != "422":
            assert {"example", "examples"} & json_of(answer).keys(), status


@for_each([item for item in OPERATIONS if "requestBody" in item[2]])
def test_the_example_of_each_body_is_accepted(
    path: str, method: str, operation: dict[str, Any]
) -> None:
    app = create_app()
    # Without a database, an accepted body ends in 500. A refused one ends in 422, before it.
    app.dependency_overrides[get_engine] = lambda: None
    client = TestClient(app, raise_server_exceptions=False)
    address = path
    for parameter in operation["parameters"]:
        address = address.replace(
            f"{{{parameter['name']}}}", "01970000-0000-7000-8000-000000000001"
        )

    for example in schema_of(json_of(operation["requestBody"]))["examples"]:
        assert client.request(method, address, json=example).status_code == 500


def test_no_refusal_is_missing_from_the_contract() -> None:
    explained: dict[str, set[str]] = defaultdict(set)
    possible: dict[str, set[str]] = {}
    for _, _, operation in OPERATIONS:
        refused = operation["responses"].get("409")
        if refused is None:
            continue
        detail = schema_of(json_of(refused))["properties"]["detail"]
        if "$ref" in detail:
            name = detail["$ref"].rsplit("/", 1)[-1]
            possible[name] = set(SCHEMAS[name]["enum"])
            explained[name] |= json_of(refused)["examples"].keys()

    assert len(possible) == 6
    assert explained == possible
