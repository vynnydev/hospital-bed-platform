import { GatewayError, queryGateway } from "../../gateway-client";

import type { CleaningSource, CleaningTask, Hospital, Refusal, Sent, Step } from "./cleaning";

const HOSPITALS = "{ hospitals { id name floors { id name } } }";
const TASKS = `query ($hospitalId: ID!) {
  cleaningTasks(hospitalId: $hospitalId) {
    id bedId bedName roomName departmentName floorId floorName
    state waitingSince stepStartedAt rejectionNote
  }
}`;
// Only if there is a block: the reason is not for this screen.
const BLOCK = "query ($bedId: ID!) { bedBlock(bedId: $bedId) { id } }";

const answerOf = "{ __typename ... on CleaningRefused { reason } }";
const SEND: Record<Step, string> = {
  start: `mutation ($taskId: ID!) { result: startCleaning(taskId: $taskId) ${answerOf} }`,
  finish: `mutation ($taskId: ID!) { result: finishCleaning(taskId: $taskId) ${answerOf} }`,
};

/** With these, the gateway is sure that nothing was saved. */
const NEVER_SAVED = new Set(["SERVICE_UNAVAILABLE", "BAD_USER_INPUT"]);

export const gatewayCleaning: CleaningSource = {
  async listHospitals() {
    return (await queryGateway<{ hospitals: Hospital[] }>(HOSPITALS)).hospitals;
  },

  async listTasks(hospitalId) {
    return (await queryGateway<{ cleaningTasks: CleaningTask[] }>(TASKS, { hospitalId })).cleaningTasks;
  },

  async isBlocked(bedId) {
    return (await queryGateway<{ bedBlock: { id: string } | null }>(BLOCK, { bedId })).bedBlock !== null;
  },

  /** Never repeated here. Any doubt about the answer is "unknown", also when the network fails. */
  async send(step, taskId): Promise<Sent> {
    try {
      const { result } = await queryGateway<{
        result: { __typename: "CleaningStepTaken" } | { __typename: "CleaningRefused"; reason: Refusal };
      }>(SEND[step], { taskId });
      return result.__typename === "CleaningStepTaken"
        ? { status: "done" }
        : { status: "refused", reason: result.reason };
    } catch (error) {
      const code = error instanceof GatewayError ? error.code : undefined;
      return { status: code && NEVER_SAVED.has(code) ? "not_sent" : "unknown" };
    }
  },
};
