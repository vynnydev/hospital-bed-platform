from alembic import context
from sqlalchemy import Connection

# Each module adds its tables to the metadata when it is imported.
import bed_service.modules.admissions.infrastructure.tables
import bed_service.modules.audit.infrastructure.tables
import bed_service.modules.beds.infrastructure.tables
import bed_service.modules.housekeeping.infrastructure.tables  # noqa: F401
from bed_service.shared.database import get_engine
from bed_service.shared.tables import metadata

if context.is_offline_mode():
    raise SystemExit("Offline migrations are not supported: run them against a database.")


def migrate(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=metadata)
    with context.begin_transaction():
        context.run_migrations()


# The integration tests pass a connection to their own schema.
test_connection = context.config.attributes.get("connection")
if test_connection is not None:
    migrate(test_connection)
else:
    with get_engine().connect() as connection:
        migrate(connection)
