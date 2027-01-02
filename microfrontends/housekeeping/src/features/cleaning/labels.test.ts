import { expect, test } from "vitest";

import type { CleaningTask } from "./cleaning";
import { explain, waited } from "./labels";

const before: CleaningTask = {
  id: "t1",
  bedId: "b1",
  bedName: "A",
  roomName: "211",
  departmentName: "Enfermaria",
  floorId: "f2",
  floorName: "2º andar",
  state: "awaiting_cleaning",
  waitingSince: "2027-01-04T10:00:00Z",
  stepStartedAt: "2027-01-04T10:00:00Z",
  rejectionNote: null,
};

test.each([
  { name: "blocked", after: undefined, isBlocked: true, title: "O leito 211-A foi bloqueado." },
  { name: "gone for another reason", after: undefined, isBlocked: false, title: "O leito 211-A saiu da limpeza." },
  { name: "started", after: "cleaning", isBlocked: false, title: "A limpeza do leito 211-A já foi iniciada." },
  { name: "finished", after: "awaiting_release", isBlocked: false, title: "A limpeza do leito 211-A já foi concluída." },
  { name: "the same", after: "awaiting_cleaning", isBlocked: false, title: "Nada foi gravado." },
] as const)("says what happened to the bed: $name", ({ after, isBlocked, title }) => {
  const now = after && { ...before, state: after };

  expect(explain(before, now, isBlocked, "step_changed").title).toBe(title);
  // A lost answer leads to the same bed, so to the same news.
  expect(explain(before, now, isBlocked, null).title).toBe(title);
});

test("a cleaning that was finished and rejected is back in the queue", () => {
  const notice = explain({ ...before, state: "cleaning" }, before, false, "step_changed");

  expect(notice.title).toBe("A limpeza do leito 211-A foi reprovada.");
});

test.each([
  ["2027-01-04T12:00:30Z", "menos de 1 min"],
  ["2027-01-04T11:59:01Z", "menos de 1 min"],
  ["2027-01-04T11:59:00Z", "1 min"],
  ["2027-01-04T11:00:00Z", "1 h"],
  ["2027-01-04T10:25:00Z", "1 h 35 min"],
  ["2027-01-03T12:00:00Z", "1 dia"],
  ["2027-01-01T12:00:00Z", "3 dias"],
])("the wait since %s is %s", (since, text) => {
  expect(waited(since, new Date("2027-01-04T12:00:00Z"))).toBe(text);
});
