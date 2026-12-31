import { defineConfig } from "@playwright/test";

import base from "./playwright.config.ts";

// This test writes to the database behind the gateway. Only scripts/smoke.sh knows that it is temporary.
if (process.env.SMOKE_DATABASE !== "temporary") {
  throw new Error("Este teste grava no banco e só roda pela CI, com scripts/smoke.sh.");
}

export default defineConfig({ ...base, testMatch: "**/*.smoke.ts" });
