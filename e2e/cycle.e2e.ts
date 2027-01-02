import { blockAndUnblock, closeTheCycle } from "./cycle.ts";
import { test } from "./simulated-gateway.ts";

// The same steps of cycle.smoke.ts, so a mistake in them appears before the CI.
test("a bed goes from free to free only with the screens", async ({ page }) => {
  await closeTheCycle(page, "201-A", "Íris Modelo");
});

test("a bed is blocked and unblocked, and waits for cleaning", async ({ page }) => {
  await blockAndUnblock(page, "201-A");
});
