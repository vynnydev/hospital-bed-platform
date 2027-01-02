import type { Occupant } from "../admission/admission";

import type { BlockReason, Command, DepartureReason, FieldRefusal } from "./bed-actions";
import { admissionDay, dayText } from "./discharge-labels";
import { REFUSALS } from "./labels";

/** What the window knows before the person writes. */
export type Form =
  | { kind: "block"; bedId: string }
  | { kind: "reject"; taskId: string }
  | { kind: "plan" | "cancel" | "depart"; stay: Occupant };

export type FormCommand = Extract<
  Command,
  { kind: "block" | "reject" | "plan" | "unplan" | "cancel" | "depart" }
>;

export type Choice = BlockReason | DepartureReason | "change" | "remove";

/** What the person wrote. Each window uses only its own fields. */
export interface Draft {
  choice: Choice | null;
  note: string;
  /** YYYY-MM-DD, as the date field gives it. */
  date: string;
}

/** What is missing, and the field that gets the focus. */
export interface Problem {
  problem: string;
  field: string;
}

/** The ids of the fields. In a list of options, the first one that can be chosen. */
export const FIELDS = { choice: "action-choice", note: "action-note", date: "action-date" };

/** The refusals that the person solves without leaving the window. */
export const FIELD_OF: Record<FieldRefusal, string> = {
  note_required: FIELDS.note,
  reason_required: FIELDS.note,
  invalid_date: FIELDS.date,
};

/** How the window opens. `lost` is what was written before an answer was lost. */
export function startOf(form: Form, lost: FormCommand | null): Draft {
  return { choice: firstChoice(form), note: "", date: expectedOf(form), ...(lost && draftOf(lost)) };
}

const expectedOf = (form: Form) => (form.kind === "plan" && form.stay.expectedDischargeDate) || "";

function firstChoice(form: Form): Choice | null {
  if (form.kind === "plan") return "change";
  return form.kind === "depart" && form.stay.dischargeOrderedAt ? "discharge" : null;
}

function draftOf(command: FormCommand): Partial<Draft> {
  switch (command.kind) {
    case "block":
      return { choice: command.reason, note: command.note };
    case "reject":
      return { note: command.note };
    case "cancel":
      return { note: command.reason };
    case "plan":
      return { date: command.date };
    case "unplan":
      return { choice: "remove" };
    case "depart":
      return { choice: command.reason };
  }
}

/** What to send, or what is missing. */
export function commandOf(form: Form, draft: Draft): FormCommand | Problem {
  const note = draft.note.trim();
  switch (form.kind) {
    case "block":
      return blockOf(form.bedId, draft.choice as BlockReason | null, note);
    case "reject":
      return note ? { ...form, note } : { problem: "Escreva o que precisa ser refeito.", field: FIELDS.note };
    case "cancel":
      return note
        ? { kind: "cancel", admissionId: form.stay.admissionId, reason: note }
        : { problem: "Escreva o motivo para cancelar a alta.", field: FIELDS.note };
    case "depart":
      return draft.choice
        ? { kind: "depart", admissionId: form.stay.admissionId, reason: draft.choice as DepartureReason }
        : { problem: "Escolha o motivo da saída.", field: FIELDS.choice };
    case "plan":
      return planOf(form.stay, draft);
  }
}

function blockOf(bedId: string, reason: BlockReason | null, note: string): FormCommand | Problem {
  if (!reason) return { problem: "Escolha o motivo.", field: FIELDS.choice };
  if (reason === "other" && !note) return { problem: "Escreva o detalhe.", field: FIELDS.note };
  return { kind: "block", bedId, reason, note };
}

function planOf({ admissionId, admittedAt }: Occupant, { choice, date }: Draft): FormCommand | Problem {
  if (choice === "remove") return { kind: "unplan", admissionId };
  if (!date) return { problem: "Informe a data inteira.", field: FIELDS.date };
  const first = admissionDay(admittedAt);
  if (date < first) return { problem: `${REFUSALS.invalid_date} Ela foi em ${dayText(first)}.`, field: FIELDS.date };
  return { kind: "plan", admissionId, date };
}
