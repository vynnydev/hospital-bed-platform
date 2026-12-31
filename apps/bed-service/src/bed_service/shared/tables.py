from enum import StrEnum

from sqlalchemy import Column, Enum, Index, MetaData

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


def one_open(name: str, column: Column[object], end: Column[object]) -> Index:
    """The final guarantee: the database refuses a second open row, whatever the code does."""
    return Index(name, column, unique=True, postgresql_where=end.is_(None))
