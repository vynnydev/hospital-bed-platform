"""Builds the fictional hospital used in development. Same input, same result, same ids."""

from uuid import UUID, uuid5

from bed_service.modules.beds.domain.layout import (
    Bed,
    BedKind,
    CorridorSide,
    Department,
    Floor,
    Hospital,
    Room,
    Specialty,
)

_NAMESPACE = UUID("6f0c8a52-6f0e-4c39-9c55-0b1f4f6f2d10")

# Floor: departments, each with the first room number, rooms, beds in each room, kind and specialty.
_LAYOUT: dict[int, list[tuple[str, int, int, int, BedKind, Specialty | None]]] = {
    1: [("Observação", 101, 6, 2, BedKind.OBSERVATION, None)],
    2: [
        ("UTI", 201, 10, 1, BedKind.INPATIENT, Specialty.INTENSIVE_CARE),
        ("Enfermaria clínica", 211, 8, 2, BedKind.INPATIENT, Specialty.INTERNAL_MEDICINE),
    ],
    3: [
        ("Enfermaria cirúrgica", 301, 8, 2, BedKind.INPATIENT, Specialty.SURGERY),
        ("Pediatria", 311, 6, 2, BedKind.INPATIENT, Specialty.PEDIATRICS),
    ],
}
# One extra bed, in the last room of the clinical ward.
_EXTRA_BED_ROOM = "218"


def build_example_hospital() -> Hospital:
    return Hospital(
        id=_id("hospital"),
        name="Hospital Modelo",
        floors=tuple(
            Floor(
                id=_id(f"floor/{level}"),
                name=f"{level}º andar",
                level=level,
                departments=tuple(
                    Department(
                        id=_id(f"department/{first_room}"),
                        name=name,
                        position=position,
                        rooms=_rooms(first_room, rooms, beds, kind),
                        specialty=specialty,
                    )
                    for position, (name, first_room, rooms, beds, kind, specialty) in enumerate(
                        departments, start=1
                    )
                ),
            )
            for level, departments in _LAYOUT.items()
        ),
    )


def _rooms(first: int, count: int, beds: int, kind: BedKind) -> tuple[Room, ...]:
    """Odd numbers on the left of the corridor, even numbers on the right."""
    return tuple(
        Room(
            id=_id(f"room/{first + index}"),
            name=str(first + index),
            corridor_side=CorridorSide.RIGHT if index % 2 else CorridorSide.LEFT,
            position=index // 2 + 1,
            beds=_beds(str(first + index), beds, kind),
        )
        for index in range(count)
    )


def _beds(room: str, count: int, kind: BedKind) -> tuple[Bed, ...]:
    kinds = [kind] * count + ([BedKind.EXTRA] if room == _EXTRA_BED_ROOM else [])
    return tuple(
        Bed(id=_id(f"bed/{room}/{name}"), name=name, kind=bed_kind, position=position)
        for position, (name, bed_kind) in enumerate(zip("ABC", kinds, strict=False), start=1)
    )


def _id(path: str) -> UUID:
    return uuid5(_NAMESPACE, path)
