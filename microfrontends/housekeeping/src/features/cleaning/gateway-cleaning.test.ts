import { afterEach, expect, test, vi } from "vitest";

import { gatewayCleaning } from "./gateway-cleaning";

afterEach(() => vi.unstubAllGlobals());

function answer(body: () => Response | Promise<Response>) {
  const fetch = vi.fn<(url: string, init: { body: string }) => Promise<Response>>(async () => body());
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
const failure = (code?: string) => () =>
  Response.json({ data: null, errors: [{ message: "x", extensions: { code } }] });
const result = (value: unknown) => () => Response.json({ data: { result: value } });

test.each([
  { name: "saved", body: result({ __typename: "CleaningStepTaken" }), expected: { status: "done" } },
  {
    name: "a refusal",
    body: result({ __typename: "CleaningRefused", reason: "task_closed" }),
    expected: { status: "refused", reason: "task_closed" },
  },
  { name: "SERVICE_UNAVAILABLE", body: failure("SERVICE_UNAVAILABLE"), expected: { status: "not_sent" } },
  { name: "RESULT_UNKNOWN", body: failure("RESULT_UNKNOWN"), expected: { status: "unknown" } },
  { name: "an error without a code", body: failure(), expected: { status: "unknown" } },
  { name: "HTTP 502", body: () => new Response("", { status: 502 }), expected: { status: "unknown" } },
  {
    name: "a network failure",
    body: () => Promise.reject(new TypeError("offline")),
    expected: { status: "unknown" },
  },
])("taking a step is sent once: $name", async ({ body, expected }) => {
  const fetch = answer(body);

  expect(await gatewayCleaning.send("finish", "t1")).toEqual(expected);

  expect(fetch).toHaveBeenCalledTimes(1);
  const sent = JSON.parse(fetch.mock.calls[0]?.[1].body ?? "") as { query: string; variables: unknown };
  expect(sent.query).toContain("finishCleaning");
  expect(sent.variables).toEqual({ taskId: "t1" });
});

test.each([
  { bedBlock: { id: "k1" }, expected: true },
  { bedBlock: null, expected: false },
])("a bed is blocked only when it has a block", async ({ bedBlock, expected }) => {
  answer(() => Response.json({ data: { bedBlock } }));

  expect(await gatewayCleaning.isBlocked("b1")).toBe(expected);
});
