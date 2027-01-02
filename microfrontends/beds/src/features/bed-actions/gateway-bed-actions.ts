import { queryGateway } from "../../gateway-client";
import { afterFailure } from "../../sent";

import type { BedActionsSource, BedBlock, Kind, Refusal } from "./bed-actions";

const BLOCK = "query ($bedId: ID!) { bedBlock(bedId: $bedId) { reason note startedAt } }";

const cleaningAnswer = "{ __typename ... on CleaningRefused { reason } }";
const bedAnswer = "{ __typename ... on BedChangeRefused { reason } }";
const stayAnswer = "{ __typename ... on DischargeRefused { reason } }";
const MUTATIONS: Record<Kind, string> = {
  release: `mutation ($taskId: ID!) { result: releaseBed(taskId: $taskId) ${cleaningAnswer} }`,
  reject: `mutation ($taskId: ID!, $note: String!) {
    result: rejectCleaning(input: { taskId: $taskId, note: $note }) ${cleaningAnswer}
  }`,
  block: `mutation ($bedId: ID!, $reason: BlockReason!, $note: String) {
    result: blockBed(input: { bedId: $bedId, reason: $reason, note: $note }) ${bedAnswer}
  }`,
  unblock: `mutation ($bedId: ID!) { result: unblockBed(bedId: $bedId) ${bedAnswer} }`,
  plan: `mutation ($admissionId: ID!, $date: String!) {
    result: planDischarge(input: { admissionId: $admissionId, date: $date }) ${stayAnswer}
  }`,
  unplan: `mutation ($admissionId: ID!) {
    result: planDischarge(input: { admissionId: $admissionId, date: null }) ${stayAnswer}
  }`,
  order: `mutation ($admissionId: ID!) { result: orderDischarge(admissionId: $admissionId) ${stayAnswer} }`,
  cancel: `mutation ($admissionId: ID!, $reason: String!) {
    result: cancelDischarge(input: { admissionId: $admissionId, reason: $reason }) ${stayAnswer}
  }`,
  depart: `mutation ($admissionId: ID!, $reason: DepartureReason!) {
    result: confirmDeparture(input: { admissionId: $admissionId, reason: $reason }) ${stayAnswer}
  }`,
};

export const gatewayBedActions: BedActionsSource = {
  async findBlock(bedId) {
    return (await queryGateway<{ bedBlock: BedBlock | null }>(BLOCK, { bedId })).bedBlock;
  },

  /** Never repeated here. */
  async send({ kind, ...variables }) {
    try {
      const { result } = await queryGateway<{ result: { reason?: Refusal } }>(MUTATIONS[kind], variables);
      return result.reason ? { status: "refused", reason: result.reason } : { status: "done" };
    } catch (error) {
      return afterFailure(error);
    }
  },
};
