/** What a person does with an empty bed. Rules: docs/domain/bed-states.md, section 2. */

import { type BedMapSource, type BedState, bedsOf } from "../bed-map/bed-map";

export type BlockReason = "maintenance" | "isolation" | "staff_shortage" | "other";

export interface BedBlock {
  reason: BlockReason;
  note: string | null;
  startedAt: string;
}

/** The cleaning goes by its own id: an old screen never releases a newer cleaning. */
export type Command =
  | { kind: "release"; taskId: string }
  | { kind: "reject"; taskId: string; note: string }
  | { kind: "block"; bedId: string; reason: BlockReason; note: string }
  | { kind: "unblock"; bedId: string };

export type Kind = Command["kind"];
/** These only ask, in the card. The others open a window, because they have fields. */
export type QuickCommand = Extract<Command, { kind: "release" | "unblock" }>;

/** How the bed is after each action. */
export const RESULT: Record<Kind, BedState> = {
  release: "available",
  reject: "awaiting_cleaning",
  block: "blocked",
  unblock: "awaiting_cleaning",
};

export type Refusal =
  | "step_changed"
  | "task_closed"
  | "bed_occupied"
  | "bed_reserved"
  | "already_blocked"
  | "not_blocked"
  | "note_required"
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
}

/** The state of the bed now. Null when it was not possible to read it. */
export async function readState(
  findFloor: BedMapSource["findFloor"],
  { bedId, floorId }: Target,
): Promise<BedState | null> {
  try {
    const { departments } = await findFloor(floorId);
    return bedsOf(departments).find(({ id }) => id === bedId)?.state ?? null;
  } catch {
    return null;
  }
}
