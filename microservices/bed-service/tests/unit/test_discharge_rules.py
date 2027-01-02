"""How a patient leaves the bed, with everything in memory."""

from collections.abc import Callable
from dataclasses import replace
from datetime import UTC, date, datetime, timedelta
from uuid import UUID, uuid4

import pytest
from in_memory import NOW, Beds, Hospital, Reservations, Tasks, Transfers

from bed_service.modules.admissions.application.discharge_patient import (
    AdmissionNotFoundError,
    Request,
    cancel_discharge,
    confirm_departure,
    expect_discharge,
    order_discharge,
)
from bed_service.modules.admissions.domain.discharge import (
    Admission,
    DepartureReason,
    DischargeRefusal,
    DischargeRefusedError,
)
from bed_service.modules.audit.application.audit_log import DEMO_NURSE
from bed_service.modules.beds.domain.layout import BedState

ADMITTED_AT = datetime(2026, 12, 28, 15, tzinfo=UTC)
LATER = NOW + timedelta(hours=2)
OTHER_REASONS = [r for r in DepartureReason if r is not DepartureReason.DISCHARGE]


class Ward:
    """One occupied bed and its admission."""

    def __init__(self) -> None:
        self.hospital = Hospital(BedState.OCCUPIED)
        [self.bed_id] = self.hospital.beds
        self.admission = Admission(uuid4(), self.bed_id, uuid4(), ADMITTED_AT)
        self._request = Request(self.admission.id, DEMO_NURSE, NOW)

    def find_admission(self, admission_id: UUID) -> Admission | None:
        return self.admission if admission_id == self.admission.id else None

    def save_admission(self, admission: Admission) -> None:
        self.admission = admission

    @property
    def bed(self) -> BedState:
        return self.hospital.beds[self.bed_id]

    def expect(self, day: date | None) -> None:
        expect_discharge(self._request, day, Beds(self.hospital), self, self.hospital)

    def order(self) -> None:
        order_discharge(self._request, Beds(self.hospital), self, self.hospital)

    def cancel(self, reason: str | None = "Febre à tarde") -> None:
        cancel_discharge(self._request, reason, Beds(self.hospital), self, self.hospital)

    def depart(self, reason: DepartureReason = DepartureReason.DISCHARGE) -> None:
        request = replace(self._request, at=LATER)
        confirm_departure(
            request,
            reason,
            Beds(self.hospital),
            self,
            Tasks(self.hospital),
            Reservations(self.hospital),
            Transfers(self.hospital),
            self.hospital,
        )


def refusal(action: Callable[[], None]) -> DischargeRefusal:
    with pytest.raises(DischargeRefusedError) as error:
        action()
    return error.value.refusal


def test_a_discharge_is_planned_ordered_cancelled_and_ordered_again() -> None:
    ward = Ward()

    ward.expect(date(2027, 1, 2))
    ward.expect(date(2027, 1, 3))
    ward.order()
    ward.cancel()
    # Back to active, with the date that was there.
    assert ward.admission.expected_discharge_date == date(2027, 1, 3)
    ward.expect(None)
    ward.order()
    beds = [ward.bed]
    ward.depart()
    beds.append(ward.bed)

    # The order does not change the bed. The departure does.
    assert beds == [BedState.OCCUPIED, BedState.AWAITING_CLEANING]
    assert (ward.admission.closed_at, ward.admission.departure_reason) == (LATER, "discharge")
    [task] = ward.hospital.tasks.values()
    assert (task.bed_id, task.waiting_since) == (ward.bed_id, LATER)
    events = ward.hospital.events
    assert [(event.action, event.details) for event in events] == [
        ("discharge_planned", {"from": None, "to": "2027-01-02"}),
        ("discharge_planned", {"from": "2027-01-02", "to": "2027-01-03"}),
        ("discharge_ordered", {}),
        ("discharge_cancelled", {"reason": "Febre à tarde"}),
        ("discharge_planned", {"from": "2027-01-03", "to": None}),
        ("discharge_ordered", {}),
        ("patient_departed", {"reason": "discharge", "cleaning_task_id": str(task.id)}),
    ]
    assert {(e.actor.role, e.bed_id, e.admission_id) for e in events} == {
        ("nursing", ward.bed_id, ward.admission.id)
    }


@pytest.mark.parametrize("ordered", [False, True])
@pytest.mark.parametrize("reason", OTHER_REASONS)
def test_other_reasons_are_possible_with_or_without_the_order(
    reason: DepartureReason, ordered: bool
) -> None:
    ward = Ward()
    if ordered:
        ward.order()

    ward.depart(reason)

    assert ward.bed is BedState.AWAITING_CLEANING
    assert ward.admission.departure_reason is reason
    assert len(ward.hospital.tasks) == 1


def test_what_depends_on_the_order() -> None:
    ward = Ward()
    assert refusal(ward.depart) is DischargeRefusal.DISCHARGE_NOT_ORDERED
    assert refusal(ward.cancel) is DischargeRefusal.DISCHARGE_NOT_ORDERED
    assert ward.hospital.events == []

    ward.order()

    assert refusal(ward.order) is DischargeRefusal.DISCHARGE_ALREADY_ORDERED
    assert refusal(lambda: ward.expect(date(2027, 1, 2))) is (
        DischargeRefusal.DISCHARGE_ALREADY_ORDERED
    )
    assert refusal(lambda: ward.cancel(None)) is DischargeRefusal.REASON_REQUIRED
    assert (ward.bed, len(ward.hospital.events)) == (BedState.OCCUPIED, 1)


def test_a_closed_admission_does_not_change() -> None:
    ward = Ward()
    ward.depart(DepartureReason.EVASION)
    closed, events = ward.admission, list(ward.hospital.events)

    for action in (
        ward.order,
        ward.cancel,
        ward.depart,
        lambda: ward.depart(DepartureReason.DEATH),
        lambda: ward.expect(None),
    ):
        assert refusal(action) is DischargeRefusal.ADMISSION_CLOSED
    assert (ward.admission, ward.hospital.events) == (closed, events)


def test_the_expected_date_is_never_before_the_admission() -> None:
    ward = Ward()
    # 2 a.m. in UTC is still the day before in Brazil.
    ward.admission = replace(ward.admission, admitted_at=datetime(2026, 12, 29, 2, tzinfo=UTC))

    assert refusal(lambda: ward.expect(date(2026, 12, 27))) is DischargeRefusal.INVALID_DATE
    ward.expect(date(2026, 12, 28))

    assert ward.admission.expected_discharge_date == date(2026, 12, 28)


def test_an_admission_that_does_not_exist_is_not_found() -> None:
    ward = Ward()
    ward.admission = replace(ward.admission, id=uuid4())

    with pytest.raises(AdmissionNotFoundError):
        ward.order()


def test_the_admission_is_read_again_after_the_lock() -> None:
    ward = Ward()

    def left_meanwhile() -> None:
        ward.hospital.when_locked = lambda: None
        ward.depart(DepartureReason.EVASION)

    ward.hospital.when_locked = left_meanwhile

    assert refusal(lambda: ward.depart(DepartureReason.DEATH)) is DischargeRefusal.ADMISSION_CLOSED
    assert ward.admission.departure_reason is DepartureReason.EVASION
    assert len(ward.hospital.tasks) == 1


def test_a_patient_who_changed_beds_meanwhile_is_not_sent_away_from_the_old_one() -> None:
    ward = Ward()

    def moved_meanwhile() -> None:
        ward.admission = replace(ward.admission, bed_id=uuid4())

    ward.hospital.when_locked = moved_meanwhile

    assert refusal(lambda: ward.depart(DepartureReason.DEATH)) is DischargeRefusal.BED_CHANGED
    assert (ward.bed, ward.hospital.tasks) == (BedState.OCCUPIED, {})
