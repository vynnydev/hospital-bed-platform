"""Prints the contract of the REST API: python -m bed_service.openapi > openapi.json"""

import json

from bed_service.main import app


def contract() -> str:
    return json.dumps(app.openapi(), ensure_ascii=False, indent=2) + "\n"


if __name__ == "__main__":
    print(contract(), end="")
