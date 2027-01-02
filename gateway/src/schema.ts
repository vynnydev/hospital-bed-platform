import { createSchema } from "graphql-yoga";

import type { PostAnswer, ServiceClient } from "./service-client.ts";

export interface GatewayContext {
  requestId: string;
  services: { bedService: ServiceClient };
}

interface AdmitPatientInput {
  bedId: string;
  bedRequestId: string;
  justification?: string | null;
}

interface BlockBedInput {
  bedId: string;
  reason: string;
  note?: string | null;
}

interface RejectCleaningInput {
  taskId: string;
  note: string;
}

interface PlanDischargeInput {
  admissionId: string;
  date?: string | null;
}

interface CancelDischargeInput {
  admissionId: string;
  reason: string;
}

interface ConfirmDepartureInput {
  admissionId: string;
  reason: string;
}

interface ReserveBedInput {
  bedId: string;
  bedRequestId: string;
  reason: string;
  minutes?: number | null;
}

interface CancelReservationInput {
  reservationId: string;
  reason: string;
}

interface RequestTransferInput {
  admissionId: string;
  neededSpecialty?: string | null;
  reason: string;
}

interface ApproveTransferInput {
  transferId: string;
  bedId: string;
  minutes?: number | null;
  justification?: string | null;
}

interface StartTransferInput {
  transferId: string;
  justification?: string | null;
}

interface EndTransferInput {
  transferId: string;
  reason: string;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** An id becomes part of an address, so nothing but an id may pass. */
const areIds = (...ids: string[]) => ids.every((id) => UUID.test(id));

/** What the mutations that change a block answer, from the answer of the service. */
function blockResult(done: "BedBlocked" | "BedUnblocked", { status, body }: PostAnswer) {
  if (status === "done") return { __typename: done, blockId: (body as { id: string }).id };
  const reason = status === "not_found" ? "not_found" : (body as { detail: string }).detail;
  return { __typename: "BedChangeRefused", reason };
}

/** Takes one step of a cleaning task and says how the bed is now. */
async function takeCleaningStep(
  { requestId, services }: GatewayContext,
  taskId: string,
  step: "start" | "finish" | "release" | "reject",
  body: { note?: string } = {},
) {
  const refused = (reason: string) => ({ __typename: "CleaningRefused", reason });
  if (!areIds(taskId)) return refused("not_found");
  const path = `/cleaning-tasks/${encodeURIComponent(taskId)}/${step}`;
  const answer = await services.bedService.post(path, body, requestId);
  if (answer.status === "not_found") return refused("not_found");
  if (answer.status === "refused") return refused((answer.body as { detail: string }).detail);
  return { __typename: "CleaningStepTaken", bedState: (answer.body as { state: string }).state };
}

/** Changes how or when a patient leaves. */
async function changeAdmission(
  { requestId, services }: GatewayContext,
  admissionId: string,
  action: "expected-discharge" | "discharge" | "discharge/cancel" | "departure",
  body: { date?: string | null; reason?: string } = {},
) {
  const refused = (reason: string) => ({ __typename: "DischargeRefused", reason });
  if (!areIds(admissionId)) return refused("not_found");
  const path = `/admissions/${encodeURIComponent(admissionId)}/${action}`;
  const answer = await services.bedService.post(path, body, requestId);
  if (answer.status === "not_found") return refused("not_found");
  if (answer.status === "refused") return refused((answer.body as { detail: string }).detail);
  return { __typename: "DischargeSaved", admissionId: (answer.body as { id: string }).id };
}

/** What the mutations that change a reservation answer, from the answer of the service. */
function reservationResult({ status, body }: PostAnswer) {
  if (status === "done") {
    const { id, expires_at } = body as { id: string; expires_at?: string };
    return expires_at
      ? { __typename: "BedReserved", reservationId: id, expiresAt: expires_at }
      : { __typename: "ReservationCancelled", reservationId: id };
  }
  const reason = status === "not_found" ? "not_found" : (body as { detail: string }).detail;
  return { __typename: "ReservationRefused", reason };
}

const TRANSFER_NOT_FOUND = { __typename: "TransferRefused", reason: "not_found", warnings: [] };

/** What the mutations that change a transfer answer, from the answer of the service. */
function transferResult({ status, body }: PostAnswer) {
  if (status === "not_found") return TRANSFER_NOT_FOUND;
  if (status === "refused") {
    const { detail, warnings } = body as { detail: string; warnings: string[] };
    return { __typename: "TransferRefused", reason: detail, warnings };
  }
  const { id, expires_at } = body as { id: string; expires_at?: string };
  return { __typename: "TransferSaved", transferId: id, reservedUntil: expires_at };
}

/** One more step of a transfer that somebody asked for before. */
async function changeTransfer(
  { requestId, services }: GatewayContext,
  transferId: string,
  action: "reject" | "withdraw" | "cancel" | "start" | "complete",
  body: object,
) {
  if (!areIds(transferId)) return TRANSFER_NOT_FOUND;
  const path = `/transfers/${encodeURIComponent(transferId)}/${action}`;
  return transferResult(await services.bedService.post(path, body, requestId));
}

const RESERVATION_NOT_FOUND = { __typename: "ReservationRefused", reason: "not_found" };

const BED_NOT_FOUND = { __typename: "BedChangeRefused", reason: "not_found" };

export const schema = createSchema<GatewayContext>({
  typeDefs: /* GraphQL */ `
    "Nothing here changes data."
    type Query {
      "Whether the platform can be used now."
      systemStatus: SystemStatus!
      "Every hospital, by name."
      hospitals: [Hospital!]!
      "A complete floor, in the order of the map. Null when it does not exist."
      floor(
        "From hospitals."
        id: ID!
      ): Floor
      "Patients waiting for a bed, by time of the request. The order is not a priority."
      bedRequests(
        "From hospitals."
        hospitalId: ID!
      ): [BedRequest!]!
      "What to show before admitting. Null when the bed or the request does not exist."
      admissionCheck(
        "From floor."
        bedId: ID!
        "From bedRequests."
        bedRequestId: ID!
      ): AdmissionCheck
      "Who is in the bed now. Null when nobody is."
      bedOccupant(
        "From floor."
        bedId: ID!
      ): BedOccupant
      "Why the bed is out of use now. Null when it is not blocked."
      bedBlock(
        "From floor."
        bedId: ID!
      ): BedBlock
      "Who the bed is held for. Null when it is not reserved, or when the deadline passed."
      bedReservation(
        "From floor."
        bedId: ID!
      ): BedReservation
      """
      Beds that wait for cleaning, are in cleaning or wait for the release. Longest wait first.
      Never says who was in the bed, or why they left.
      """
      cleaningTasks(
        "From hospitals."
        hospitalId: ID!
      ): [CleaningTask!]!
      """
      Transfers between beds of one hospital: the open ones, oldest first, and then those that ended
      today. The order is not a priority.
      """
      transfers(
        "From hospitals."
        hospitalId: ID!
      ): [BedTransfer!]!
      "What to show before approving. Null when the transfer or the bed does not exist."
      transferCheck(
        "From transfers."
        transferId: ID!
        "Where the patient would go. From floor."
        bedId: ID!
      ): TransferCheck
    }

    "Each one is sent once, and a refusal saves nothing. Who did it goes to the audit, as a fictional user."
    type Mutation {
      """
      Puts the patient of a request in a bed. Never repeated by the gateway.
      The error RESULT_UNKNOWN means it may have worked: read the bed before trying again.
      """
      admitPatient(input: AdmitPatientInput!): AdmitPatientResult!
      """
      Takes an empty bed out of use. Never repeated by the gateway.
      After RESULT_UNKNOWN, read bedBlock before trying again.
      """
      blockBed(input: BlockBedInput!): BlockBedResult!
      """
      Sends a blocked bed to cleaning, never straight to available. Never repeated by the gateway.
      After RESULT_UNKNOWN, read bedBlock before trying again.
      """
      unblockBed(
        "From floor."
        bedId: ID!
      ): UnblockBedResult!
      """
      Somebody is cleaning the bed now. Never repeated by the gateway.
      After RESULT_UNKNOWN, read cleaningTasks before trying again.
      """
      startCleaning(
        "From cleaningTasks."
        taskId: ID!
      ): CleaningResult!
      """
      The cleaning ended. The bed still waits for somebody to check it. Never repeated by the gateway.
      After RESULT_UNKNOWN, read cleaningTasks before trying again.
      """
      finishCleaning(
        "From cleaningTasks."
        taskId: ID!
      ): CleaningResult!
      """
      The bed is clean and checked, and can receive a patient. Never repeated by the gateway.
      After RESULT_UNKNOWN, read cleaningTasks before trying again.
      """
      releaseBed(
        "From cleaningTasks."
        taskId: ID!
      ): CleaningResult!
      """
      The bed goes back to the queue, in the same place. Never repeated by the gateway.
      After RESULT_UNKNOWN, read cleaningTasks before trying again.
      """
      rejectCleaning(input: RejectCleaningInput!): CleaningResult!
      """
      Saves the estimate of the team, or removes it. Never repeated by the gateway.
      After RESULT_UNKNOWN, read bedOccupant before trying again.
      """
      planDischarge(input: PlanDischargeInput!): DischargeResult!
      """
      Records the decision of the doctor. The patient is still in the bed. Never repeated by the gateway.
      After RESULT_UNKNOWN, read bedOccupant before trying again.
      """
      orderDischarge(
        "From bedOccupant."
        admissionId: ID!
      ): DischargeResult!
      """
      The patient stays, and the bed does not change. Never repeated by the gateway.
      After RESULT_UNKNOWN, read bedOccupant before trying again.
      """
      cancelDischarge(input: CancelDischargeInput!): DischargeResult!
      """
      The patient left. The bed goes to cleaning, never straight to available. Never repeated by the gateway.
      After RESULT_UNKNOWN, read bedOccupant before trying again.
      """
      confirmDeparture(input: ConfirmDepartureInput!): DischargeResult!
      """
      Holds an available bed for one patient, for a limited time. Never repeated by the gateway.
      After RESULT_UNKNOWN, read bedReservation before trying again.
      """
      reserveBed(input: ReserveBedInput!): ReserveBedResult!
      """
      Makes a reserved bed available. Never repeated by the gateway.
      After RESULT_UNKNOWN, read bedReservation before trying again.
      """
      cancelReservation(input: CancelReservationInput!): CancelReservationResult!
      """
      The nursing team asks for another bed of the same hospital. No bed is held yet.
      Never repeated by the gateway. After RESULT_UNKNOWN, read transfers before trying again.
      """
      requestTransfer(input: RequestTransferInput!): TransferResult!
      """
      The bed manager chooses the new bed, which is held until a deadline. The patient does not move.
      Never repeated by the gateway. After RESULT_UNKNOWN, read transfers before trying again.
      """
      approveTransfer(input: ApproveTransferInput!): TransferResult!
      """
      The bed manager says no to a pending transfer. Never repeated by the gateway.
      After RESULT_UNKNOWN, read transfers before trying again.
      """
      rejectTransfer(input: EndTransferInput!): TransferResult!
      """
      The nursing team gives up a pending transfer. Never repeated by the gateway.
      After RESULT_UNKNOWN, read transfers before trying again.
      """
      withdrawTransfer(input: EndTransferInput!): TransferResult!
      """
      The patient left the first bed. From now on, the chosen bed is held without a deadline.
      Never repeated by the gateway. After RESULT_UNKNOWN, read transfers before trying again.
      """
      startTransfer(input: StartTransferInput!): TransferResult!
      """
      The patient is in the new bed, and the first one goes to cleaning. Both change, or none does.
      Never repeated by the gateway. After RESULT_UNKNOWN, read transfers before trying again.
      """
      completeTransfer(input: CompleteTransferInput!): TransferResult!
      """
      The bed manager cancels an approved or started transfer. The chosen bed is available again,
      and the patient stays in the first one, or goes back to it.
      Never repeated by the gateway. After RESULT_UNKNOWN, read transfers before trying again.
      """
      cancelTransfer(input: EndTransferInput!): TransferResult!
    }

    "Who needs another bed, and why."
    input RequestTransferInput {
      "From bedOccupant."
      admissionId: ID!
      "What the patient needs in the new bed. Without it, the specialty gives no warning."
      neededSpecialty: Specialty
      "Goes to the audit. At most 500 characters. No personal or health data."
      reason: String!
    }

    "Where the patient goes, and for how long the bed is held."
    input ApproveTransferInput {
      "From transfers."
      transferId: ID!
      "An available bed of the same hospital, from floor."
      bedId: ID!
      "From 1 minute to 24 hours. Two hours when it is not informed."
      minutes: Int
      "Required when there are warnings. Goes to the audit. At most 500 characters."
      justification: String
    }

    "Which patient left the first bed."
    input StartTransferInput {
      "From transfers."
      transferId: ID!
      """
      Required only when there are warnings that nobody justified in the approval.
      Goes to the audit. At most 500 characters.
      """
      justification: String
    }

    "Which patient arrived at the new bed."
    input CompleteTransferInput {
      "From transfers."
      transferId: ID!
    }

    "Which transfer ends, and why."
    input EndTransferInput {
      "From transfers."
      transferId: ID!
      "Goes to the audit. At most 500 characters. No personal or health data."
      reason: String!
    }

    "Read __typename to know which one came."
    union TransferResult = TransferSaved | TransferRefused

    "The change was saved."
    type TransferSaved {
      transferId: ID!
      "ISO 8601. Only after an approval: the deadline of the chosen bed."
      reservedUntil: String
    }

    "Nothing was saved."
    type TransferRefused {
      "The rule that refused."
      reason: TransferRefusal!
      "What needs a justification. Empty for the other reasons."
      warnings: [CompatibilityWarning!]!
    }

    "What the service would answer now. Approving checks everything again."
    type TransferCheck {
      "Why this bed is not possible, with or without a justification."
      refusal: TransferRefusal
      "What needs a justification. Empty when nothing does, or when there is a refusal."
      warnings: [CompatibilityWarning!]!
    }

    "Why a transfer did not change."
    enum TransferRefusal {
      "The patient already left the hospital."
      admission_closed
      "The patient has an open transfer."
      already_requested
      "It was completed, rejected or cancelled, or the patient left."
      transfer_closed
      "Somebody changed it before, or the deadline of the bed passed. Read it again."
      step_changed
      "The deadline of the chosen bed passed before the start. Choose a bed again."
      reservation_expired
      "The reason is empty."
      reason_required
      "The chosen bed is in use, held, blocked or in cleaning."
      bed_not_available
      "The chosen bed is in another hospital. Going there is a departure, not a transfer."
      different_hospital
      "There are warnings, and the justification is empty."
      justification_required
      "Less than 1 minute or more than 24 hours."
      invalid_duration
      "The admission, the transfer or the bed does not exist."
      not_found
    }

    "A patient who changes beds in the same hospital."
    type BedTransfer {
      id: ID!
      admissionId: ID!
      "Who changes beds."
      patient: Patient!
      "The step now. At the deadline of the chosen bed, it is pending again."
      state: TransferState!
      "Where the patient was when somebody asked."
      origin: BedPlace!
      "The chosen bed. Null while nobody chose one, or after its deadline."
      destination: BedPlace
      "ISO 8601. Null when it is not approved, or when the patient is already on the way."
      reservedUntil: String
      "ISO 8601. When the patient left the first bed. Null while it did not start."
      transitStartedAt: String
      "Why an approved transfer is pending again. Null for the others."
      expiredChoice: ExpiredChoice
      "Null when nobody informed it."
      neededSpecialty: Specialty
      "What the nursing team wrote."
      reason: String!
      "Who asked. A fictional user."
      requestedBy: String!
      "ISO 8601."
      requestedAt: String!
      "ISO 8601. The patient is about to leave the hospital. Null while the discharge is not ordered."
      dischargeOrderedAt: String
      "ISO 8601. Null while it is open."
      endedAt: String
      "Null while it is open, when completed, or when the patient left the hospital."
      endReason: String
    }

    "The step of a transfer."
    enum TransferState {
      "Waits for the bed manager to choose a bed."
      pending
      "The new bed is held, and the patient is still in the first one."
      approved
      "The patient left the first bed. The new one is held without a deadline."
      in_progress
      "The patient is in the new bed."
      completed
      "The bed manager said no."
      rejected
      "Somebody gave up, or the patient left the hospital."
      cancelled
    }

    "A chosen bed that was lost, because nobody used it in time."
    type ExpiredChoice {
      "The bed that was held."
      bed: BedPlace!
      "ISO 8601."
      expiredAt: String!
    }

    "Where somebody finds a bed."
    type BedPlace {
      bedId: ID!
      "The name inside the room."
      bedName: String!
      "The room."
      roomName: String!
      "The department."
      departmentName: String!
      floorId: ID!
      "The floor."
      floorName: String!
    }

    "Which bed, for whom and for how long."
    input ReserveBedInput {
      "An available bed, from floor."
      bedId: ID!
      "From bedRequests."
      bedRequestId: ID!
      "Goes to the audit. At most 500 characters."
      reason: String!
      "From 1 minute to 24 hours. Two hours when it is not informed."
      minutes: Int
    }

    "Names the reservation, never the bed: an old screen cannot cancel the one of another patient."
    input CancelReservationInput {
      "From bedReservation."
      reservationId: ID!
      "Goes to the audit. At most 500 characters."
      reason: String!
    }

    "Read __typename to know which one came."
    union ReserveBedResult = BedReserved | ReservationRefused

    "Read __typename to know which one came."
    union CancelReservationResult = ReservationCancelled | ReservationRefused

    "The bed is held."
    type BedReserved {
      reservationId: ID!
      "ISO 8601."
      expiresAt: String!
    }

    "The bed is available again. It does not need cleaning."
    type ReservationCancelled {
      reservationId: ID!
    }

    "Nothing was saved."
    type ReservationRefused {
      "The rule that refused."
      reason: ReservationRefusal!
    }

    "Why a reservation was not made or not cancelled."
    enum ReservationRefusal {
      "Only an available bed can be reserved."
      bed_not_available
      "The patient is in a bed, or the request was answered."
      patient_already_admitted
      "The patient already has another bed reserved."
      patient_already_reserved
      "The bed is not in the hospital of the request."
      different_hospital
      "It was used, cancelled, or its deadline passed."
      reservation_ended
      "The reason is empty."
      reason_required
      "Less than 1 minute or more than 24 hours."
      invalid_duration
      "The bed waits for a transfer. Cancelling the transfer frees it."
      held_for_transfer
      "The bed, the request or the reservation does not exist."
      not_found
    }

    "The reservation that holds a bed now."
    type BedReservation {
      id: ID!
      bedRequestId: ID!
      "Who the bed is held for."
      patient: Patient!
      "What the bed manager wrote."
      reason: String!
      "ISO 8601."
      reservedAt: String!
      "ISO 8601. From this moment on, the bed is available, unless transitStartedAt is filled."
      expiresAt: String!
      "ISO 8601. The patient is on the way, and expiresAt does not count anymore."
      transitStartedAt: String
      "Null when the patient waits for a bed, and not for a transfer."
      transferId: ID
    }

    "The bed held for a patient who waits."
    type HeldBed {
      reservationId: ID!
      bedId: ID!
      "ISO 8601."
      expiresAt: String!
    }

    "The day the team expects the patient to leave."
    input PlanDischargeInput {
      "From bedOccupant."
      admissionId: ID!
      "YYYY-MM-DD. Null removes the date, and leaving the field out is refused."
      date: String
    }

    "Which discharge to cancel, and why."
    input CancelDischargeInput {
      "From bedOccupant."
      admissionId: ID!
      "Goes to the audit. At most 500 characters."
      reason: String!
    }

    "Names the admission, never the bed: an old screen cannot send the wrong patient away."
    input ConfirmDepartureInput {
      "From bedOccupant."
      admissionId: ID!
      "How the patient left."
      reason: DepartureReason!
    }

    "How a patient leaves the bed."
    enum DepartureReason {
      "The only one that needs the discharge ordered before."
      discharge
      "The patient decided to leave without the approval of the doctor, and told the team."
      withdrawal
      "The patient left without the approval of the doctor, and told nobody."
      evasion
      "To another hospital."
      external_transfer
      "The patient died."
      death
    }

    "Read __typename to know which one came."
    union DischargeResult = DischargeSaved | DischargeRefused

    "The change is saved."
    type DischargeSaved {
      admissionId: ID!
    }

    "Nothing was saved."
    type DischargeRefused {
      "The rule that refused."
      reason: DischargeRefusal!
    }

    "Why a change in how the patient leaves was refused."
    enum DischargeRefusal {
      "The patient already left."
      admission_closed
      "The patient went to another bed meanwhile."
      bed_changed
      "The discharge is ordered first."
      discharge_not_ordered
      "The discharge is cancelled first."
      discharge_already_ordered
      "The reason is empty."
      reason_required
      "Before the day of the admission."
      invalid_date
      "The admission does not exist."
      not_found
    }

    "Which cleaning is not good enough, and why."
    input RejectCleaningInput {
      "From cleaningTasks."
      taskId: ID!
      "What is missing. Goes to the audit. At most 500 characters."
      note: String!
    }

    "Read __typename to know which one came."
    union CleaningResult = CleaningStepTaken | CleaningRefused

    "The step is saved."
    type CleaningStepTaken {
      "The new state of the bed."
      bedState: BedState!
    }

    "Nothing was saved."
    type CleaningRefused {
      "The rule that refused."
      reason: CleaningRefusal!
    }

    "Why a step of the cleaning was refused."
    enum CleaningRefusal {
      "Somebody took this step before, or it is not time for it."
      step_changed
      "The bed was released or blocked."
      task_closed
      "The note is empty."
      note_required
      "The cleaning task does not exist."
      not_found
    }

    "A bed in the cleaning queue, and where it is."
    type CleaningTask {
      id: ID!
      bedId: ID!
      "Unique in the room."
      bedName: String!
      "Unique in the department."
      roomName: String!
      "Unique on the floor."
      departmentName: String!
      floorId: ID!
      "Unique in the hospital."
      floorName: String!
      "The step of the task."
      state: BedState!
      "ISO 8601. Gives the order, and does not change when the cleaning is rejected."
      waitingSince: String!
      "ISO 8601. When the bed entered the state it is in."
      stepStartedAt: String!
      "Who started this cleaning. Null while the bed waits."
      startedBy: String
      "Why the last cleaning was rejected. Null after the new one is finished."
      rejectionNote: String
    }

    "Which bed to take out of use, and why."
    input BlockBedInput {
      "From floor."
      bedId: ID!
      "Why nobody can use the bed."
      reason: BlockReason!
      "Required when the reason is other. Goes to the audit. At most 500 characters."
      note: String
    }

    "Why a bed is out of use."
    enum BlockReason {
      "The bed or the room needs repair."
      maintenance
      "The bed or the room is isolated."
      isolation
      "There is no team for the bed."
      staff_shortage
      "Needs a note."
      other
    }

    "Read __typename to know which one came."
    union BlockBedResult = BedBlocked | BedChangeRefused

    "Read __typename to know which one came."
    union UnblockBedResult = BedUnblocked | BedChangeRefused

    "The bed is out of use."
    type BedBlocked {
      blockId: ID!
    }

    "The bed waits for cleaning."
    type BedUnblocked {
      blockId: ID!
    }

    "Nothing was saved."
    type BedChangeRefused {
      "The rule that refused."
      reason: BedChangeRefusal!
    }

    "Why a bed was not blocked or not unblocked."
    enum BedChangeRefusal {
      "The patient leaves first."
      bed_occupied
      "The reservation is cancelled first."
      bed_reserved
      "There is a block open."
      already_blocked
      "There is no block to end."
      not_blocked
      "The reason other needs a note."
      note_required
      "The bed does not exist."
      not_found
    }

    "The block that is open now."
    type BedBlock {
      id: ID!
      "Why nobody can use the bed."
      reason: BlockReason!
      "Null when nobody wrote one."
      note: String
      "ISO 8601."
      startedAt: String!
    }

    "Which patient goes to which bed."
    input AdmitPatientInput {
      "An available bed, or the one held for the patient. From floor."
      bedId: ID!
      "From bedRequests."
      bedRequestId: ID!
      "Required when there are warnings. Goes to the audit. At most 500 characters."
      justification: String
    }

    "Read __typename to know which one came."
    union AdmitPatientResult = PatientAdmitted | AdmissionRefused

    "The patient is in the bed."
    type PatientAdmitted {
      admissionId: ID!
    }

    "Nothing was saved."
    type AdmissionRefused {
      "The rule that refused."
      reason: RefusalReason!
      "What needs a justification. Empty for the other reasons."
      warnings: [CompatibilityWarning!]!
    }

    "What the service would answer now. Admitting checks everything again."
    type AdmissionCheck {
      "Why this admission is not possible, with or without a justification."
      refusal: RefusalReason
      "What needs a justification. Empty when nothing does, or when there is a refusal."
      warnings: [CompatibilityWarning!]!
    }

    "Why an admission is not possible."
    enum RefusalReason {
      "It is in use, blocked, in cleaning or held for another patient."
      bed_not_available
      "The patient is in a bed, or the request was answered."
      patient_already_admitted
      "The bed is not in the hospital of the request."
      different_hospital
      "Another bed is reserved for the patient. That reservation is cancelled first."
      reserved_elsewhere
      "There are warnings, and the justification is empty."
      justification_required
      "The bed or the request does not exist."
      not_found
    }

    "The bed may not be suitable. The bed manager can go on, with a justification."
    enum CompatibilityWarning {
      "Somebody of the other gender is in the room. Only between female and male."
      room_gender
      "The department has another specialty than the one the patient needs."
      department_specialty
    }

    "A patient who waits for a bed in a hospital."
    type BedRequest {
      id: ID!
      "Who waits."
      patient: Patient!
      "Null when nobody informed it."
      neededSpecialty: Specialty
      "ISO 8601."
      requestedAt: String!
      "Null when no bed is reserved for the patient."
      reservation: HeldBed
    }

    "Who is in a bed, since when, and what the team decided about the discharge."
    type BedOccupant {
      admissionId: ID!
      "Who is in the bed."
      patient: Patient!
      "ISO 8601."
      admittedAt: String!
      "YYYY-MM-DD. An estimate of the team. Null when nobody informed it."
      expectedDischargeDate: String
      "ISO 8601. Null while the discharge is not ordered."
      dischargeOrderedAt: String
    }

    "Always fictional."
    type Patient {
      id: ID!
      name: String!
      "YYYY-MM-DD."
      birthDate: String!
      "Used only to warn about the room."
      gender: Gender!
    }

    "As informed by the patient."
    enum Gender {
      "Female."
      female
      "Male."
      male
      "Neither of the two. Gives no warning."
      other
      "The patient did not say. Gives no warning."
      not_informed
    }

    "The kind of care of a department, or the one a patient needs."
    enum Specialty {
      "Intensive care."
      intensive_care
      "Clinical care, without surgery."
      internal_medicine
      "Before or after a surgery."
      surgery
      "Children."
      pediatrics
    }

    "The answer of each service, asked now."
    type SystemStatus {
      "True only when every service is ready."
      ready: Boolean!
      "One for each service behind the gateway."
      services: [ServiceStatus!]!
    }

    "If one service can be used now."
    type ServiceStatus {
      name: String!
      "False when it does not answer, or when its database does not."
      ready: Boolean!
    }

    "A building with floors. Always fictional."
    type Hospital {
      id: ID!
      name: String!
      "By level, from the lowest."
      floors: [FloorSummary!]!
    }

    "A floor in the list of a hospital. What is inside it comes from the floor query."
    type FloorSummary {
      id: ID!
      name: String!
      "0 is the ground floor."
      level: Int!
    }

    "A floor with everything inside it."
    type Floor {
      id: ID!
      name: String!
      "0 is the ground floor."
      level: Int!
      "In the order of the map."
      departments: [Department!]!
    }

    "A sector of a floor, such as the ICU."
    type Department {
      id: ID!
      name: String!
      "In the order of the map."
      rooms: [Room!]!
    }

    "A space with one or more beds."
    type Room {
      id: ID!
      name: String!
      "Where the map draws it."
      corridorSide: CorridorSide!
      "In the order of the map."
      beds: [Bed!]!
    }

    "The place of one patient."
    type Bed {
      id: ID!
      name: String!
      "Changes what is counted, not what can be done."
      kind: BedKind!
      "The step of the bed cycle."
      state: BedState!
    }

    "The side of the corridor, in the map."
    enum CorridorSide {
      "Left."
      left
      "Right."
      right
    }

    "What the bed is for."
    enum BedKind {
      "For who is admitted."
      inpatient
      "For a stay of up to 24 hours."
      observation
      "Used when beds are missing. Empty, it does not count as available."
      extra
    }

    "The bed cycle, in order. Blocked is outside it."
    enum BedState {
      "Can receive a patient."
      available
      "Held for one patient, until a deadline."
      reserved
      "There is a patient in it."
      occupied
      "In the cleaning queue."
      awaiting_cleaning
      "Somebody is cleaning it."
      cleaning
      "Clean, and waiting for somebody to check it."
      awaiting_release
      "Out of use."
      blocked
    }
  `,
  resolvers: {
    Query: {
      async systemStatus(_parent, _args, { requestId, services }) {
        const statuses = await Promise.all(
          Object.values(services).map(async (service) => ({
            name: service.name,
            ready: await service.isReady(requestId),
          })),
        );
        return { ready: statuses.every((status) => status.ready), services: statuses };
      },
      hospitals: (_parent, _args, { requestId, services }) =>
        services.bedService.get("/hospitals", requestId),
      floor(_parent, { id }: { id: string }, { requestId, services }) {
        if (!areIds(id)) return null;
        return services.bedService.get(`/floors/${encodeURIComponent(id.toLowerCase())}`, requestId);
      },
      bedRequests(_parent, { hospitalId }: { hospitalId: string }, { requestId, services }) {
        if (!areIds(hospitalId)) return [];
        return services.bedService.get(
          `/hospitals/${encodeURIComponent(hospitalId)}/bed-requests`,
          requestId,
        );
      },
      admissionCheck(
        _parent,
        { bedId, bedRequestId }: { bedId: string; bedRequestId: string },
        { requestId, services },
      ) {
        if (!areIds(bedId, bedRequestId)) return null;
        return services.bedService.get(
          `/beds/${encodeURIComponent(bedId)}/admission-check?bed_request_id=${encodeURIComponent(bedRequestId)}`,
          requestId,
        );
      },
      bedOccupant(_parent, { bedId }: { bedId: string }, { requestId, services }) {
        if (!areIds(bedId)) return null;
        return services.bedService.get(`/beds/${encodeURIComponent(bedId)}/occupant`, requestId);
      },
      bedBlock(_parent, { bedId }: { bedId: string }, { requestId, services }) {
        if (!areIds(bedId)) return null;
        return services.bedService.get(`/beds/${encodeURIComponent(bedId)}/block`, requestId);
      },
      bedReservation(_parent, { bedId }: { bedId: string }, { requestId, services }) {
        if (!areIds(bedId)) return null;
        return services.bedService.get(`/beds/${encodeURIComponent(bedId)}/reservation`, requestId);
      },
      cleaningTasks(_parent, { hospitalId }: { hospitalId: string }, { requestId, services }) {
        if (!areIds(hospitalId)) return [];
        return services.bedService.get(
          `/hospitals/${encodeURIComponent(hospitalId)}/cleaning-tasks`,
          requestId,
        );
      },
      transfers(_parent, { hospitalId }: { hospitalId: string }, { requestId, services }) {
        if (!areIds(hospitalId)) return [];
        return services.bedService.get(
          `/hospitals/${encodeURIComponent(hospitalId)}/transfers`,
          requestId,
        );
      },
      transferCheck(
        _parent,
        { transferId, bedId }: { transferId: string; bedId: string },
        { requestId, services },
      ) {
        if (!areIds(transferId, bedId)) return null;
        return services.bedService.get(
          `/transfers/${encodeURIComponent(transferId)}/check?bed_id=${encodeURIComponent(bedId)}`,
          requestId,
        );
      },
    },
    Mutation: {
      async admitPatient(
        _parent,
        { input }: { input: AdmitPatientInput },
        { requestId, services },
      ) {
        const notFound = { __typename: "AdmissionRefused", reason: "not_found", warnings: [] };
        if (!areIds(input.bedId, input.bedRequestId)) return notFound;
        const { status, body } = await services.bedService.post(
          `/beds/${encodeURIComponent(input.bedId)}/admissions`,
          { bed_request_id: input.bedRequestId, justification: input.justification ?? "" },
          requestId,
        );
        if (status === "not_found") return notFound;
        if (status === "done") {
          return { __typename: "PatientAdmitted", admissionId: (body as { id: string }).id };
        }
        const { detail, warnings } = body as { detail: string; warnings: string[] };
        return { __typename: "AdmissionRefused", reason: detail, warnings };
      },
      async blockBed(_parent, { input }: { input: BlockBedInput }, { requestId, services }) {
        if (!areIds(input.bedId)) return BED_NOT_FOUND;
        const answer = await services.bedService.post(
          `/beds/${encodeURIComponent(input.bedId)}/block`,
          { reason: input.reason, note: input.note ?? "" },
          requestId,
        );
        return blockResult("BedBlocked", answer);
      },
      async unblockBed(_parent, { bedId }: { bedId: string }, { requestId, services }) {
        if (!areIds(bedId)) return BED_NOT_FOUND;
        const path = `/beds/${encodeURIComponent(bedId)}/unblock`;
        return blockResult("BedUnblocked", await services.bedService.post(path, {}, requestId));
      },
      startCleaning: (_parent, { taskId }: { taskId: string }, context) =>
        takeCleaningStep(context, taskId, "start"),
      finishCleaning: (_parent, { taskId }: { taskId: string }, context) =>
        takeCleaningStep(context, taskId, "finish"),
      releaseBed: (_parent, { taskId }: { taskId: string }, context) =>
        takeCleaningStep(context, taskId, "release"),
      rejectCleaning: (_parent, { input }: { input: RejectCleaningInput }, context) =>
        takeCleaningStep(context, input.taskId, "reject", { note: input.note }),
      planDischarge: (_parent, { input }: { input: PlanDischargeInput }, context) =>
        changeAdmission(context, input.admissionId, "expected-discharge", { date: input.date }),
      orderDischarge: (_parent, { admissionId }: { admissionId: string }, context) =>
        changeAdmission(context, admissionId, "discharge"),
      cancelDischarge: (_parent, { input }: { input: CancelDischargeInput }, context) =>
        changeAdmission(context, input.admissionId, "discharge/cancel", { reason: input.reason }),
      confirmDeparture: (_parent, { input }: { input: ConfirmDepartureInput }, context) =>
        changeAdmission(context, input.admissionId, "departure", { reason: input.reason }),
      async reserveBed(_parent, { input }: { input: ReserveBedInput }, { requestId, services }) {
        if (!areIds(input.bedId, input.bedRequestId)) return RESERVATION_NOT_FOUND;
        const answer = await services.bedService.post(
          `/beds/${encodeURIComponent(input.bedId)}/reservation`,
          {
            bed_request_id: input.bedRequestId,
            reason: input.reason,
            minutes: input.minutes ?? null,
          },
          requestId,
        );
        return reservationResult(answer);
      },
      async cancelReservation(
        _parent,
        { input }: { input: CancelReservationInput },
        { requestId, services },
      ) {
        if (!areIds(input.reservationId)) return RESERVATION_NOT_FOUND;
        const path = `/reservations/${encodeURIComponent(input.reservationId)}/cancel`;
        return reservationResult(
          await services.bedService.post(path, { reason: input.reason }, requestId),
        );
      },
      async requestTransfer(
        _parent,
        { input }: { input: RequestTransferInput },
        { requestId, services },
      ) {
        if (!areIds(input.admissionId)) return TRANSFER_NOT_FOUND;
        const answer = await services.bedService.post(
          `/admissions/${encodeURIComponent(input.admissionId)}/transfers`,
          { needed_specialty: input.neededSpecialty ?? null, reason: input.reason },
          requestId,
        );
        return transferResult(answer);
      },
      async approveTransfer(
        _parent,
        { input }: { input: ApproveTransferInput },
        { requestId, services },
      ) {
        if (!areIds(input.transferId, input.bedId)) return TRANSFER_NOT_FOUND;
        const answer = await services.bedService.post(
          `/transfers/${encodeURIComponent(input.transferId)}/approve`,
          {
            bed_id: input.bedId,
            minutes: input.minutes ?? null,
            justification: input.justification ?? "",
          },
          requestId,
        );
        return transferResult(answer);
      },
      startTransfer: (_parent, { input }: { input: StartTransferInput }, context) =>
        changeTransfer(context, input.transferId, "start", {
          justification: input.justification ?? "",
        }),
      completeTransfer: (_parent, { input }: { input: { transferId: string } }, context) =>
        changeTransfer(context, input.transferId, "complete", {}),
      rejectTransfer: (_parent, { input }: { input: EndTransferInput }, context) =>
        changeTransfer(context, input.transferId, "reject", { reason: input.reason }),
      withdrawTransfer: (_parent, { input }: { input: EndTransferInput }, context) =>
        changeTransfer(context, input.transferId, "withdraw", { reason: input.reason }),
      cancelTransfer: (_parent, { input }: { input: EndTransferInput }, context) =>
        changeTransfer(context, input.transferId, "cancel", { reason: input.reason }),
    },
    BedTransfer: {
      admissionId: (transfer: { admission_id: string }) => transfer.admission_id,
      reservedUntil: (transfer: { reserved_until: string | null }) => transfer.reserved_until,
      transitStartedAt: (transfer: { transit_started_at?: string | null }) =>
        transfer.transit_started_at,
      expiredChoice: (transfer: { expired_choice: object | null }) => transfer.expired_choice,
      neededSpecialty: (transfer: { needed_specialty: string | null }) => transfer.needed_specialty,
      requestedBy: (transfer: { requested_by: string }) => transfer.requested_by,
      requestedAt: (transfer: { requested_at: string }) => transfer.requested_at,
      dischargeOrderedAt: (transfer: { discharge_ordered_at: string | null }) =>
        transfer.discharge_ordered_at,
      endedAt: (transfer: { ended_at: string | null }) => transfer.ended_at,
      endReason: (transfer: { end_reason: string | null }) => transfer.end_reason,
    },
    ExpiredChoice: {
      expiredAt: (choice: { expired_at: string }) => choice.expired_at,
    },
    BedPlace: {
      bedId: (place: { bed_id: string }) => place.bed_id,
      bedName: (place: { bed_name: string }) => place.bed_name,
      roomName: (place: { room_name: string }) => place.room_name,
      departmentName: (place: { department_name: string }) => place.department_name,
      floorId: (place: { floor_id: string }) => place.floor_id,
      floorName: (place: { floor_name: string }) => place.floor_name,
    },
    BedRequest: {
      neededSpecialty: (request: { needed_specialty: string | null }) => request.needed_specialty,
      requestedAt: (request: { requested_at: string }) => request.requested_at,
    },
    BedOccupant: {
      admissionId: (occupant: { admission_id: string }) => occupant.admission_id,
      expectedDischargeDate: (occupant: { expected_discharge_date: string | null }) =>
        occupant.expected_discharge_date,
      dischargeOrderedAt: (occupant: { discharge_ordered_at: string | null }) =>
        occupant.discharge_ordered_at,
      admittedAt: (occupant: { admitted_at: string }) => occupant.admitted_at,
    },
    BedReservation: {
      bedRequestId: (reservation: { bed_request_id: string }) => reservation.bed_request_id,
      reservedAt: (reservation: { reserved_at: string }) => reservation.reserved_at,
      expiresAt: (reservation: { expires_at: string }) => reservation.expires_at,
      transferId: (reservation: { transfer_id?: string | null }) => reservation.transfer_id,
      transitStartedAt: (reservation: { transit_started_at?: string | null }) =>
        reservation.transit_started_at,
    },
    HeldBed: {
      reservationId: (held: { reservation_id: string }) => held.reservation_id,
      bedId: (held: { bed_id: string }) => held.bed_id,
      expiresAt: (held: { expires_at: string }) => held.expires_at,
    },
    BedBlock: {
      startedAt: (block: { started_at: string }) => block.started_at,
    },
    CleaningTask: {
      bedId: (task: { bed_id: string }) => task.bed_id,
      bedName: (task: { bed_name: string }) => task.bed_name,
      roomName: (task: { room_name: string }) => task.room_name,
      departmentName: (task: { department_name: string }) => task.department_name,
      floorId: (task: { floor_id: string }) => task.floor_id,
      floorName: (task: { floor_name: string }) => task.floor_name,
      waitingSince: (task: { waiting_since: string }) => task.waiting_since,
      stepStartedAt: (task: { step_started_at: string }) => task.step_started_at,
      startedBy: (task: { started_by: string | null }) => task.started_by,
      rejectionNote: (task: { rejection_note: string | null }) => task.rejection_note,
    },
    Patient: {
      birthDate: (patient: { birth_date: string }) => patient.birth_date,
    },
    Room: {
      corridorSide: (room: { corridor_side: string }) => room.corridor_side,
    },
  },
});
