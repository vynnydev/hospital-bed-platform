from collections.abc import Iterator
from pathlib import Path
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, NullPool, create_engine, text
from support import HOSPITAL

from bed_service.main import create_app
from bed_service.modules.beds.infrastructure.registry import add_hospital
from bed_service.shared.database import get_engine

ALEMBIC_INI = Path(__file__).resolve().parents[2] / "alembic.ini"


def run_migrations(engine: Engine, revision: str) -> None:
    config = Config(ALEMBIC_INI)
    with engine.connect() as connection:
        config.attributes["connection"] = connection
        (command.downgrade if revision in ("base", "-1") else command.upgrade)(config, revision)


def schema_version(engine: Engine) -> str | None:
    with engine.connect() as connection:
        version: str | None = connection.scalar(text("SELECT version_num FROM alembic_version"))
    return version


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


@pytest.fixture
def database(engine: Engine) -> Iterator[Engine]:
    """The example hospital, empty. Each transaction opens its own connection."""
    with engine.begin() as connection:
        add_hospital(connection, HOSPITAL)
    own_connections = create_engine(
        engine.url, poolclass=NullPool, hide_parameters=True, connect_args=_connect_args(engine)
    )
    yield own_connections
    own_connections.dispose()


def _connect_args(engine: Engine) -> dict[str, str | int]:
    with engine.connect() as connection:
        # The limit turns a connection that never opens into a failure, not an endless wait.
        return {
            "connect_timeout": 10,
            "options": f"-csearch_path={connection.scalar(text('SHOW search_path'))}",
        }


@pytest.fixture
def api(database: Engine) -> TestClient:
    app = create_app()
    app.dependency_overrides[get_engine] = lambda: database
    return TestClient(app)
