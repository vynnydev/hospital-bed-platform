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
  { BED_SERVICE_URL: "file:///etc/passwd" },
  { BED_SERVICE_URL: "http://127.0.0.1:8001", GATEWAY_PORT: "abc" },
]) {
  test(`refuses to start with ${JSON.stringify(env)}`, () => {
    assert.throws(() => readSettings(env), /must be/);
  });
}

test("refuses a password in the address and does not repeat it", () => {
  assert.throws(
    () => readSettings({ BED_SERVICE_URL: "http://user:hidden@127.0.0.1:8001" }),
    (error: Error) => /without user or password/.test(error.message) && !/hidden/.test(error.message),
  );
});
