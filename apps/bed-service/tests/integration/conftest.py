from collections.abc import Iterator
from pathlib import Path
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine, text

from bed_service.main import create_app
from bed_service.shared.database import get_engine

ALEMBIC_INI = Path(__file__).resolve().parents[2] / "alembic.ini"


def run_migrations(engine: Engine, revision: str) -> None:
    config = Config(ALEMBIC_INI)
    with engine.connect() as connection:
        config.attributes["connection"] = connection
        (command.downgrade if revision == "base" else command.upgrade)(config, revision)


@pytest.fixture
def engine() -> Iterator[Engine]:
    """An empty, migrated schema for each test. The data of the developer is never touched."""
    schema = f"test_{uuid4().hex}"
    with get_engine().begin() as connection:
        connection.execute(text(f"CREATE SCHEMA {schema}"))
    test_engine = create_engine(
        get_engine().url, connect_args={"options": f"-csearch_path={schema}"}
    )
    try:
        run_migrations(test_engine, "head")
        yield test_engine
    finally:
        test_engine.dispose()
        with get_engine().begin() as connection:
            connection.execute(text(f"DROP SCHEMA {schema} CASCADE"))


@pytest.fixture
def client(engine: Engine) -> TestClient:
    app = create_app()
    app.dependency_overrides[get_engine] = lambda: engine
    return TestClient(app)
