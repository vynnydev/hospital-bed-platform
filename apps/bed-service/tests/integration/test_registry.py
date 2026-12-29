from concurrent.futures import ThreadPoolExecutor
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, event, func, select, text
from sqlalchemy.exc import IntegrityError

from bed_service.modules.beds.application.example_hospital import build_example_hospital
from bed_service.modules.beds.domain.layout import Hospital
from bed_service.modules.beds.infrastructure.registry import add_hospital, find_floor
from bed_service.modules.beds.infrastructure.tables import beds
from bed_service.seed import seed

pytestmark = pytest.mark.integration


@pytest.fixture
def hospital_id(engine: Engine) -> str:
    hospital = Hospital(uuid4(), "Hospital de teste")
    with engine.begin() as connection:
        add_hospital(connection, hospital)
    return str(hospital.id)


def create(client: TestClient, path: str, **body: Any) -> str:
    response = client.post(path, json=body)
    assert response.status_code == 201, response.text
    return str(response.json()["id"])


def test_a_new_floor_comes_back_complete_and_in_map_order(
    client: TestClient, hospital_id: str
) -> None:
    floor = create(client, f"/hospitals/{hospital_id}/floors", name="Térreo", level=0)
    ward = create(client, f"/floors/{floor}/departments", name="Enfermaria", position=2)
    icu = create(client, f"/floors/{floor}/departments", name="UTI", position=1)
    right = create(
        client, f"/departments/{ward}/rooms", name="2", corridor_side="right", position=1
    )
    left = create(client, f"/departments/{ward}/rooms", name="1", corridor_side="left", position=1)
    extra = create(client, f"/rooms/{left}/beds", name="B", kind="extra", position=2)
    bed = create(client, f"/rooms/{left}/beds", name=" A ", position=1)

    assert client.get(f"/floors/{floor}").json() == {
        "id": floor,
        "name": "Térreo",
        "level": 0,
        "departments": [
            {"id": icu, "name": "UTI", "position": 1, "rooms": [], "specialty": None},
            {
                "id": ward,
                "name": "Enfermaria",
                "position": 2,
                "rooms": [
                    {
                        "id": left,
                        "name": "1",
                        "corridor_side": "left",
                        "position": 1,
                        "beds": [
                            {
                                "id": bed,
                                "name": "A",
                                "kind": "inpatient",
                                "position": 1,
                                "state": "available",
                            },
                            {
                                "id": extra,
                                "name": "B",
                                "kind": "extra",
                                "position": 2,
                                "state": "available",
                            },
                        ],
                    },
                    {
                        "id": right,
                        "name": "2",
                        "corridor_side": "right",
                        "position": 1,
                        "beds": [],
                    },
                ],
                "specialty": None,
            },
        ],
    }


def test_the_example_hospital_is_read_back_equal(client: TestClient, engine: Engine) -> None:
    expected = build_example_hospital()

    with engine.begin() as connection:
        add_hospital(connection, expected)

    with engine.connect() as connection:
        saved = [find_floor(connection, floor.id) for floor in expected.floors]
    by_side = [
        sorted(d.rooms, key=lambda room: (room.corridor_side, room.position))
        for floor in expected.floors
        for d in floor.departments
    ]
    assert [list(d.rooms) for floor in saved if floor for d in floor.departments] == by_side
    assert [
        (hospital["name"], [floor["name"] for floor in hospital["floors"]])
        for hospital in client.get("/hospitals").json()
    ] == [("Hospital Modelo", ["1º andar", "2º andar", "3º andar"])]


def test_a_floor_takes_four_queries_whatever_its_size(engine: Engine) -> None:
    seed(engine)
    statements: list[str] = []
    event.listen(engine, "before_cursor_execute", lambda *args: statements.append(args[2]))

    with engine.connect() as connection:
        find_floor(connection, build_example_hospital().floors[1].id)

    assert len(statements) == 4


@pytest.mark.parametrize(
    "repeated",
    [
        {"name": "A", "position": 2},
        {"name": "B", "position": 1},
    ],
)
def test_a_repeated_name_or_position_is_refused(
    client: TestClient, engine: Engine, repeated: dict[str, Any]
) -> None:
    seed(engine)
    room = build_example_hospital().floors[1].departments[0].rooms[0]

    response = client.post(f"/rooms/{room.id}/beds", json=repeated)

    assert (response.status_code, response.json()) == (409, {"detail": "already_registered"})


def test_simultaneous_requests_for_the_same_bed_name_create_one(
    client: TestClient, engine: Engine
) -> None:
    seed(engine)
    room = build_example_hospital().floors[1].departments[0].rooms[0]

    def add(_attempt: int) -> int:
        body = {"name": "B", "position": 2}
        return client.post(f"/rooms/{room.id}/beds", json=body).status_code

    with ThreadPoolExecutor(5) as pool:
        codes = sorted(pool.map(add, range(5)))

    assert codes == [201, 409, 409, 409, 409]
    with engine.connect() as connection:
        saved = connection.scalar(
            select(func.count()).select_from(beds).where(beds.c.room_id == room.id)
        )
    assert saved == 2


@pytest.mark.parametrize(
    ("path", "body"),
    [
        ("/hospitals/{id}/floors", {"name": "1º andar", "level": 1}),
        ("/floors/{id}/departments", {"name": "UTI", "position": 1}),
        ("/departments/{id}/rooms", {"name": "1", "corridor_side": "left", "position": 1}),
        ("/rooms/{id}/beds", {"name": "A", "position": 1}),
    ],
)
def test_a_place_needs_an_existing_parent(
    client: TestClient, path: str, body: dict[str, Any]
) -> None:
    response = client.post(path.format(id=uuid4()), json=body)

    assert (response.status_code, response.json()) == (404, {"detail": "not_found"})


def test_an_unknown_floor_is_not_found(client: TestClient) -> None:
    assert client.get(f"/floors/{uuid4()}").status_code == 404


@pytest.mark.parametrize(
    "change", ["state = 'broken'", "kind = 'sofa'", "position = 0", "name = NULL"]
)
def test_the_database_refuses_invalid_beds(engine: Engine, change: str) -> None:
    seed(engine)

    with pytest.raises(IntegrityError), engine.begin() as connection:
        connection.execute(text(f"UPDATE beds SET {change}"))
