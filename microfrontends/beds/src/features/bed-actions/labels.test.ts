import { expect, test } from "vitest";

import { BED_STATES, type BedState } from "../bed-map/bed-map";

import { type Refusal, RESULT, type Target } from "./bed-actions";
import { explain, REFUSALS } from "./labels";

const target: Target = { bedId: "b1", floorId: "f1", name: "leito 212-A", state: "awaiting_release", stay: null };

test.each<{ name: string; now: BedState; reason: Refusal | null; title: string; text: string }>([
  {
    name: "nothing changed after a lost answer",
    now: "awaiting_release",
    reason: null,
    title: "Nada foi gravado.",
    text: "confirme de novo",
  },
  {
    name: "a refusal with the bed as before",
    now: "awaiting_release",
    reason: "task_closed",
    title: "Nada foi gravado.",
    text: REFUSALS.task_closed,
  },
  {
    name: "the bed is as the person wanted",
    now: "available",
    reason: "step_changed",
    title: "O leito 212-A já está no estado “livre”.",
    text: "Não precisa repetir.",
  },
  {
    name: "the bed went another way",
    now: "blocked",
    reason: null,
    title: "O leito 212-A mudou antes da sua confirmação.",
    text: "“bloqueado”, e não “aguardando liberação”",
  },
])("$name", ({ now, reason, title, text }) => {
  const notice = explain("release", target, now, reason);
  expect(notice.title).toBe(title);
  expect(notice.text).toContain(text);
  expect(notice.isGood).toBeUndefined();
});

test("the result of each action is a state of the map", () => {
  for (const state of Object.values(RESULT)) expect(BED_STATES).toContain(state);
});
