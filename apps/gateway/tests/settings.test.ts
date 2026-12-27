import assert from "node:assert/strict";
import { test } from "node:test";

import { readSettings } from "../src/settings.ts";

test("reads the address of the services", () => {
  const settings = readSettings({ BED_SERVICE_URL: "http://127.0.0.1:8001/" });

  assert.equal(settings.services.bedService, "http://127.0.0.1:8001");
  assert.equal(settings.port, 8000);
});

for (const env of [
  {},
  { BED_SERVICE_URL: "bed-service" },
  { BED_SERVICE_URL: "http://127.0.0.1:8001", GATEWAY_PORT: "abc" },
]) {
  test(`refuses to start with ${JSON.stringify(env)}`, () => {
    assert.throws(() => readSettings(env), /must be/);
  });
}
