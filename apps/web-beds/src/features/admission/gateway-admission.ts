import { GatewayError, queryGateway } from "../../gateway-client";

import type { AdmissionSource, BedRequest, Check, Occupant, Refusal, Sent } from "./admission";

const REQUESTS = `query ($hospitalId: ID!) {
  bedRequests(hospitalId: $hospitalId) {
    id neededSpecialty requestedAt
    patient { id name birthDate gender }
  }
}`;
const OCCUPANT = `query ($bedId: ID!) {
  bedOccupant(bedId: $bedId) { admittedAt patient { id name } }
}`;
const ADMIT = `mutation ($bedId: ID!, $bedRequestId: ID!, $justification: String!) {
  admitPatient(input: { bedId: $bedId, bedRequestId: $bedRequestId, justification: $justification }) {
    __typename
    ... on AdmissionRefused { reason }
  }
}`;

/** With these, the gateway is sure that nothing was saved. */
const NEVER_SAVED = new Set(["SERVICE_UNAVAILABLE", "BAD_USER_INPUT"]);

export const gatewayAdmission: AdmissionSource = {
  async listRequests(hospitalId) {
    const answer = await queryGateway<{ bedRequests: BedRequest[] }>(REQUESTS, { hospitalId });
    return answer.bedRequests;
  },

  /** All the checks in one trip, each with its own name in the answer. */
  async check(pairs) {
    if (pairs.length === 0) return [];
    const names = pairs.flatMap((_, i) => [`$bed${i}: ID!`, `$request${i}: ID!`]).join(", ");
    const fields = pairs
      .map((_, i) => `c${i}: admissionCheck(bedId: $bed${i}, bedRequestId: $request${i}) { refusal warnings }`)
      .join("\n");
    const variables = Object.fromEntries(
      pairs.flatMap(({ bedId, requestId }, i) => [
        [`bed${i}`, bedId],
        [`request${i}`, requestId],
      ]),
    );
    const answer = await queryGateway<Record<string, Check | null>>(
      `query (${names}) { ${fields} }`,
      variables,
    );
    return pairs.map((_, i) => answer[`c${i}`] ?? { refusal: "not_found", warnings: [] });
  },

  /** Never repeated here. Any doubt about the answer is "unknown", also when the network fails. */
  async admit(bedId, requestId, justification): Promise<Sent> {
    try {
      const { admitPatient } = await queryGateway<{
        admitPatient:
          | { __typename: "PatientAdmitted" }
          | { __typename: "AdmissionRefused"; reason: Refusal };
      }>(ADMIT, { bedId, bedRequestId: requestId, justification });
      return admitPatient.__typename === "PatientAdmitted"
        ? { status: "admitted" }
        : { status: "refused", reason: admitPatient.reason };
    } catch (error) {
      const code = error instanceof GatewayError ? error.code : undefined;
      return { status: code && NEVER_SAVED.has(code) ? "not_sent" : "unknown" };
    }
  },

  async findOccupant(bedId) {
    return (await queryGateway<{ bedOccupant: Occupant | null }>(OCCUPANT, { bedId })).bedOccupant;
  },
};
