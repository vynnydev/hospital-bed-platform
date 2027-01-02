/** What a person does with the bed of the card. Rules: docs/domain/bed-states.md, sections 2 and 3. */

import type { AdmissionSource, Occupant } from "../admission/admission";
import { type BedMapSource, type BedState, bedsOf } from "../bed-map/bed-map";

export type BlockReason = "maintenance" | "isolation" | "staff_shortage" | "other";

/** Only the first one needs the discharge ordered before. */
export type DepartureReason = "discharge" | "withdrawal" | "evasion" | "external_transfer" | "death";

export interface BedBlock {
  reason: BlockReason;
  note: string | null;
  startedAt: string;
}

/**
 * The cleaning and the admission go by their own ids: an old screen never releases a newer cleaning,
 * and never sends the wrong patient away.
 */
export type Command =
  | { kind: "release"; taskId: string }
  | { kind: "reject"; taskId: string; note: string }
  | { kind: "block"; bedId: string; reason: BlockReason; note: string }
  | { kind: "unblock"; bedId: string }
  | StayCommand;

/** What changes how, or when, the patient leaves. */
export type StayCommand =
  | { kind: "plan"; admissionId: string; date: string }
  | { kind: "unplan"; admissionId: string }
  | { kind: "order"; admissionId: string }
  | { kind: "cancel"; admissionId: string; reason: string }
  | { kind: "depart"; admissionId: string; reason: DepartureReason };

export type Kind = Command["kind"];
/** These only ask, in the card. The others open a window, because they have fields. */
export type QuickCommand = Extract<Command, { kind: "release" | "unblock" | "order" }>;

/** How the bed is after each action. */
export const RESULT: Record<Kind, BedState> = {
  release: "available",
  reject: "awaiting_cleaning",
  block: "blocked",
  unblock: "awaiting_cleaning",
  plan: "occupied",
  unplan: "occupied",
  order: "occupied",
  cancel: "occupied",
  depart: "awaiting_cleaning",
};

/** The ones about something that the person wrote. */
export type FieldRefusal = "note_required" | "reason_required" | "invalid_date";

export type Refusal =
  | FieldRefusal
  | "step_changed"
  | "task_closed"
  | "bed_occupied"
  | "bed_reserved"
  | "already_blocked"
  | "not_blocked"
  | "admission_closed"
  | "bed_changed"
  | "discharge_not_ordered"
  | "discharge_already_ordered"
  | "not_found";

export type Sent =
  | { status: "done" }
  | { status: "refused"; reason: Refusal }
  /** Surely not saved. */
  | { status: "not_sent" }
  /** It may have been saved: read the bed before trying again. */
  | { status: "unknown" };

export interface BedActionsSource {
  findBlock: (bedId: string) => Promise<BedBlock | null>;
  /** Never a rejected promise: each case needs an answer. */
  send: (command: Command) => Promise<Sent>;
}

/** The bed as it was when the person decided. */
export interface Target {
  bedId: string;
  floorId: string;
  /** For the middle of a sentence. */
  name: string;
  state: BedState;
  /** Who was in it. */
  stay: Occupant | null;
}

/** The bed as it is now. */
export type Now = Pick<Target, "state" | "stay">;

/** Null when it was not possible to read it. */
export async function readNow(
  { findFloor, findOccupant }: Pick<BedMapSource, "findFloor"> & Pick<AdmissionSource, "findOccupant">,
  { bedId, floorId, stay }: Target,
): Promise<Now | null> {
  try {
    const [{ departments }, occupant] = await Promise.all([
      findFloor(floorId),
      stay ? findOccupant(bedId) : null,
    ]);
    const state = bedsOf(departments).find(({ id }) => id === bedId)?.state;
    return state ? { state, stay: occupant } : null;
  } catch {
    return null;
  }
}
