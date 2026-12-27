from alembic import context

from bed_service.shared.database import get_engine

# Filled in by the first branch that creates tables.
target_metadata = None

if context.is_offline_mode():
    raise SystemExit("Offline migrations are not supported: run them against a database.")

with get_engine().connect() as connection:
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()
