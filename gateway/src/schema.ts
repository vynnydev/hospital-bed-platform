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

const RESERVATION_NOT_FOUND = { __typename: "ReservationRefused", reason: "not_found" };

const BED_NOT_FOUND = { __typename: "BedChangeRefused", reason: "not_found" };

export const schema = createSchema<GatewayContext>({
  typeDefs: /* GraphQL */ `
    type Query {
      "Whether the platform can be used now."
      systemStatus: SystemStatus!
      "Every hospital, by name."
      hospitals: [Hospital!]!
      "A complete floor, in the order of the map. Null when it does not exist."
      floor(id: ID!): Floor
      "Patients waiting for a bed, by time of the request. The order is not a priority."
      bedRequests(hospitalId: ID!): [BedRequest!]!
      "What to show before admitting. Null when the bed or the request does not exist."
      admissionCheck(bedId: ID!, bedRequestId: ID!): AdmissionCheck
      "Who is in the bed now. Null when nobody is."
      bedOccupant(bedId: ID!): BedOccupant
      "Why the bed is out of use now. Null when it is not blocked."
      bedBlock(bedId: ID!): BedBlock
      "Who the bed is held for. Null when it is not reserved, or when the deadline passed."
      bedReservation(bedId: ID!): BedReservation
      """
      Beds that wait for cleaning, are in cleaning or wait for the release. Longest wait first.
      Never says who was in the bed, or why they left.
      """
      cleaningTasks(hospitalId: ID!): [CleaningTask!]!
    }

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
      unblockBed(bedId: ID!): UnblockBedResult!
      """
      The four steps of a cleaning task. Never repeated by the gateway.
      After RESULT_UNKNOWN, read cleaningTasks before trying again.
      """
      startCleaning(taskId: ID!): CleaningResult!
      finishCleaning(taskId: ID!): CleaningResult!
      "The bed is clean and checked, and can receive a patient."
      releaseBed(taskId: ID!): CleaningResult!
      "The bed goes back to the queue, in the same place."
      rejectCleaning(input: RejectCleaningInput!): CleaningResult!
      """
      Saves the estimate of the team, or removes it. Never repeated by the gateway, like the three below.
      After RESULT_UNKNOWN, read bedOccupant before trying again.
      """
      planDischarge(input: PlanDischargeInput!): DischargeResult!
      "Records the decision of the doctor. The patient is still in the bed."
      orderDischarge(admissionId: ID!): DischargeResult!
      cancelDischarge(input: CancelDischargeInput!): DischargeResult!
      "The patient left. The bed goes to cleaning, never straight to available."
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
    }

    input ReserveBedInput {
      bedId: ID!
      bedRequestId: ID!
      "Goes to the audit. At most 500 characters."
      reason: String!
      "From 1 minute to 24 hours. Two hours when it is not informed."
      minutes: Int
    }

    input CancelReservationInput {
      reservationId: ID!
      "Goes to the audit. At most 500 characters."
      reason: String!
    }

    union ReserveBedResult = BedReserved | ReservationRefused

    union CancelReservationResult = ReservationCancelled | ReservationRefused

    type BedReserved {
      reservationId: ID!
      "ISO 8601."
      expiresAt: String!
    }

    type ReservationCancelled {
      reservationId: ID!
    }

    type ReservationRefused {
      reason: ReservationRefusal!
    }

    enum ReservationRefusal {
      bed_not_available
      patient_already_admitted
      "The patient already has another bed reserved."
      patient_already_reserved
      different_hospital
      "It was used, cancelled, or its deadline passed."
      reservation_ended
      reason_required
      invalid_duration
      not_found
    }

    type BedReservation {
      id: ID!
      bedRequestId: ID!
      patient: Patient!
      reason: String!
      "ISO 8601."
      reservedAt: String!
      "ISO 8601. From this moment on, the bed is available."
      expiresAt: String!
    }

    "The bed held for a patient who waits."
    type HeldBed {
      reservationId: ID!
      bedId: ID!
      "ISO 8601."
      expiresAt: String!
    }

    input PlanDischargeInput {
      admissionId: ID!
      "YYYY-MM-DD. Null removes the date, and leaving the field out is refused."
      date: String
    }

    input CancelDischargeInput {
      admissionId: ID!
      "Goes to the audit. At most 500 characters."
      reason: String!
    }

    input ConfirmDepartureInput {
      admissionId: ID!
      reason: DepartureReason!
    }

    enum DepartureReason {
      "The only one that needs the discharge ordered before."
      discharge
      withdrawal
      evasion
      external_transfer
      death
    }

    union DischargeResult = DischargeSaved | DischargeRefused

    type DischargeSaved {
      admissionId: ID!
    }

    type DischargeRefused {
      reason: DischargeRefusal!
    }

    enum DischargeRefusal {
      "The patient already left."
      admission_closed
      "The patient went to another bed meanwhile."
      bed_changed
      discharge_not_ordered
      discharge_already_ordered
      reason_required
      "Before the day of the admission."
      invalid_date
      not_found
    }

    input RejectCleaningInput {
      taskId: ID!
      "What is missing. Goes to the audit. At most 500 characters."
      note: String!
    }

    union CleaningResult = CleaningStepTaken | CleaningRefused

    type CleaningStepTaken {
      bedState: BedState!
    }

    type CleaningRefused {
      reason: CleaningRefusal!
    }

    enum CleaningRefusal {
      "Somebody took this step before, or it is not time for it."
      step_changed
      "The bed was released or blocked."
      task_closed
      note_required
      not_found
    }

    type CleaningTask {
      id: ID!
      bedId: ID!
      bedName: String!
      roomName: String!
      departmentName: String!
      floorId: ID!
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

    input BlockBedInput {
      bedId: ID!
      reason: BlockReason!
      "Required when the reason is other. Goes to the audit. At most 500 characters."
      note: String
    }

    enum BlockReason {
      maintenance
      isolation
      staff_shortage
      other
    }

    union BlockBedResult = BedBlocked | BedChangeRefused

    union UnblockBedResult = BedUnblocked | BedChangeRefused

    type BedBlocked {
      blockId: ID!
    }

    type BedUnblocked {
      blockId: ID!
    }

    type BedChangeRefused {
      reason: BedChangeRefusal!
    }

    enum BedChangeRefusal {
      bed_occupied
      bed_reserved
      already_blocked
      not_blocked
      note_required
      not_found
    }

    type BedBlock {
      id: ID!
      reason: BlockReason!
      note: String
      "ISO 8601."
      startedAt: String!
    }

    input AdmitPatientInput {
      bedId: ID!
      bedRequestId: ID!
      "Required when there are warnings. Goes to the audit. At most 500 characters."
      justification: String
    }

    union AdmitPatientResult = PatientAdmitted | AdmissionRefused

    type PatientAdmitted {
      admissionId: ID!
    }

    type AdmissionRefused {
      reason: RefusalReason!
      "What needs a justification. Empty for the other reasons."
      warnings: [CompatibilityWarning!]!
    }

    type AdmissionCheck {
      "Why this admission is not possible, with or without a justification."
      refusal: RefusalReason
      warnings: [CompatibilityWarning!]!
    }

    enum RefusalReason {
      bed_not_available
      patient_already_admitted
      different_hospital
      "Another bed is reserved for the patient. That reservation is cancelled first."
      reserved_elsewhere
      justification_required
      not_found
    }

    enum CompatibilityWarning {
      room_gender
      department_specialty
    }

    type BedRequest {
      id: ID!
      patient: Patient!
      neededSpecialty: Specialty
      "ISO 8601."
      requestedAt: String!
      "Null when no bed is reserved for the patient."
      reservation: HeldBed
    }

    type BedOccupant {
      admissionId: ID!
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
      gender: Gender!
    }

    "As informed by the patient."
    enum Gender {
      female
      male
      other
      not_informed
    }

    enum Specialty {
      intensive_care
      internal_medicine
      surgery
      pediatrics
    }

    type SystemStatus {
      "True only when every service is ready."
      ready: Boolean!
      services: [ServiceStatus!]!
    }

    type ServiceStatus {
      name: String!
      ready: Boolean!
    }

    type Hospital {
      id: ID!
      name: String!
      floors: [FloorSummary!]!
    }

    "A floor in the list of a hospital. What is inside it comes from the floor query."
    type FloorSummary {
      id: ID!
      name: String!
      "0 is the ground floor."
      level: Int!
    }

    type Floor {
      id: ID!
      name: String!
      "0 is the ground floor."
      level: Int!
      departments: [Department!]!
    }

    type Department {
      id: ID!
      name: String!
      rooms: [Room!]!
    }

    type Room {
      id: ID!
      name: String!
      corridorSide: CorridorSide!
      beds: [Bed!]!
    }

    type Bed {
      id: ID!
      name: String!
      kind: BedKind!
      state: BedState!
    }

    enum CorridorSide {
      left
      right
    }

    enum BedKind {
      inpatient
      observation
      extra
    }

    enum BedState {
      available
      reserved
      occupied
      awaiting_cleaning
      cleaning
      awaiting_release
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
