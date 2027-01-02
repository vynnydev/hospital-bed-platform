"""Fictional patients of the example hospital. Same names, beds and ids every time."""

from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from itertools import count, product
from uuid import UUID, uuid5

from bed_service.modules.admissions.domain.admission import BedRequest, Gender, Patient
from bed_service.modules.beds.domain.layout import Hospital, Specialty
from bed_service.modules.housekeeping.domain.cleaning import CleaningStep

_NAMESPACE = UUID("0f5b7a0e-3d0b-4a53-8a3e-5f0c1c9a7d21")

# The surnames say that nobody here is real.
_SURNAMES = ("Exemplo", "Fictício", "Modelo")
_FIRST_NAMES = {
    Gender.FEMALE: [
        "Ana",
        "Beatriz",
        "Clara",
        "Diana",
        "Elisa",
        "Fernanda",
        "Gabriela",
        "Helena",
        "Iara",
        "Júlia",
    ],
    Gender.MALE: [
        "André",
        "Bruno",
        "Caio",
        "Daniel",
        "Eduardo",
        "Fábio",
        "Gustavo",
        "Heitor",
        "Igor",
        "João",
    ],
    Gender.OTHER: ["Ariel"],
    Gender.NOT_INFORMED: ["Noah"],
}
_WAITING = (
    (Gender.FEMALE, Specialty.INTENSIVE_CARE),
    (Gender.MALE, Specialty.INTERNAL_MEDICINE),
    (Gender.FEMALE, Specialty.SURGERY),
    (Gender.OTHER, Specialty.INTERNAL_MEDICINE),
    (Gender.MALE, Specialty.PEDIATRICS),
    (Gender.NOT_INFORMED, None),
    (Gender.FEMALE, Specialty.INTERNAL_MEDICINE),
    (Gender.MALE, Specialty.SURGERY),
)


@dataclass(frozen=True, slots=True)
class ExampleStep:
    step: CleaningStep
    at: datetime
    note: str | None = None


@dataclass(frozen=True, slots=True)
class ExampleDeparture:
    """Why there are beds to clean."""

    admitted_at: datetime
    left_at: datetime
    steps: tuple[ExampleStep, ...]


# Room, minutes since the patient left, and the steps of the cleaning, also in minutes ago.
# Only rooms that nobody else uses, and a gender that still has names.
_LEFT: tuple[tuple[str, int, tuple[tuple[CleaningStep, int, str | None], ...]], ...] = (
    (
        "104",
        95,
        (
            (CleaningStep.START, 60, None),
            (CleaningStep.FINISH, 35, None),
            (CleaningStep.REJECT, 10, "Piso ainda molhado perto da janela"),
        ),
    ),
    ("206", 70, ()),
    ("304", 25, ()),
    ("214", 50, ((CleaningStep.START, 20, None),)),
    ("308", 40, ((CleaningStep.START, 5, None),)),
    ("314", 80, ((CleaningStep.START, 55, None), (CleaningStep.FINISH, 15, None))),
)


@dataclass(frozen=True, slots=True)
class ExamplePatient:
    request: BedRequest
    # None: still waiting for a bed.
    bed_id: UUID | None = None
    # None: still in the bed.
    departure: ExampleDeparture | None = None


def build_example_patients(hospital: Hospital, now: datetime) -> tuple[ExamplePatient, ...]:
    """Fills part of the beds and always leaves patients waiting. Times are relative to `now`."""
    people = {gender: _names(gender) for gender in Gender}
    numbers = count(1)

    def ask(gender: Gender, specialty: Specialty | None, hours_ago: int) -> BedRequest:
        name, number = next(people[gender]), next(numbers)
        first_year = 2015 if specialty is Specialty.PEDIATRICS else 1945
        years = 10 if specialty is Specialty.PEDIATRICS else 60
        birth_date = date(first_year + number * 7 % years, number % 12 + 1, number % 28 + 1)
        return BedRequest(
            id=uuid5(_NAMESPACE, f"request/{number}"),
            patient=Patient(uuid5(_NAMESPACE, f"patient/{number}"), name, birth_date, gender),
            hospital_id=hospital.id,
            needed_specialty=specialty,
            requested_at=now - timedelta(hours=hours_ago),
        )

    rooms = [
        (room, department.specialty)
        for floor in hospital.floors
        for department in floor.departments
        for room in department.rooms
    ]
    admitted = [
        # One gender in each room, so no admission needs a justification.
        ExamplePatient(ask(list(Gender)[index % 2], specialty, hours_ago=72 - index), bed.id)
        for index, (room, specialty) in enumerate(rooms)
        for bed in room.beds[: _patients_in_room(index)]
    ]
    waiting = [
        ExamplePatient(ask(gender, specialty, hours_ago=len(_WAITING) - index))
        for index, (gender, specialty) in enumerate(_WAITING)
    ]
    by_name = {room.name: (room, specialty) for room, specialty in rooms}
    # Last, so the patients above keep the name and the id they always had.
    left = [
        ExamplePatient(
            ask(Gender.MALE, by_name[name][1], hours_ago=60),
            by_name[name][0].beds[0].id,
            ExampleDeparture(
                admitted_at=now - timedelta(hours=50),
                left_at=now - timedelta(minutes=left_ago),
                steps=tuple(
                    ExampleStep(step, now - timedelta(minutes=ago), note)
                    for step, ago, note in steps
                ),
            ),
        )
        for name, left_ago, steps in _LEFT
    ]
    return (*admitted, *waiting, *left)


def _patients_in_room(index: int) -> int:
    """Full, half full and empty rooms in every department."""
    return (2, 1, 1, 0)[index % 4]


def _names(gender: Gender) -> Iterator[str]:
    return (f"{name} {surname}" for surname, name in product(_SURNAMES, _FIRST_NAMES[gender]))
