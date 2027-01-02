import { afterEach, expect, test, vi } from "vitest";

import type { Command } from "./bed-actions";
import { gatewayBedActions } from "./gateway-bed-actions";

afterEach(() => {
  vi.unstubAllGlobals();
});

function answer(body: unknown) {
  const fetch = vi.fn<(url: string, init: { body: string }) => Promise<Response>>(() =>
    Promise.resolve(Response.json(body)),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
const release: Command = { kind: "release", taskId: "t1" };

test.each<{ command: Command; mutation: string; variables: object }>([
  { command: release, mutation: "releaseBed", variables: { taskId: "t1" } },
  {
    command: { kind: "reject", taskId: "t1", note: "Piso" },
    mutation: "rejectCleaning",
    variables: { taskId: "t1", note: "Piso" },
  },
  {
    command: { kind: "block", bedId: "b1", reason: "other", note: "Pintura" },
    mutation: "blockBed",
    variables: { bedId: "b1", reason: "other", note: "Pintura" },
  },
  { command: { kind: "unblock", bedId: "b1" }, mutation: "unblockBed", variables: { bedId: "b1" } },
  {
    command: { kind: "plan", admissionId: "a1", date: "2027-01-05" },
    mutation: "planDischarge",
    variables: { admissionId: "a1", date: "2027-01-05" },
  },
  { command: { kind: "unplan", admissionId: "a1" }, mutation: "date: null", variables: { admissionId: "a1" } },
  { command: { kind: "order", admissionId: "a1" }, mutation: "orderDischarge", variables: { admissionId: "a1" } },
  {
    command: { kind: "cancel", admissionId: "a1", reason: "Transporte" },
    mutation: "cancelDischarge",
    variables: { admissionId: "a1", reason: "Transporte" },
  },
  {
    command: { kind: "depart", admissionId: "a1", reason: "death" },
    mutation: "confirmDeparture",
    variables: { admissionId: "a1", reason: "death" },
  },
])("$command.kind sends $mutation once, with only its own data", async ({ command, mutation, variables }) => {
  const fetch = answer({ data: { result: { __typename: "Done" } } });

  expect(await gatewayBedActions.send(command)).toEqual({ status: "done" });
  expect(fetch).toHaveBeenCalledTimes(1);
  const sent = JSON.parse(fetch.mock.calls[0]?.[1].body ?? "") as { query: string; variables: unknown };
  expect(sent.query).toContain(mutation);
  expect(sent.variables).toEqual(variables);
});

test.each([
  {
    name: "a refusal",
    body: { data: { result: { __typename: "CleaningRefused", reason: "task_closed" } } },
    expected: { status: "refused", reason: "task_closed" },
  },
  {
    name: "a stopped service",
    body: { data: null, errors: [{ message: "x", extensions: { code: "SERVICE_UNAVAILABLE" } }] },
    expected: { status: "not_sent" },
  },
  {
    name: "a lost answer",
    body: { data: null, errors: [{ message: "x", extensions: { code: "RESULT_UNKNOWN" } }] },
    expected: { status: "unknown" },
  },
])("$name becomes $expected.status", async ({ body, expected }) => {
  answer(body);
  expect(await gatewayBedActions.send(release)).toEqual(expected);
});

test("a network failure is a doubt, never a refusal", async () => {
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("no connection")));
  expect(await gatewayBedActions.send(release)).toEqual({ status: "unknown" });
});
