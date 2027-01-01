from pathlib import Path

import pytest
from layer_rules import find_violations

SOURCE_ROOT = Path(__file__).resolve().parents[2] / "src"


def write_module(root: Path, layer: str, code: str) -> None:
    file = root / "bed_service" / "modules" / "beds" / layer / "example.py"
    file.parent.mkdir(parents=True)
    file.write_text(code, encoding="utf-8")


def test_domain_and_application_do_not_depend_on_outer_layers() -> None:
    assert find_violations(SOURCE_ROOT) == []


@pytest.mark.parametrize(
    ("layer", "code"),
    [
        ("domain", "import fastapi"),
        ("domain", "from sqlalchemy import text"),
        ("domain", "import boto3"),
        ("domain", "from bed_service.shared.database import get_engine"),
        ("domain", "from bed_service.modules.beds.application import admit"),
        ("domain", "from ..infrastructure import tables"),
        ("domain", "def lazy():\n    import psycopg"),
        ("application", "from fastapi import Depends"),
        ("application", "from bed_service.modules.beds.infrastructure import tables"),
    ],
)
def test_forbidden_imports_are_reported(tmp_path: Path, layer: str, code: str) -> None:
    write_module(tmp_path, layer, code)

    assert len(find_violations(tmp_path)) == 1


@pytest.mark.parametrize(
    ("layer", "code"),
    [
        ("domain", "from dataclasses import dataclass"),
        ("domain", "from . import bed"),
        ("application", "from bed_service.modules.beds.domain.bed import Bed"),
        ("application", "from bed_service.modules.audit.application import record"),
        ("infrastructure", "import sqlalchemy"),
    ],
)
def test_allowed_imports_are_accepted(tmp_path: Path, layer: str, code: str) -> None:
    write_module(tmp_path, layer, code)

    assert find_violations(tmp_path) == []
