import { afterEach, expect, test, vi } from "vitest";

import { gatewaySystemStatus } from "./gateway-system-status";

afterEach(() => {
  vi.unstubAllGlobals();
});

test.each([
  { name: "ready", answer: () => Response.json({ data: { systemStatus: { ready: true } } }), ready: true },
  { name: "not ready", answer: () => Response.json({ data: { systemStatus: { ready: false } } }), ready: false },
  { name: "errors with status 200", answer: () => Response.json({ data: null, errors: [{ message: "x" }] }), ready: false },
  { name: "gateway error", answer: () => new Response("", { status: 502 }), ready: false },
  { name: "network failure", answer: () => Promise.reject(new TypeError("offline")), ready: false },
])("ready is $ready when the answer is: $name", async ({ answer, ready }) => {
  vi.stubGlobal("fetch", vi.fn(async () => answer()));

  expect(await gatewaySystemStatus.isReady()).toBe(ready);
});
