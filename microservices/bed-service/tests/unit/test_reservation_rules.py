"""How a bed is held for a patient, with everything in memory."""

from collections.abc import Callable, Collection
from dataclasses import replace
from datetime import date, datetime, timedelta
from uuid import UUID, uuid4

import pytest
from in_memory import HOSPITAL_ID, NOW, Beds, Hospital, Reservations, Tasks

from bed_service.modules.admissions.application.admit_patient import (
    AdmitPatient,
    NotFoundError,
    admit_patient,
    preview_warnings,
)
from bed_service.modules.admissions.application.reserve_bed import (
    ReserveBed,
    cancel_reservation,
    reserve_bed,
)
from bed_service.modules.admissions.domain.admission import (
    BedRequest,
    DifferentHospitalError,
    Gender,
    Patient,
    PatientAlreadyAdmittedError,
    ReservedElsewhereError,
)
from bed_service.modules.audit.application.audit_log import DEMO_BED_MANAGER
from bed_service.modules.beds.application.block_bed import block_bed
from bed_service.modules.beds.domain.bed_block import (
    BedBlock,
    BlockReason,
    BlockRefusal,
    BlockRefusedError,
)
from bed_service.modules.beds.domain.layout import BedState
from bed_service.modules.beds.domain.placed_bed import BedNotAvailableError
from bed_service.modules.beds.domain.reservation import (
    Reservation,
    ReservationRefusal,
    ReservationRefusedError,
    current_state,
)

TWO_HOURS = timedelta(hours=2)
AN_INSTANT = timedelta(microseconds=1)
REASON = "Chegada prevista para as 10h"


class Ward:
    """Two available beds and two patients who wait."""

    def __init__(self) -> None:
        self.hospital = Hospital(BedState.AVAILABLE, BedState.AVAILABLE)
        self.bed, self.other_bed = self.hospital.beds
        self.requests: dict[UUID, BedRequest] = {}
        self.admitted: set[UUID] = set()
        self.ana, self.davi = self.ask(), self.ask()

    def ask(self, hospital_id: UUID = HOSPITAL_ID) -> UUID:
        patient = Patient(uuid4(), "Paciente Fictício", date(1980, 5, 17), Gender.NOT_INFORMED)
        request = BedRequest(uuid4(), patient, hospital_id, None, NOW)
        self.requests[request.id] = request
        return request.id

    def find_request(self, request_id: UUID) -> BedRequest | None:
        return self.requests.get(request_id)

    lock_request = find_request

    def has_open_admission(self, patient_id: UUID) -> bool:
        return patient_id in self.admitted

    def genders_in(self, bed_ids: Collection[UUID]) -> set[Gender]:
        return set()

    def open_admission(self, request: BedRequest, bed_id: UUID, at: datetime) -> UUID:
        self.requests[request.id] = replace(request, is_open=False)
        self.admitted.add(request.patient.id)
        return uuid4()

    def state(self, bed_id: UUID) -> BedState:
        return self.hospital.find_bed(bed_id).state

    @property
    def actions(self) -> list[str]:
        return [event.action.value for event in self.hospital.events]

    def reserve(
        self, bed: UUID, request: UUID, reason: str | None = REASON, minutes: int | None = None
    ) -> Reservation:
        return reserve_bed(
            ReserveBed(bed, request, DEMO_BED_MANAGER, reason, minutes),
            Beds(self.hospital),
            self,
            Reservations(self.hospital),
            self.hospital,
        )

    def cancel(self, reservation_id: UUID, reason: str | None = "Mudou de plano") -> None:
        cancel_reservation(
            reservation_id,
            reason,
            DEMO_BED_MANAGER,
            Beds(self.hospital),
            Reservations(self.hospital),
            self.hospital,
        )

    def admit(self, bed: UUID, request: UUID) -> None:
        admit_patient(
            AdmitPatient(bed, request, DEMO_BED_MANAGER, self.hospital.now),
            Beds(self.hospital),
            self,
            Reservations(self.hospital),
            self.hospital,
        )

    def check(self, bed: UUID, request: UUID) -> None:
        hospital = self.hospital
        assert preview_warnings(bed, request, Beds(hospital), self, Reservations(hospital)) == ()

    def block(self, bed: UUID) -> None:
        block_bed(
            bed,
            BedBlock(BlockReason.MAINTENANCE),
            DEMO_BED_MANAGER,
            self.hospital.now,
            Beds(self.hospital),
            self.hospital,
            Tasks(self.hospital),
            Reservations(self.hospital),
            self.hospital,
        )


def refusal(action: Callable[[], object]) -> ReservationRefusal:
    with pytest.raises(ReservationRefusedError) as error:
        action()
    return error.value.refusal


@pytest.mark.parametrize("saved", BedState)
def test_only_an_available_bed_becomes_reserved(saved: BedState) -> None:
    later = NOW + AN_INSTANT
    expected = BedState.RESERVED if saved is BedState.AVAILABLE else saved

    assert current_state(saved, later, None, NOW) is expected
    assert current_state(saved, None, None, NOW) is saved
    # At the exact time, it is already over.
    assert current_state(saved, NOW, None, NOW) is saved
    # Unless the patient is already on the way.
    assert current_state(saved, NOW, NOW, NOW) is expected


def test_the_reserved_bed_receives_only_its_patient() -> None:
    ward = Ward()
    reservation = ward.reserve(ward.bed, ward.ana)
    assert ward.state(ward.bed) is BedState.RESERVED
    assert ward.hospital.beds[ward.bed] is BedState.AVAILABLE

    for action in (ward.check, ward.admit):
        with pytest.raises(BedNotAvailableError):
            action(ward.bed, ward.davi)
    ward.check(ward.bed, ward.ana)
    ward.admit(ward.bed, ward.ana)

    assert ward.state(ward.bed) is BedState.OCCUPIED
    ended = ward.hospital.reservations[reservation.id]
    assert (ended.outcome, ended.ended_at) == ("fulfilled", NOW)
    reserved, admitted = ward.hospital.events
    assert (reserved.action, reserved.actor.role, reserved.admission_id) == (
        "bed_reserved",
        "bed_manager",
        None,
    )
    assert reserved.details == {
        "reservation_id": str(reservation.id),
        "bed_request_id": str(ward.ana),
        "reason": REASON,
        "expires_at": (NOW + TWO_HOURS).isoformat(),
    }
    assert admitted.details == {"reservation_id": str(reservation.id)}


def test_a_cancelled_reservation_frees_the_bed_without_cleaning() -> None:
    ward = Ward()
    reservation = ward.reserve(ward.bed, ward.ana)
    assert refusal(lambda: ward.cancel(reservation.id, None)) is ReservationRefusal.REASON_REQUIRED

    ward.cancel(reservation.id)

    assert ward.state(ward.bed) is BedState.AVAILABLE
    assert ward.hospital.tasks == {}
    assert ward.hospital.events[-1].details == {
        "reservation_id": str(reservation.id),
        "reason": "Mudou de plano",
    }
    assert refusal(lambda: ward.cancel(reservation.id)) is ReservationRefusal.RESERVATION_ENDED
    ward.reserve(ward.bed, ward.davi)
    # The old screen does not cancel the reservation of another patient.
    assert refusal(lambda: ward.cancel(reservation.id)) is ReservationRefusal.RESERVATION_ENDED
    assert ward.state(ward.bed) is BedState.RESERVED


def test_a_patient_has_one_reservation_and_goes_to_that_bed() -> None:
    ward = Ward()
    reservation = ward.reserve(ward.bed, ward.ana)

    assert refusal(lambda: ward.reserve(ward.other_bed, ward.ana)) is (
        ReservationRefusal.PATIENT_ALREADY_RESERVED
    )
    for action in (ward.check, ward.admit):
        with pytest.raises(ReservedElsewhereError):
            action(ward.other_bed, ward.ana)
    assert ward.actions == ["bed_reserved"]

    ward.cancel(reservation.id)
    ward.admit(ward.other_bed, ward.ana)

    assert ward.state(ward.other_bed) is BedState.OCCUPIED


def test_a_reserved_bed_is_not_blocked() -> None:
    ward = Ward()
    ward.reserve(ward.bed, ward.ana)

    with pytest.raises(BlockRefusedError) as error:
        ward.block(ward.bed)

    assert error.value.refusal is BlockRefusal.BED_RESERVED


@pytest.mark.parametrize("state", [s for s in BedState if s is not BedState.AVAILABLE])
def test_only_an_available_bed_is_reserved(state: BedState) -> None:
    ward = Ward()
    if state is BedState.RESERVED:
        ward.reserve(ward.bed, ward.davi)
    else:
        ward.hospital.beds[ward.bed] = state

    with pytest.raises(BedNotAvailableError):
        ward.reserve(ward.bed, ward.ana)


def test_who_cannot_have_a_reservation() -> None:
    ward = Ward()
    with pytest.raises(DifferentHospitalError):
        ward.reserve(ward.bed, ward.ask(hospital_id=uuid4()))
    with pytest.raises(NotFoundError):
        ward.reserve(ward.bed, uuid4())
    with pytest.raises(NotFoundError):
        ward.cancel(uuid4())

    ward.admit(ward.other_bed, ward.ana)
    with pytest.raises(PatientAlreadyAdmittedError):
        ward.reserve(ward.bed, ward.ana)
    # A new request of somebody who is still in a bed.
    ward.requests[ward.ana] = replace(ward.requests[ward.ana], is_open=True)
    with pytest.raises(PatientAlreadyAdmittedError):
        ward.reserve(ward.bed, ward.ana)
    assert ward.hospital.reservations == {}


def test_the_reason_and_the_duration() -> None:
    ward = Ward()
    assert refusal(lambda: ward.reserve(ward.bed, ward.ana, None)) is (
        ReservationRefusal.REASON_REQUIRED
    )
    for minutes in (-1, 0, 24 * 60 + 1, 10**30):
        assert refusal(lambda m=minutes: ward.reserve(ward.bed, ward.ana, minutes=m)) is (  # type: ignore[misc]
            ReservationRefusal.INVALID_DURATION
        )

    for minutes in (1, 24 * 60):
        reservation = ward.reserve(ward.bed, ward.ana, minutes=minutes)
        assert reservation.expires_at == NOW + timedelta(minutes=minutes)
        ward.cancel(reservation.id)


def test_the_reservation_holds_until_the_deadline_and_not_after() -> None:
    ward = Ward()
    reservation = ward.reserve(ward.bed, ward.ana)

    ward.hospital.now = NOW + TWO_HOURS - AN_INSTANT
    assert ward.state(ward.bed) is BedState.RESERVED
    with pytest.raises(BedNotAvailableError):
        ward.admit(ward.bed, ward.davi)

    ward.hospital.now = NOW + TWO_HOURS
    assert ward.state(ward.bed) is BedState.AVAILABLE
    assert refusal(lambda: ward.cancel(reservation.id)) is ReservationRefusal.RESERVATION_ENDED


EXPIRED_USES: dict[str, Callable[[Ward], object]] = {
    "admit another": lambda ward: ward.admit(ward.bed, ward.davi),
    "admit the same": lambda ward: ward.admit(ward.bed, ward.ana),
    "admit the same elsewhere": lambda ward: ward.admit(ward.other_bed, ward.ana),
    "reserve for another": lambda ward: ward.reserve(ward.bed, ward.davi),
    "reserve for the same": lambda ward: ward.reserve(ward.bed, ward.ana),
    "reserve for the same elsewhere": lambda ward: ward.reserve(ward.other_bed, ward.ana),
    "block": lambda ward: ward.block(ward.bed),
}


@pytest.mark.parametrize("use", EXPIRED_USES.values(), ids=EXPIRED_USES)
def test_the_next_action_ends_an_expired_reservation(use: Callable[[Ward], object]) -> None:
    ward = Ward()
    reservation = ward.reserve(ward.bed, ward.ana)
    # Nobody noticed for a long time.
    ward.hospital.now = NOW + timedelta(days=3)

    use(ward)

    ended = ward.hospital.reservations[reservation.id]
    assert (ended.outcome, ended.ended_at) == ("expired", NOW + TWO_HOURS)
    [event] = [e for e in ward.hospital.events if e.action == "reservation_expired"]
    # The right time and the right bed, even when the action was in another one.
    assert (event.actor.role, event.occurred_at, event.bed_id, event.details) == (
        "system",
        NOW + TWO_HOURS,
        ward.bed,
        {"reservation_id": str(reservation.id)},
    )
    assert len(ward.hospital.events) == 3


def test_the_deadline_passes_while_the_action_waits_for_the_lock() -> None:
    ward = Ward()
    ward.reserve(ward.bed, ward.ana)

    def time_passes() -> None:
        ward.hospital.now = NOW + TWO_HOURS

    ward.hospital.when_locked = time_passes
    ward.admit(ward.bed, ward.davi)

    assert ward.state(ward.bed) is BedState.OCCUPIED
    assert ward.actions == ["bed_reserved", "reservation_expired", "patient_admitted"]


def test_the_reservation_is_read_again_after_the_lock() -> None:
    ward = Ward()
    reservation = ward.reserve(ward.bed, ward.ana)

    def arrived_meanwhile() -> None:
        ward.hospital.when_locked = lambda: None
        ward.admit(ward.bed, ward.ana)

    ward.hospital.when_locked = arrived_meanwhile

    assert refusal(lambda: ward.cancel(reservation.id)) is ReservationRefusal.RESERVATION_ENDED
    assert ward.hospital.reservations[reservation.id].outcome == "fulfilled"
