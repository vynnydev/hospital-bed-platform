import { expect, test } from "vitest";

import { type Bed, BED_STATES, countBeds, matchesFilter } from "./bed-map";

const bed = (state: Bed["state"], kind: Bed["kind"] = "inpatient"): Bed => ({
  id: `${kind}-${state}`,
  name: "A",
  kind,
  state,
});

test("the seven states add up to the total", () => {
  const count = countBeds([...BED_STATES.map((state) => bed(state)), bed("available", "observation")]);

  expect(count.total).toBe(8);
  expect(count.byState).toEqual({
    available: 2,
    reserved: 1,
    occupied: 1,
    awaiting_cleaning: 1,
    cleaning: 1,
    awaiting_release: 1,
    blocked: 1,
  });
  expect(count.idleExtras).toBe(0);
});

test.each(BED_STATES)("an extra bed that is %s counts only when occupied", (state) => {
  const extra = bed(state, "extra");
  const inUse = state === "occupied";

  const count = countBeds([extra]);

  expect(count.total).toBe(inUse ? 1 : 0);
  expect(count.byState[state]).toBe(inUse ? 1 : 0);
  expect(count.idleExtras).toBe(inUse ? 0 : 1);
  expect(matchesFilter(extra, state)).toBe(inUse);
  expect(matchesFilter(extra, null)).toBe(true);
});
