"""How a patient gets another bed of the same hospital, with everything in memory."""

from collections.abc import Callable, Collection
from dataclasses import replace
from datetime import date, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

import pytest
from in_memory import HOSPITAL_ID, NOW, Beds, Hospital, Reservations, Tasks, Transfers

from bed_service.modules.admissions.application.discharge_patient import (
    Request,
    confirm_departure,
    order_discharge,
)
from bed_service.modules.admissions.application.list_transfers import (
    ListedTransfer,
    PatientTransfer,
    list_transfers,
)
from bed_service.modules.admissions.application.move_patient import (
    CompleteTransfer,
    StartTransfer,
    complete_transfer,
    start_transfer,
)
from bed_service.modules.admissions.application.reserve_bed import cancel_reservation
from bed_service.modules.admissions.application.transfer_patient import (
    ApproveTransfer,
    EndTransfer,
    RequestTransfer,
    Stores,
    TransferNotFoundError,
    approve_transfer,
    cancel_transfer,
    preview_transfer,
    reject_transfer,
    request_transfer,
    withdraw_transfer,
)
from bed_service.modules.admissions.domain.admission import (
    BedRequest,
    CompatibilityWarning,
    Gender,
    Patient,
)
from bed_service.modules.admissions.domain.discharge import Admission, DepartureReason
from bed_service.modules.admissions.domain.transfer import (
    Transfer,
    TransferOutcome,
    TransferRefusal,
    TransferRefusedError,
    TransferState,
)
from bed_service.modules.audit.application.audit_log import DEMO_BED_MANAGER, DEMO_NURSE
from bed_service.modules.beds.application.block_bed import block_bed
from bed_service.modules.beds.domain.bed_block import BedBlock, BlockReason, BlockRefusedError
from bed_service.modules.beds.domain.layout import BedState, Specialty
from bed_service.modules.beds.domain.placed_bed import BedPlace, PlacedBed
from bed_service.modules.beds.domain.reservation import (
    Reservation,
    ReservationOutcome,
    ReservationRefusal,
    ReservationRefusedError,
)

REASON = "Ar-condicionado do quarto com defeito"
TWO_HOURS = timedelta(hours=2)
EndAction = Callable[[EndTransfer, Stores], None]


class Ward:
    """Ana and Davi are in the first two beds. The other two are available."""

    def __init__(self) -> None:
        self.hospital = Hospital(*[BedState.OCCUPIED] * 2, *[BedState.AVAILABLE] * 2)
        self.ana_bed, self.davi_bed, self.free, self.other = self.hospital.beds
        self.requests: dict[UUID, BedRequest] = {}
        self.admissions: dict[UUID, Admission] = {}
        self.ana = self.admit(self.ana_bed, Gender.FEMALE)
        self.davi = self.admit(self.davi_bed, Gender.MALE)
        # What the beds say about the place around them. Empty: one room for each bed.
        self.around: dict[UUID, dict[str, Any]] = {}
        beds = Beds(self.hospital)
        beds.find = self.place
        beds.lock = lambda bed_id: self.locked(bed_id, bed_id)[0]
        beds.lock_both = self.locked
        self.beds = beds
        self.stores = Stores(
            beds,
            self,
            Reservations(self.hospital),
            Transfers(self.hospital),
            Tasks(self.hospital),
            self.hospital,
        )

    def admit(self, bed_id: UUID, gender: Gender) -> UUID:
        patient = Patient(uuid4(), "Paciente Fictício", date(1980, 5, 17), gender)
        request = BedRequest(uuid4(), patient, HOSPITAL_ID, Specialty.SURGERY, NOW, is_open=False)
        admission = Admission(uuid4(), bed_id, request.id, NOW)
        self.requests[request.id] = request
        self.admissions[admission.id] = admission
        return admission.id

    def place(self, bed_id: UUID) -> PlacedBed:
        return replace(self.hospital.find_bed(bed_id), **self.around.get(bed_id, {}))

    def locked(self, one: UUID, another: UUID) -> tuple[PlacedBed, PlacedBed]:
        self.hospital.when_locked()
        return self.place(one), self.place(another)

    def find_admission(self, admission_id: UUID) -> Admission | None:
        return self.admissions.get(admission_id)

    def save_admission(self, admission: Admission) -> None:
        self.admissions[admission.id] = admission

    def move(self, admission_id: UUID, to_bed_id: UUID, at: datetime) -> None:
        self.admissions[admission_id] = replace(self.admissions[admission_id], bed_id=to_bed_id)

    def find_request(self, request_id: UUID) -> BedRequest | None:
        return self.requests.get(request_id)

    def genders_in(self, bed_ids: Collection[UUID]) -> set[Gender]:
        return {
            self.requests[a.bed_request_id].patient.gender
            for a in self.admissions.values()
            if a.bed_id in bed_ids and not a.closed_at
        }

    def ask(
        self, admission_id: UUID, reason: str | None = REASON, specialty: Specialty | None = None
    ) -> UUID:
        command = RequestTransfer(admission_id, specialty, reason, DEMO_NURSE)
        return request_transfer(command, self.stores)

    def approve(
        self, transfer: UUID, bed: UUID, minutes: int | None = None, why: str | None = None
    ) -> Reservation:
        command = ApproveTransfer(transfer, bed, DEMO_BED_MANAGER, minutes, why)
        return approve_transfer(command, self.stores)

    def start(self, transfer: UUID, why: str | None = None) -> None:
        start_transfer(StartTransfer(transfer, DEMO_BED_MANAGER, why), self.stores)

    def complete(self, transfer: UUID) -> None:
        complete_transfer(CompleteTransfer(transfer, DEMO_BED_MANAGER), self.stores)

    def on_the_way(self) -> UUID:
        """Ana left the bed after the approval."""
        transfer = self.ask(self.ana)
        self.approve(transfer, self.free)
        self.start(transfer)
        return transfer

    def end(self, action: EndAction, transfer: UUID, reason: str | None = "Mudou") -> None:
        action(EndTransfer(transfer, reason, DEMO_BED_MANAGER), self.stores)

    def depart(self, admission_id: UUID, reason: DepartureReason = DepartureReason.DEATH) -> None:
        confirm_departure(
            Request(admission_id, DEMO_NURSE, self.hospital.now),
            reason,
            self.beds,
            self,
            self.stores.tasks,
            self.stores.reservations,
            self.stores.transfers,
            self.hospital,
        )

    def state(self, transfer: UUID) -> TransferState:
        held = [
            r
            for r in self.hospital.reservations.values()
            if r.transfer_id == transfer and r.is_active(self.hospital.now)
        ]
        return self.hospital.transfers[transfer].state(held[0] if held else None)

    def bed(self, bed_id: UUID) -> BedState:
        return self.place(bed_id).state

    @property
    def actions(self) -> list[str]:
        return [event.action.value for event in self.hospital.events]


def refusal(action: Callable[[], object]) -> TransferRefusal:
    with pytest.raises(TransferRefusedError) as error:
        action()
    return error.value.refusal


def test_an_approved_transfer_holds_the_new_bed_and_changes_nothing_else() -> None:
    ward = Ward()
    transfer = ward.ask(ward.ana)
    assert ward.state(transfer) is TransferState.PENDING
    assert ward.hospital.reservations == {}

    reservation = ward.approve(transfer, ward.free)

    assert ward.state(transfer) is TransferState.APPROVED
    assert (ward.bed(ward.ana_bed), ward.bed(ward.free)) == (BedState.OCCUPIED, BedState.RESERVED)
    assert ward.admissions[ward.ana].bed_id == ward.ana_bed
    assert reservation.expires_at == NOW + TWO_HOURS
    assert reservation.bed_request_id == ward.admissions[ward.ana].bed_request_id
    asked, approved = ward.hospital.events
    assert (asked.action, asked.actor.role, asked.bed_id, asked.related_bed_id) == (
        "transfer_requested",
        "nursing",
        ward.ana_bed,
        None,
    )
    assert asked.details == {"transfer_id": str(transfer), "reason": REASON}
    # One event, in the history of both beds.
    assert (approved.action, approved.actor.role, approved.bed_id, approved.related_bed_id) == (
        "transfer_approved",
        "bed_manager",
        ward.ana_bed,
        ward.free,
    )
    assert approved.details == {
        "transfer_id": str(transfer),
        "reservation_id": str(reservation.id),
        "expires_at": (NOW + TWO_HOURS).isoformat(),
    }
    assert {asked.admission_id, approved.admission_id} == {ward.ana}


@pytest.mark.parametrize(
    ("action", "name", "state"),
    [
        (reject_transfer, "transfer_rejected", TransferState.REJECTED),
        (withdraw_transfer, "transfer_withdrawn", TransferState.CANCELLED),
    ],
)
def test_a_pending_transfer_ends_with_a_reason(
    action: EndAction, name: str, state: TransferState
) -> None:
    ward = Ward()
    transfer = ward.ask(ward.ana)
    assert refusal(lambda: ward.end(action, transfer, None)) is TransferRefusal.REASON_REQUIRED

    ward.end(action, transfer)

    assert ward.state(transfer) is state
    assert ward.hospital.transfers[transfer].end_reason == "Mudou"
    assert ward.actions == ["transfer_requested", name]
    for again in (reject_transfer, withdraw_transfer, cancel_transfer):
        assert refusal(lambda a=again: ward.end(a, transfer)) is TransferRefusal.TRANSFER_CLOSED  # type: ignore[misc]
    assert refusal(lambda: ward.approve(transfer, ward.free)) is TransferRefusal.TRANSFER_CLOSED
    # Somebody may ask again.
    ward.ask(ward.ana)


def test_after_the_approval_only_a_cancellation_ends_it() -> None:
    ward = Ward()
    transfer = ward.ask(ward.ana)
    assert refusal(lambda: ward.end(cancel_transfer, transfer)) is TransferRefusal.STEP_CHANGED
    reservation = ward.approve(transfer, ward.free)
    for action in (reject_transfer, withdraw_transfer):
        assert refusal(lambda a=action: ward.end(a, transfer)) is TransferRefusal.STEP_CHANGED  # type: ignore[misc]
    assert refusal(lambda: ward.approve(transfer, ward.other)) is TransferRefusal.STEP_CHANGED

    ward.end(cancel_transfer, transfer)

    assert ward.state(transfer) is TransferState.CANCELLED
    assert ward.hospital.reservations[reservation.id].outcome == "cancelled"
    assert (ward.bed(ward.ana_bed), ward.bed(ward.free)) == (BedState.OCCUPIED, BedState.AVAILABLE)
    assert ward.hospital.tasks == {}
    event = ward.hospital.events[-1]
    assert (event.action, event.related_bed_id) == ("transfer_cancelled", ward.free)
    assert event.details == {
        "transfer_id": str(transfer),
        "reservation_id": str(reservation.id),
        "reason": "Mudou",
    }


def test_the_bed_of_a_transfer_is_freed_only_by_the_transfer() -> None:
    ward = Ward()
    reservation = ward.approve(ward.ask(ward.ana), ward.free)

    with pytest.raises(ReservationRefusedError) as error:
        cancel_reservation(
            reservation.id,
            "Mudou",
            DEMO_BED_MANAGER,
            ward.beds,
            ward.stores.reservations,
            ward.hospital,
        )
    assert error.value.refusal is ReservationRefusal.HELD_FOR_TRANSFER
    with pytest.raises(BlockRefusedError):
        block_bed(
            ward.free,
            BedBlock(BlockReason.MAINTENANCE),
            DEMO_BED_MANAGER,
            NOW,
            ward.beds,
            ward.hospital,
            Tasks(ward.hospital),
            ward.stores.reservations,
            ward.hospital,
        )
    assert ward.bed(ward.free) is BedState.RESERVED


def test_at_the_deadline_the_transfer_is_pending_again() -> None:
    ward = Ward()
    transfer = ward.ask(ward.ana)
    first = ward.approve(transfer, ward.free, minutes=30)
    ward.hospital.now = NOW + timedelta(minutes=30)

    assert (ward.state(transfer), ward.bed(ward.free)) == (
        TransferState.PENDING,
        BedState.AVAILABLE,
    )
    assert refusal(lambda: ward.end(cancel_transfer, transfer)) is TransferRefusal.STEP_CHANGED
    second = ward.approve(transfer, ward.other)

    assert ward.state(transfer) is TransferState.APPROVED
    ended = ward.hospital.reservations[first.id]
    assert (ended.outcome, ended.ended_at) == ("expired", first.expires_at)
    assert ward.hospital.reservations[second.id].ended_at is None
    assert ward.actions[2:] == ["reservation_expired", "transfer_approved"]


@pytest.mark.parametrize("action", [reject_transfer, withdraw_transfer])
def test_an_expired_choice_ends_with_the_transfer(action: EndAction) -> None:
    ward = Ward()
    transfer = ward.ask(ward.ana)
    reservation = ward.approve(transfer, ward.free)
    ward.hospital.now = NOW + TWO_HOURS

    ward.end(action, transfer)

    assert ward.hospital.reservations[reservation.id].outcome == "expired"


def test_who_cannot_ask() -> None:
    ward = Ward()
    assert refusal(lambda: ward.ask(ward.ana, None)) is TransferRefusal.REASON_REQUIRED
    with pytest.raises(TransferNotFoundError):
        ward.ask(uuid4())
    ward.ask(ward.ana)
    assert refusal(lambda: ward.ask(ward.ana)) is TransferRefusal.ALREADY_REQUESTED
    # Each patient has their own.
    ward.ask(ward.davi)
    ward.depart(ward.ana)
    assert refusal(lambda: ward.ask(ward.ana)) is TransferRefusal.ADMISSION_CLOSED


@pytest.mark.parametrize("state", [s for s in BedState if s is not BedState.AVAILABLE])
def test_only_an_available_bed_is_chosen(state: BedState) -> None:
    ward = Ward()
    transfer = ward.ask(ward.ana)
    if state is BedState.RESERVED:
        ward.approve(ward.ask(ward.davi), ward.free)
    else:
        ward.hospital.beds[ward.free] = state

    for action in (
        lambda: ward.approve(transfer, ward.free),
        lambda: preview_transfer(transfer, ward.free, ward.stores),
    ):
        assert refusal(action) is TransferRefusal.BED_NOT_AVAILABLE


def test_what_else_prevents_an_approval() -> None:
    ward = Ward()
    transfer = ward.ask(ward.ana)
    assert refusal(lambda: ward.approve(transfer, ward.ana_bed)) is (
        TransferRefusal.BED_NOT_AVAILABLE
    )
    for minutes in (0, 24 * 60 + 1):
        with pytest.raises(ReservationRefusedError):
            ward.approve(transfer, ward.free, minutes)
    with pytest.raises(TransferNotFoundError):
        ward.approve(uuid4(), ward.free)
    ward.around[ward.free] = {"hospital_id": uuid4()}
    assert refusal(lambda: ward.approve(transfer, ward.free, why="Sim")) is (
        TransferRefusal.DIFFERENT_HOSPITAL
    )
    assert ward.hospital.reservations == {}


def test_the_warnings_use_what_the_patient_needs_now() -> None:
    ward = Ward()
    # Who came for a surgery now needs something else.
    transfer = ward.ask(ward.ana, specialty=Specialty.INTERNAL_MEDICINE)
    ward.around[ward.free] = {
        "department_specialty": Specialty.SURGERY,
        "room_bed_ids": (ward.free, ward.davi_bed),
    }
    both = (CompatibilityWarning.ROOM_GENDER, CompatibilityWarning.DEPARTMENT_SPECIALTY)

    assert preview_transfer(transfer, ward.free, ward.stores) == both
    with pytest.raises(TransferRefusedError) as error:
        ward.approve(transfer, ward.free)
    assert (error.value.refusal, error.value.warnings) == ("justification_required", both)

    ward.approve(transfer, ward.free, why="Único leito livre")

    details = ward.hospital.events[-1].details
    assert (details["warnings"], details["justification"]) == (both, "Único leito livre")
    assert refusal(lambda: preview_transfer(transfer, ward.other, ward.stores)) is (
        TransferRefusal.STEP_CHANGED
    )


def test_a_patient_alone_in_the_room_changes_beds_without_a_warning() -> None:
    ward = Ward()
    ward.around[ward.free] = {"room_bed_ids": (ward.free, ward.ana_bed)}

    assert preview_transfer(ward.ask(ward.ana), ward.free, ward.stores) == ()


@pytest.mark.parametrize("approved", [False, True])
@pytest.mark.parametrize("reason", DepartureReason)
def test_a_departure_is_never_refused_and_cancels_the_transfer(
    reason: DepartureReason, approved: bool
) -> None:
    ward = Ward()
    transfer = ward.ask(ward.ana)
    if approved:
        ward.approve(transfer, ward.free)
    # A discharge and a transfer do not prevent each other.
    request = Request(ward.ana, DEMO_NURSE, NOW)
    order_discharge(request, ward.beds, ward, ward.hospital)
    ward.hospital.events.clear()

    ward.depart(ward.ana, reason)

    assert ward.state(transfer) is TransferState.CANCELLED
    assert ward.hospital.transfers[transfer].end_reason is None
    # Only the bed where the patient was needs cleaning.
    assert (ward.bed(ward.ana_bed), ward.bed(ward.free)) == (
        BedState.AWAITING_CLEANING,
        BedState.AVAILABLE,
    )
    assert [task.bed_id for task in ward.hospital.tasks.values()] == [ward.ana_bed]
    assert ward.actions == ["transfer_cancelled", "patient_departed"]
    event = ward.hospital.events[0]
    assert event.details["departure_reason"] == reason
    assert event.related_bed_id == (ward.free if approved else None)
    assert event.actor.role == "nursing"


def test_a_patient_with_a_discharge_ordered_can_be_transferred() -> None:
    ward = Ward()
    order_discharge(Request(ward.ana, DEMO_NURSE, NOW), ward.beds, ward, ward.hospital)

    transfer = ward.ask(ward.ana)
    ward.approve(transfer, ward.free)

    assert ward.state(transfer) is TransferState.APPROVED


def after_the_lock(ward: Ward, change: Callable[[], object]) -> None:
    """Somebody else finishes this change while the next action waits."""

    def run_once() -> None:
        ward.hospital.when_locked = lambda: None
        change()

    ward.hospital.when_locked = run_once


def test_everything_is_read_again_after_the_lock() -> None:
    ward = Ward()
    after_the_lock(ward, lambda: ward.ask(ward.ana))
    assert refusal(lambda: ward.ask(ward.ana)) is TransferRefusal.ALREADY_REQUESTED
    [transfer] = ward.hospital.transfers

    after_the_lock(ward, lambda: ward.approve(transfer, ward.free))
    assert refusal(lambda: ward.end(withdraw_transfer, transfer)) is TransferRefusal.STEP_CHANGED

    after_the_lock(ward, lambda: ward.end(cancel_transfer, transfer))
    assert refusal(lambda: ward.approve(transfer, ward.other)) is TransferRefusal.TRANSFER_CLOSED

    after_the_lock(ward, lambda: ward.depart(ward.ana))
    assert refusal(lambda: ward.ask(ward.ana)) is TransferRefusal.ADMISSION_CLOSED


def test_the_patient_moved_while_the_request_waited() -> None:
    ward = Ward()

    def move() -> None:
        ward.admissions[ward.ana] = replace(ward.admissions[ward.ana], bed_id=ward.other)

    after_the_lock(ward, move)

    assert refusal(lambda: ward.ask(ward.ana)) is TransferRefusal.STEP_CHANGED


def test_the_deadline_passes_while_the_cancellation_waits() -> None:
    ward = Ward()
    transfer = ward.ask(ward.ana)
    ward.approve(transfer, ward.free)

    def time_passes() -> None:
        ward.hospital.now = NOW + TWO_HOURS

    ward.hospital.when_locked = time_passes

    assert refusal(lambda: ward.end(cancel_transfer, transfer)) is TransferRefusal.STEP_CHANGED


def test_on_the_way_the_new_bed_waits_even_after_the_deadline() -> None:
    ward = Ward()
    transfer = ward.on_the_way()
    assert ward.state(transfer) is TransferState.IN_PROGRESS
    # The patient is still counted in the first bed.
    assert (ward.bed(ward.ana_bed), ward.bed(ward.free)) == (BedState.OCCUPIED, BedState.RESERVED)

    ward.hospital.now = NOW + TWO_HOURS * 2

    assert ward.state(transfer) is TransferState.IN_PROGRESS
    assert ward.bed(ward.free) is BedState.RESERVED
    other = ward.ask(ward.davi)
    assert refusal(lambda: ward.approve(other, ward.free)) is TransferRefusal.BED_NOT_AVAILABLE
    ward.complete(transfer)
    assert ward.state(transfer) is TransferState.COMPLETED


def test_completing_changes_both_beds_and_keeps_the_admission() -> None:
    ward = Ward()
    order_discharge(Request(ward.ana, DEMO_NURSE, NOW), ward.beds, ward, ward.hospital)
    before = ward.admissions[ward.ana]
    transfer = ward.on_the_way()
    ward.hospital.now = arrival = NOW + timedelta(minutes=20)

    ward.complete(transfer)

    assert ward.admissions[ward.ana] == replace(before, bed_id=ward.free)
    assert (ward.bed(ward.ana_bed), ward.bed(ward.free)) == (
        BedState.AWAITING_CLEANING,
        BedState.OCCUPIED,
    )
    [reservation] = ward.hospital.reservations.values()
    assert (reservation.outcome, reservation.ended_at) == (ReservationOutcome.FULFILLED, arrival)
    saved = ward.hospital.transfers[transfer]
    assert (saved.ended_at, saved.end_reason) == (arrival, None)
    # The bed is empty since the patient left it, and entered the queue now.
    [task] = ward.hospital.tasks.values()
    assert (task.bed_id, task.waiting_since, task.step_started_at) == (ward.ana_bed, NOW, arrival)
    started, completed = ward.hospital.events[-2:]
    assert [started.action, completed.action] == ["transfer_started", "transfer_completed"]
    for event in (started, completed):
        assert (event.bed_id, event.related_bed_id) == (ward.ana_bed, ward.free)
        assert (event.admission_id, event.actor.role) == (ward.ana, "bed_manager")
    assert completed.details == {
        "transfer_id": str(transfer),
        "reservation_id": str(reservation.id),
        "cleaning_task_id": str(task.id),
    }


def test_cancelling_on_the_way_keeps_the_patient_in_the_first_bed() -> None:
    ward = Ward()
    transfer = ward.on_the_way()
    ward.hospital.now = NOW + TWO_HOURS * 2
    for action in (reject_transfer, withdraw_transfer):
        assert refusal(lambda a=action: ward.end(a, transfer)) is TransferRefusal.STEP_CHANGED  # type: ignore[misc]

    ward.end(cancel_transfer, transfer)

    assert ward.state(transfer) is TransferState.CANCELLED
    assert (ward.bed(ward.ana_bed), ward.bed(ward.free)) == (BedState.OCCUPIED, BedState.AVAILABLE)
    assert ward.admissions[ward.ana].bed_id == ward.ana_bed
    assert ward.hospital.tasks == {}
    assert refusal(lambda: ward.complete(transfer)) is TransferRefusal.TRANSFER_CLOSED


def test_each_step_needs_the_one_before() -> None:
    ward = Ward()
    transfer = ward.ask(ward.ana)
    for step in (ward.start, ward.complete):
        assert refusal(lambda s=step: s(transfer)) is TransferRefusal.STEP_CHANGED  # type: ignore[misc]
    ward.approve(transfer, ward.free)
    assert refusal(lambda: ward.complete(transfer)) is TransferRefusal.STEP_CHANGED

    ward.start(transfer)
    assert refusal(lambda: ward.start(transfer)) is TransferRefusal.STEP_CHANGED

    ward.complete(transfer)
    for step in (ward.start, ward.complete):
        assert refusal(lambda s=step: s(transfer)) is TransferRefusal.TRANSFER_CLOSED  # type: ignore[misc]
    with pytest.raises(TransferNotFoundError):
        ward.complete(uuid4())


def test_a_patient_who_is_in_another_bed_does_not_arrive() -> None:
    ward = Ward()
    transfer = ward.on_the_way()
    ward.move(ward.ana, ward.other, NOW)

    assert refusal(lambda: ward.complete(transfer)) is TransferRefusal.STEP_CHANGED
    assert ward.hospital.tasks == {}


def test_at_the_deadline_it_cannot_start() -> None:
    ward = Ward()
    transfer = ward.ask(ward.ana)
    ward.approve(transfer, ward.free)
    ward.hospital.now = NOW + TWO_HOURS

    for step in (ward.start, ward.complete):
        assert refusal(lambda s=step: s(transfer)) is TransferRefusal.RESERVATION_EXPIRED  # type: ignore[misc]

    assert ward.state(transfer) is TransferState.PENDING
    # One moment before, it can.
    ward.approve(transfer, ward.other, minutes=1)
    ward.hospital.now += timedelta(seconds=59)
    ward.start(transfer)
    assert ward.state(transfer) is TransferState.IN_PROGRESS


def test_starting_asks_to_justify_only_a_new_warning() -> None:
    ward = Ward()
    ward.around[ward.free] = {"department_specialty": Specialty.INTENSIVE_CARE}
    transfer = ward.ask(ward.ana, specialty=Specialty.SURGERY)
    ward.approve(transfer, ward.free, why="Único leito livre")
    # After the approval, a man was admitted to the same room.
    ward.around[ward.free]["room_bed_ids"] = (ward.free, ward.davi_bed)

    with pytest.raises(TransferRefusedError) as error:
        ward.start(transfer)
    assert error.value.refusal is TransferRefusal.JUSTIFICATION_REQUIRED
    assert error.value.warnings == (CompatibilityWarning.ROOM_GENDER,)
    assert ward.state(transfer) is TransferState.APPROVED

    ward.start(transfer, "Combinado com a equipe")

    event = ward.hospital.events[-1]
    assert event.details["warnings"] == (CompatibilityWarning.ROOM_GENDER,)
    assert event.details["justification"] == "Combinado com a equipe"
    assert set(ward.hospital.transfers[transfer].accepted_warnings) == set(CompatibilityWarning)


def test_what_was_justified_in_the_approval_is_not_asked_again() -> None:
    ward = Ward()
    ward.around[ward.free] = {"room_bed_ids": (ward.free, ward.davi_bed)}
    transfer = ward.ask(ward.ana)
    ward.approve(transfer, ward.free, why="Único leito livre")

    ward.start(transfer)

    assert ward.state(transfer) is TransferState.IN_PROGRESS
    assert "warnings" not in ward.hospital.events[-1].details


def test_another_choice_of_bed_forgets_what_was_justified() -> None:
    ward = Ward()
    ward.around[ward.free] = {"room_bed_ids": (ward.free, ward.davi_bed)}
    transfer = ward.ask(ward.ana)
    ward.approve(transfer, ward.free, why="Único leito livre")
    ward.hospital.now = NOW + TWO_HOURS

    ward.approve(transfer, ward.other)
    ward.around[ward.other] = {"room_bed_ids": (ward.other, ward.davi_bed)}

    assert refusal(lambda: ward.start(transfer)) is TransferRefusal.JUSTIFICATION_REQUIRED


def test_a_warning_never_prevents_the_arrival() -> None:
    ward = Ward()
    transfer = ward.on_the_way()
    ward.around[ward.free] = {"room_bed_ids": (ward.free, ward.davi_bed)}

    ward.complete(transfer)

    assert ward.state(transfer) is TransferState.COMPLETED
    assert ward.hospital.events[-1].details["warnings"] == (CompatibilityWarning.ROOM_GENDER,)


@pytest.mark.parametrize("reason", DepartureReason)
def test_a_departure_on_the_way_is_never_refused(reason: DepartureReason) -> None:
    ward = Ward()
    order_discharge(Request(ward.ana, DEMO_NURSE, NOW), ward.beds, ward, ward.hospital)
    transfer = ward.on_the_way()
    ward.hospital.now = NOW + TWO_HOURS * 2

    ward.depart(ward.ana, reason)

    assert ward.state(transfer) is TransferState.CANCELLED
    assert (ward.bed(ward.ana_bed), ward.bed(ward.free)) == (
        BedState.AWAITING_CLEANING,
        BedState.AVAILABLE,
    )
    [task] = ward.hospital.tasks.values()
    assert (task.bed_id, task.waiting_since) == (ward.ana_bed, NOW)


def test_after_the_arrival_the_departure_cleans_the_new_bed() -> None:
    ward = Ward()
    ward.complete(ward.on_the_way())

    ward.depart(ward.ana)

    assert ward.bed(ward.free) is BedState.AWAITING_CLEANING
    assert {task.bed_id for task in ward.hospital.tasks.values()} == {ward.ana_bed, ward.free}


def test_the_steps_are_read_again_after_the_locks() -> None:
    ward = Ward()
    transfer = ward.ask(ward.ana)
    ward.approve(transfer, ward.free)
    after_the_lock(ward, lambda: ward.start(transfer))
    assert refusal(lambda: ward.start(transfer)) is TransferRefusal.STEP_CHANGED

    after_the_lock(ward, lambda: ward.end(cancel_transfer, transfer))
    assert refusal(lambda: ward.complete(transfer)) is TransferRefusal.TRANSFER_CLOSED
    assert ward.hospital.tasks == {}


def test_another_bed_was_chosen_while_the_start_waited() -> None:
    ward = Ward()
    transfer = ward.ask(ward.ana)
    ward.approve(transfer, ward.free)

    def choose_another() -> None:
        ward.hospital.now = NOW + TWO_HOURS
        ward.approve(transfer, ward.other)

    after_the_lock(ward, choose_another)

    assert refusal(lambda: ward.start(transfer)) is TransferRefusal.STEP_CHANGED
    assert ward.state(transfer) is TransferState.APPROVED


class Shown:
    """What the database would answer for the list."""

    def __init__(self, transfer: Transfer, *reservations: Reservation) -> None:
        self.transfer, self.reservations = transfer, list(reservations)
        self.asked_since: datetime | None = None

    def now(self) -> datetime:
        return NOW

    def list_since(self, hospital_id: UUID, start: datetime) -> list[PatientTransfer]:
        self.asked_since = start
        patient = Patient(uuid4(), "Paciente Fictício", date(1980, 5, 17), Gender.FEMALE)
        return [PatientTransfer(self.transfer, patient, None)]

    def list_last(self, transfer_ids: Collection[UUID]) -> list[Reservation]:
        return self.reservations

    def places_of(self, bed_ids: Collection[UUID]) -> list[BedPlace]:
        return [
            BedPlace(b, BedState.AVAILABLE, "A", "101", "UTI", uuid4(), "1º andar") for b in bed_ids
        ]

    def read(self) -> ListedTransfer:
        [listed] = list_transfers(HOSPITAL_ID, self, self, self)
        return listed


def a_transfer(**end: Any) -> tuple[Transfer, Reservation]:
    """Approved one hour ago, for two hours."""
    transfer = Transfer(uuid4(), uuid4(), uuid4(), None, REASON, "demo-nurse", NOW, **end)
    start = NOW - timedelta(hours=1)
    held = Reservation(
        uuid4(), uuid4(), uuid4(), REASON, start, start + TWO_HOURS, transfer_id=transfer.id
    )
    return transfer, held


def test_the_list_says_where_the_patient_goes() -> None:
    transfer, held = a_transfer()

    pending, approved = Shown(transfer).read(), Shown(transfer, held).read()

    assert (pending.state, pending.destination, pending.lost_bed) == ("pending", None, None)
    assert pending.origin.bed_id == transfer.from_bed_id
    assert approved.state is TransferState.APPROVED
    assert approved.destination
    assert (approved.destination.bed_id, approved.reserved_until) == (held.bed_id, held.expires_at)
    assert approved.lost_bed is None


@pytest.mark.parametrize("noticed", [False, True])
def test_the_list_says_why_a_transfer_is_pending_again(noticed: bool) -> None:
    transfer, held = a_transfer()
    held = replace(held, expires_at=NOW)
    if noticed:
        held = held.end(ReservationOutcome.EXPIRED, NOW)

    again = Shown(transfer, held).read()

    assert (again.state, again.destination, again.reserved_until) == ("pending", None, None)
    assert again.lost_bed
    assert (again.lost_bed.place.bed_id, again.lost_bed.expired_at) == (held.bed_id, NOW)


def test_the_list_shows_who_is_on_the_way_and_who_arrived() -> None:
    transfer, held = a_transfer()
    # The deadline passed during the way.
    held = replace(held, expires_at=NOW, transit_started_at=NOW - timedelta(minutes=5))

    going = Shown(transfer, held).read()
    arrived = Shown(
        transfer.end(TransferOutcome.COMPLETED, NOW, None),
        held.end(ReservationOutcome.FULFILLED, NOW),
    ).read()

    assert (going.state, arrived.state) == ("in_progress", "completed")
    for listed in (going, arrived):
        assert listed.destination
        assert listed.destination.bed_id == held.bed_id
        assert (listed.reserved_until, listed.lost_bed) == (None, None)
        assert listed.transit_started_at == held.transit_started_at


@pytest.mark.parametrize("outcome", [ReservationOutcome.CANCELLED, ReservationOutcome.EXPIRED])
def test_the_list_shows_what_ended_today(outcome: ReservationOutcome) -> None:
    transfer, held = a_transfer(ended_at=NOW, outcome=TransferOutcome.CANCELLED)
    shown = Shown(transfer, held.end(outcome, NOW))

    ended = shown.read()

    assert (ended.state, ended.reserved_until, ended.lost_bed) == ("cancelled", None, None)
    assert bool(ended.destination) == (outcome is ReservationOutcome.CANCELLED)
    # The day of the hospital starts at 3 a.m. in UTC.
    assert shown.asked_since == NOW.replace(hour=3)
