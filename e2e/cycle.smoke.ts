import { test } from "@playwright/test";

import { blockAndUnblock, closeTheCycle } from "./cycle.ts";

// Nothing is simulated: built web apps, gateway, bed service and PostgreSQL.
// From the example data: two free beds of the second floor that no other test uses, and a patient without warnings.
test("a bed goes from free to free only with the screens, and everything is in the database", async ({ page }) => {
  await closeTheCycle(page, "218-A", "André Fictício");
});

test("a bed blocked and unblocked on the screen waits for cleaning in the database", async ({ page }) => {
  await blockAndUnblock(page, "210-A");
});
