from datetime import UTC, date, datetime
from uuid import uuid4

import pytest

from bed_service.modules.admissions.domain.admission import (
    BedRequest,
    CompatibilityWarning,
    Gender,
    Patient,
    find_warnings,
)
from bed_service.modules.beds.domain.layout import BedState, Specialty
from bed_service.modules.beds.domain.placed_bed import PlacedBed

HOSPITAL_ID = uuid4()


def warnings(
    gender: Gender = Gender.NOT_INFORMED,
    in_room: tuple[Gender, ...] = (),
    needed: Specialty | None = None,
    offered: Specialty | None = None,
) -> tuple[CompatibilityWarning, ...]:
    patient = Patient(uuid4(), "Paciente Fictício", date(1980, 5, 17), gender)
    now = datetime(2026, 12, 29, tzinfo=UTC)
    request = BedRequest(uuid4(), patient, HOSPITAL_ID, needed, now)
    bed = PlacedBed(uuid4(), BedState.AVAILABLE, HOSPITAL_ID, offered, (), now)
    return find_warnings(request, bed, in_room)


@pytest.mark.parametrize("gender", Gender)
@pytest.mark.parametrize("other", Gender)
def test_the_room_warning_is_only_between_female_and_male(gender: Gender, other: Gender) -> None:
    expected = {gender, other} == {Gender.FEMALE, Gender.MALE}

    assert (CompatibilityWarning.ROOM_GENDER in warnings(gender, (other,))) is expected


@pytest.mark.parametrize("gender", Gender)
def test_an_empty_room_has_no_warning(gender: Gender) -> None:
    assert warnings(gender) == ()


@pytest.mark.parametrize(
    ("needed", "offered", "expected"),
    [
        (Specialty.SURGERY, Specialty.PEDIATRICS, (CompatibilityWarning.DEPARTMENT_SPECIALTY,)),
        (Specialty.SURGERY, Specialty.SURGERY, ()),
        (Specialty.SURGERY, None, ()),
        (None, Specialty.SURGERY, ()),
    ],
)
def test_the_specialty_warning_needs_both_sides(
    needed: Specialty | None,
    offered: Specialty | None,
    expected: tuple[CompatibilityWarning, ...],
) -> None:
    assert warnings(needed=needed, offered=offered) == expected
