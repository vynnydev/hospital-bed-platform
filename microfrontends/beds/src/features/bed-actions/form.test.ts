import { expect, test } from "vitest";

import type { Occupant } from "../admission/admission";

import { commandOf, type Draft, FIELDS, type Form, type FormCommand, startOf } from "./form";

const stay: Occupant = {
  admissionId: "a1",
  patient: { id: "p1", name: "Otto Modelo" },
  admittedAt: "2026-12-26T14:20:00Z",
  expectedDischargeDate: "2027-01-05",
  dischargeOrderedAt: null,
};
const plan: Form = { kind: "plan", stay };
const depart: Form = { kind: "depart", stay };

test.each<{ name: string; form: Form; draft: Partial<Draft>; expected: FormCommand }>([
  {
    name: "a block, with the text without spaces around",
    form: { kind: "block", bedId: "b1" },
    draft: { choice: "other", note: " Pintura " },
    expected: { kind: "block", bedId: "b1", reason: "other", note: "Pintura" },
  },
  { name: "a date", form: plan, draft: {}, expected: { kind: "plan", admissionId: "a1", date: "2027-01-05" } },
  { name: "the day of the admission", form: plan, draft: { date: "2026-12-26" }, expected: { kind: "plan", admissionId: "a1", date: "2026-12-26" } },
  { name: "no date", form: plan, draft: { choice: "remove" }, expected: { kind: "unplan", admissionId: "a1" } },
  {
    name: "a departure",
    form: depart,
    draft: { choice: "evasion" },
    expected: { kind: "depart", admissionId: "a1", reason: "evasion" },
  },
])("sends $name", ({ form, draft, expected }) => {
  expect(commandOf(form, { ...startOf(form, null), ...draft })).toEqual(expected);
});

test.each<{ name: string; form: Form; draft: Partial<Draft>; field: string }>([
  { name: "a block without a reason", form: { kind: "block", bedId: "b1" }, draft: {}, field: FIELDS.choice },
  { name: "another reason without the text", form: { kind: "block", bedId: "b1" }, draft: { choice: "other" }, field: FIELDS.note },
  { name: "a rejection with only spaces", form: { kind: "reject", taskId: "t1" }, draft: { note: "  " }, field: FIELDS.note },
  { name: "a cancellation without a reason", form: { kind: "cancel", stay }, draft: {}, field: FIELDS.note },
  { name: "a departure without a reason", form: depart, draft: {}, field: FIELDS.choice },
  { name: "half a date", form: plan, draft: { date: "" }, field: FIELDS.date },
  { name: "a date before the admission", form: plan, draft: { date: "2026-12-25" }, field: FIELDS.date },
])("$name stays in the window", ({ form, draft, field }) => {
  expect(commandOf(form, { ...startOf(form, null), ...draft })).toMatchObject({ field });
});

test("the discharge is already chosen only after it was ordered", () => {
  expect(startOf(depart, null).choice).toBeNull();
  const ordered = { ...stay, dischargeOrderedAt: "2027-01-02T16:40:00Z" };
  expect(startOf({ kind: "depart", stay: ordered }, null).choice).toBe("discharge");
});

test("what was written comes back after a lost answer", () => {
  expect(startOf(plan, { kind: "plan", admissionId: "a1", date: "2027-02-01" }).date).toBe("2027-02-01");
  expect(startOf(plan, { kind: "unplan", admissionId: "a1" }).choice).toBe("remove");
  expect(startOf({ kind: "cancel", stay }, { kind: "cancel", admissionId: "a1", reason: "x" }).note).toBe("x");
});
