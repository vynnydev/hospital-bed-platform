import { createSchema } from "graphql-yoga";

import type { ServiceClient } from "./service-client.ts";

export interface GatewayContext {
  requestId: string;
  services: { bedService: ServiceClient };
}

interface AdmitPatientInput {
  bedId: string;
  bedRequestId: string;
  justification?: string | null;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** An id becomes part of an address, so nothing but an id may pass. */
const areIds = (...ids: string[]) => ids.every((id) => UUID.test(id));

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
    }

    type Mutation {
      """
      Puts the patient of a request in a bed. Never repeated by the gateway.
      The error RESULT_UNKNOWN means it may have worked: read the bed before trying again.
      """
      admitPatient(input: AdmitPatientInput!): AdmitPatientResult!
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
    }

    type BedOccupant {
      patient: Patient!
      "ISO 8601."
      admittedAt: String!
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
    },
    BedRequest: {
      neededSpecialty: (request: { needed_specialty: string | null }) => request.needed_specialty,
      requestedAt: (request: { requested_at: string }) => request.requested_at,
    },
    BedOccupant: {
      admittedAt: (occupant: { admitted_at: string }) => occupant.admitted_at,
    },
    Patient: {
      birthDate: (patient: { birth_date: string }) => patient.birth_date,
    },
    Room: {
      corridorSide: (room: { corridor_side: string }) => room.corridor_side,
    },
  },
});
