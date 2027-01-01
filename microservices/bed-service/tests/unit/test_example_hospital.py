from collections import Counter

from bed_service.modules.beds.application.example_hospital import build_example_hospital
from bed_service.modules.beds.domain.layout import BedKind, Department, Hospital


def departments_of(hospital: Hospital) -> list[Department]:
    return [department for floor in hospital.floors for department in floor.departments]


def test_the_hospital_is_always_the_same() -> None:
    first = build_example_hospital()
    second = build_example_hospital()

    assert first == second


def test_a_known_id_does_not_change_between_versions() -> None:
    assert str(build_example_hospital().id) == "a5f60a5a-ebe8-52b0-9a25-28ae1b2d59cd"


def test_ids_do_not_repeat() -> None:
    hospital = build_example_hospital()
    departments = departments_of(hospital)
    rooms = [room for department in departments for room in department.rooms]
    beds = [bed for room in rooms for bed in room.beds]
    ids = [
        hospital.id,
        *(floor.id for floor in hospital.floors),
        *(department.id for department in departments),
        *(room.id for room in rooms),
        *(bed.id for bed in beds),
    ]

    assert len(set(ids)) == len(ids)


def test_the_hospital_has_every_kind_of_bed() -> None:
    kinds = Counter(
        bed.kind
        for department in departments_of(build_example_hospital())
        for room in department.rooms
        for bed in room.beds
    )

    assert kinds == {BedKind.OBSERVATION: 12, BedKind.INPATIENT: 54, BedKind.EXTRA: 1}


def test_room_numbers_do_not_repeat() -> None:
    names = [
        room.name
        for department in departments_of(build_example_hospital())
        for room in department.rooms
    ]

    assert len(set(names)) == len(names)
