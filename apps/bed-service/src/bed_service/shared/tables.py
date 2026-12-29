from enum import StrEnum

from sqlalchemy import Enum, MetaData

# Fixed names, so migrations can refer to each constraint.
metadata = MetaData(
    naming_convention={
        "pk": "pk_%(table_name)s",
        "fk": "fk_%(table_name)s_%(column_0_name)s",
        "uq": "uq_%(table_name)s_%(column_0_N_name)s",
        "ix": "ix_%(table_name)s_%(column_0_name)s",
        "ck": "ck_%(table_name)s_%(constraint_name)s",
    }
)


def enum_column(values: type[StrEnum], name: str) -> Enum:
    """Text with a CHECK: a new value needs a migration, but not a new database type."""
    return Enum(
        values,
        name=name,
        native_enum=False,
        create_constraint=True,
        length=20,
        values_callable=lambda members: [member.value for member in members],
    )
