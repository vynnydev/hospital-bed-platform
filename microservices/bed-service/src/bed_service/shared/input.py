from typing import Annotated
from uuid import UUID

from fastapi import Path
from pydantic import StringConstraints

# PostgreSQL does not store the null character.
FreeText = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=500, pattern=r"^[^\x00]*$")
]

BedId = Annotated[UUID, Path(description="From `GET /floors/{floor_id}`.")]
HospitalId = Annotated[UUID, Path(description="From `GET /hospitals`.")]
