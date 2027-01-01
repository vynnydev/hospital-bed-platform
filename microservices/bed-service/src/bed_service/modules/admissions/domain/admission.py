"""Rules to admit a patient. Written in docs/domain/bed-states.md."""

from collections.abc import Collection
from dataclasses import dataclass
from datetime import date, datetime
from enum import StrEnum
from uuid import UUID

from bed_service.modules.beds.domain.layout import Specialty
from bed_service.modules.beds.domain.placed_bed import PlacedBed


class Gender(StrEnum):
    """As informed by the patient."""

    FEMALE = "female"
    MALE = "male"
    OTHER = "other"
    NOT_INFORMED = "not_informed"


class CompatibilityWarning(StrEnum):
    """The bed may not be suitable. The bed manager can go on, with a justification."""

    ROOM_GENDER = "room_gender"
    DEPARTMENT_SPECIALTY = "department_specialty"


class PatientAlreadyAdmittedError(Exception):
    """The patient has an open admission, or the request was already answered."""


class DifferentHospitalError(Exception):
    """The bed is not in the hospital of the request. No justification changes this."""


class ReservedElsewhereError(Exception):
    """Another bed is reserved for the patient. That reservation is cancelled first."""


class JustificationRequiredError(Exception):
    def __init__(self, warnings: tuple[CompatibilityWarning, ...]) -> None:
        super().__init__(*warnings)
        self.warnings = warnings


@dataclass(frozen=True, slots=True)
class Patient:
    id: UUID
    name: str
    birth_date: date
    gender: Gender


@dataclass(frozen=True, slots=True)
class BedRequest:
    id: UUID
    patient: Patient
    hospital_id: UUID
    needed_specialty: Specialty | None
    requested_at: datetime
    is_open: bool = True

    def ensure_fits(self, bed: PlacedBed) -> None:
        if not self.is_open:
            raise PatientAlreadyAdmittedError
        if self.hospital_id != bed.hospital_id:
            raise DifferentHospitalError


def find_warnings(
    request: BedRequest, bed: PlacedBed, genders_in_room: Collection[Gender]
) -> tuple[CompatibilityWarning, ...]:
    warnings = []
    # Only between female and male: nobody has to justify any other gender.
    opposite = {Gender.FEMALE: Gender.MALE, Gender.MALE: Gender.FEMALE}
    if opposite.get(request.patient.gender) in genders_in_room:
        warnings.append(CompatibilityWarning.ROOM_GENDER)
    needed, offered = request.needed_specialty, bed.department_specialty
    if needed and offered and needed is not offered:
        warnings.append(CompatibilityWarning.DEPARTMENT_SPECIALTY)
    return tuple(warnings)
