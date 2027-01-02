"""What /docs, /redoc and openapi.json say about each answer. Nothing here changes an answer.

The examples are made with the models of the real answers, so they cannot have another format.
"""

from typing import Any, Protocol
from uuid import UUID

from pydantic import BaseModel, TypeAdapter

type Responses = dict[int | str, dict[str, Any]]

JSON = "application/json"


class Problem(BaseModel):
    detail: str


class Refusal(Protocol):
    @property
    def detail(self) -> str: ...


def example_id(number: int) -> UUID:
    """The same number is the same thing in every example."""
    return UUID(f"01970000-0000-7000-8000-{number:012}")


def _as_json(example: object) -> Any:
    """The same format as a real answer, dates included."""
    return TypeAdapter(object).dump_python(example, mode="json")


def answers(example: object, status_code: int = 200) -> Responses:
    content = {JSON: {"example": _as_json(example)}}
    return {status_code: {"content": content}}


def not_found(what: str) -> Responses:
    content = {JSON: {"example": {"detail": "not_found"}}}
    return {404: {"model": Problem, "description": what, "content": content}}


def refuses[R: Refusal](*refusals: tuple[R, str]) -> Responses:
    """Each refusal this operation can give, with what it means."""
    examples = {
        str(refusal.detail): {
            "summary": f"{refusal.detail}: {meaning}",
            "value": _as_json(refusal),
        }
        for refusal, meaning in refusals
    }
    return {
        409: {
            "model": type(refusals[0][0]),
            "description": "Refused by a rule. Nothing was saved",
            "content": {JSON: {"examples": examples}},
        }
    }
