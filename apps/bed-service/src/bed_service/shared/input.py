from typing import Annotated

from pydantic import StringConstraints

# PostgreSQL does not store the null character.
FreeText = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=500, pattern=r"^[^\x00]*$")
]
