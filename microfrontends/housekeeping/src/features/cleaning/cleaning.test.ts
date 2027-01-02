import { expect, test } from "vitest";

import { afterStep, type CleaningTask, splitQueue, type WorkTask } from "./cleaning";

const task = (id: string, state: CleaningTask["state"], more: Partial<CleaningTask> = {}): CleaningTask => ({
  id,
  bedId: `bed-${id}`,
  bedName: "A",
  roomName: "201",
  departmentName: "UTI",
  floorId: "f2",
  floorName: "2º andar",
  state,
  waitingSince: "2027-01-04T10:00:00Z",
  stepStartedAt: "2027-01-04T10:00:00Z",
  rejectionNote: null,
  ...more,
});

test("who waits longer comes first, and a rejected cleaning keeps its place", () => {
  const queue = [
    task("new", "awaiting_cleaning", { waitingSince: "2027-01-04T11:00:00Z" }),
    task("rejected", "awaiting_cleaning", {
      waitingSince: "2027-01-04T09:00:00Z",
      stepStartedAt: "2027-01-04T12:00:00Z",
    }),
  ];

  expect(splitQueue(queue, null).waiting.map(({ id }) => id)).toEqual(["rejected", "new"]);
});

test("a cleaning is ordered by its own start, not by the wait before it", () => {
  const queue = [
    task("second", "cleaning", { stepStartedAt: "2027-01-04T12:00:00Z", waitingSince: "2027-01-04T08:00:00Z" }),
    task("first", "cleaning", { stepStartedAt: "2027-01-04T11:00:00Z" }),
  ];

  expect(splitQueue(queue, null).cleaning.map(({ id }) => id)).toEqual(["first", "second"]);
});

test("the floor leaves the other floors out of the three lists", () => {
  const queue = (["awaiting_cleaning", "cleaning", "awaiting_release"] as const).flatMap((state) => [
    task(`${state}-2`, state),
    task(`${state}-3`, state, { floorId: "f3" }),
  ]);

  const { waiting, cleaning, toRelease } = splitQueue(queue, "f3");

  expect([...waiting, ...cleaning, ...toRelease].map(({ id }) => id)).toEqual([
    "awaiting_cleaning-3",
    "cleaning-3",
    "awaiting_release-3",
  ]);
});

test("the reason of the rejection stays during the new cleaning, and leaves at its end", () => {
  const now = new Date("2027-01-04T12:00:00Z");
  const rejected = task("one", "awaiting_cleaning", { rejectionNote: "Piso molhado" }) as WorkTask;

  const started = afterStep(rejected, now);
  const finished = afterStep(started as WorkTask, now);

  expect(started).toMatchObject({ state: "cleaning", rejectionNote: "Piso molhado", stepStartedAt: now.toISOString() });
  expect(finished).toMatchObject({ state: "awaiting_release", rejectionNote: null });
});
