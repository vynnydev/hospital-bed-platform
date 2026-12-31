import { afterEach, expect, test, vi } from "vitest";

import { gatewayAdmission } from "./gateway-admission";

afterEach(() => {
  vi.unstubAllGlobals();
});

function answer(body: () => Response | Promise<Response>) {
  const fetch = vi.fn<(url: string, init: { body: string }) => Promise<Response>>(async () => body());
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
const failure = (code?: string) => () =>
  Response.json({ data: null, errors: [{ message: "x", extensions: { code } }] });
const admitted = (admitPatient: unknown) => () => Response.json({ data: { admitPatient } });

test("all the checks go in one trip, and come back in the same order", async () => {
  const warned = { refusal: null, warnings: ["room_gender"] };
  const fetch = answer(() => Response.json({ data: { c1: warned, c0: null } }));

  const checks = await gatewayAdmission.check([
    { bedId: "b1", requestId: "q1" },
    { bedId: "b1", requestId: "q2" },
  ]);

  expect(checks).toEqual([{ refusal: "not_found", warnings: [] }, warned]);
  expect(fetch).toHaveBeenCalledTimes(1);
  const sent = JSON.parse(fetch.mock.calls[0]?.[1].body ?? "") as { variables: unknown };
  expect(sent.variables).toEqual({ bed0: "b1", request0: "q1", bed1: "b1", request1: "q2" });
});

test("without pairs, nothing is asked", async () => {
  const fetch = answer(failure());

  expect(await gatewayAdmission.check([])).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
});

test.each([
  { name: "admitted", body: admitted({ __typename: "PatientAdmitted" }), expected: { status: "admitted" } },
  {
    name: "a refusal",
    body: admitted({ __typename: "AdmissionRefused", reason: "bed_not_available" }),
    expected: { status: "refused", reason: "bed_not_available" },
  },
  { name: "SERVICE_UNAVAILABLE", body: failure("SERVICE_UNAVAILABLE"), expected: { status: "not_sent" } },
  { name: "BAD_USER_INPUT", body: failure("BAD_USER_INPUT"), expected: { status: "not_sent" } },
  { name: "RESULT_UNKNOWN", body: failure("RESULT_UNKNOWN"), expected: { status: "unknown" } },
  { name: "an error without a code", body: failure(), expected: { status: "unknown" } },
  { name: "HTTP 502", body: () => new Response("", { status: 502 }), expected: { status: "unknown" } },
  { name: "an answer that is not JSON", body: () => new Response("<"), expected: { status: "unknown" } },
  {
    name: "a network failure",
    body: () => Promise.reject(new TypeError("offline")),
    expected: { status: "unknown" },
  },
])("sending an admission: $name", async ({ body, expected }) => {
  const fetch = answer(body);

  expect(await gatewayAdmission.admit("b1", "q1", "")).toEqual(expected);
  expect(fetch).toHaveBeenCalledTimes(1);
});
