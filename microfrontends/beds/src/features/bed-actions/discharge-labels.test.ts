import { expect, test } from "vitest";

import type { Occupant } from "../admission/admission";

import type { Refusal, StayCommand, Target } from "./bed-actions";
import { admissionDay, dayText, explainStay, momentText } from "./discharge-labels";
import { REFUSALS } from "./labels";

const stay: Occupant = {
  admissionId: "a1",
  patient: { id: "p1", name: "Otto Modelo" },
  admittedAt: "2026-12-26T14:20:00Z",
  expectedDischargeDate: null,
  dischargeOrderedAt: null,
};
const target: Target = { bedId: "b1", floorId: "f1", name: "leito 203-A", state: "occupied", stay };
const ordered = { ...stay, dischargeOrderedAt: "2027-01-02T16:40:00Z" };
const order: StayCommand = { kind: "order", admissionId: "a1" };
const cancel: StayCommand = { kind: "cancel", admissionId: "a1", reason: "x" };
const plan: StayCommand = { kind: "plan", admissionId: "a1", date: "2030-01-05" };
const leave: StayCommand = { kind: "depart", admissionId: "a1", reason: "discharge" };

const SAME = "Nada foi gravado.";
const CHANGED = "A internação mudou antes da sua confirmação.";
const GONE = "O paciente não está mais no leito 203-A.";

test.each<{ name: string; command: StayCommand; now: Occupant | null; reason: Refusal | null; title: string }>([
  { name: "a lost order that was saved", command: order, now: ordered, reason: null, title: "A alta já está registrada." },
  { name: "a lost order that was not saved", command: order, now: stay, reason: null, title: SAME },
  {
    name: "an order after another one",
    command: order,
    now: ordered,
    reason: "discharge_already_ordered",
    title: "A alta já está registrada.",
  },
  {
    name: "a lost date that was saved",
    command: plan,
    now: { ...stay, expectedDischargeDate: "2030-01-05" },
    reason: null,
    title: "A alta prevista já é 05/01/2030.",
  },
  { name: "a date after the order", command: plan, now: ordered, reason: "discharge_already_ordered", title: CHANGED },
  {
    name: "a date taken away",
    command: { kind: "unplan", admissionId: "a1" },
    now: stay,
    reason: null,
    title: "A internação já está sem alta prevista.",
  },
  { name: "a cancellation already done", command: cancel, now: stay, reason: null, title: "A internação já está sem alta dada." },
  { name: "a lost departure that was not saved", command: leave, now: stay, reason: null, title: SAME },
  { name: "a lost departure, and the bed is empty", command: leave, now: null, reason: null, title: GONE },
  { name: "another patient in the same bed", command: leave, now: { ...stay, admissionId: "a2" }, reason: null, title: GONE },
  { name: "a change after the departure", command: order, now: null, reason: "admission_closed", title: GONE },
])("$name", ({ command, now, reason, title }) => {
  const notice = explainStay(command, target, { state: "occupied", stay: now }, reason);
  expect(notice.title).toBe(title);
  expect(notice.isGood).toBeUndefined();
  if (reason && title !== "A alta já está registrada.") expect(notice.text).toBe(REFUSALS[reason]);
});

test("the day of the admission is the one of the service, in Brasília", () => {
  expect(admissionDay("2026-12-26T02:00:00Z")).toBe("2026-12-25");
  expect(admissionDay("2026-12-26T14:20:00Z")).toBe("2026-12-26");
});

test.each([
  { day: "2027-01-02", text: "hoje, 02/01" },
  { day: "2027-01-05", text: "05/01" },
  { day: "2026-12-30", text: "30/12/2026" },
])("$day is read as $text", ({ day, text }) => {
  expect(dayText(day, new Date("2027-01-02T15:00:00Z"))).toBe(text);
});

test("a moment of today and one of another day", () => {
  const now = new Date("2027-01-02T20:00:00Z");
  expect(momentText("2027-01-02T16:40:00Z", now)).toMatch(/^hoje, às \d\d:40$/);
  expect(momentText("2027-01-01T16:40:00Z", now)).toMatch(/^01\/01, às \d\d:40$/);
});
