import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from conftest import run_migrations
from sqlalchemy import CheckConstraint, Engine, inspect

from bed_service.shared.tables import metadata

pytestmark = pytest.mark.integration


def test_migrations_create_the_same_tables_as_the_code(engine: Engine) -> None:
    with engine.connect() as connection:
        assert compare_metadata(MigrationContext.configure(connection), metadata) == []


def test_migrations_create_the_same_checks_as_the_code(engine: Engine) -> None:
    """Alembic does not compare CHECK constraints, so their names are compared here."""
    in_database = {
        check["name"]
        for table in metadata.tables
        for check in inspect(engine).get_check_constraints(table)
    }
    in_code = {
        constraint.name
        for table in metadata.tables.values()
        for constraint in table.constraints
        if isinstance(constraint, CheckConstraint)
    }

    assert in_database == in_code


def test_migrations_can_be_undone(engine: Engine) -> None:
    run_migrations(engine, "base")

    assert inspect(engine).get_table_names() == ["alembic_version"]
