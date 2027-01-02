import { useState } from "react";

import type { BedMapSource, BedState } from "../bed-map/bed-map";

import type { Form, FormCommand } from "./ActionDialog";
import {
  type BedActionsSource,
  type Command,
  type Kind,
  type QuickCommand,
  readState,
  RESULT,
  type Sent,
  type Target,
} from "./bed-actions";
import { explain, type Notice, succeeded } from "./labels";

export type Progress =
  | { phase: "asking"; command: QuickCommand; target: Target }
  /** The window is open. */
  | { phase: "writing"; form: Form; draft: FormCommand | null; target: Target }
  | { phase: "busy"; kind: Kind }
  /** It may have been saved. Nothing else can be done with this bed before reading it. */
  | { phase: "unanswered"; command: Command; target: Target; isChecking: boolean; hasFailed: boolean }
  /** What happened. `now` is the state it talks about: null when it was not possible to read it. */
  | { phase: "told"; notice: Notice; before: BedState; now: BedState | null; command: Command };

/**
 * What is happening with each bed, by its id. It is not lost when the person looks at another bed.
 * `onSettled` runs when the map may be old.
 */
export function useBedActions(
  source: BedActionsSource,
  findFloor: BedMapSource["findFloor"],
  onSettled: () => void,
) {
  const [all, setAll] = useState<Record<string, Progress | undefined>>({});
  const put = (bedId: string, progress?: Progress) => setAll((current) => ({ ...current, [bedId]: progress }));

  /** Reads the bed to find out what happened. Nothing is sent again. */
  async function check(command: Command, target: Target, sent: Exclude<Sent, { status: "done" | "not_sent" }>) {
    const reason = sent.status === "refused" ? sent.reason : null;
    const now = await readState(findFloor, target);
    if (now === null && reason === null) {
      put(target.bedId, { phase: "unanswered", command, target, isChecking: false, hasFailed: true });
      return;
    }
    const notice = explain(command.kind, target, now ?? target.state, reason);
    put(target.bedId, { phase: "told", notice, before: target.state, now, command });
    onSettled();
  }

  /** What to do with each answer of the service. */
  async function settle(command: Command, target: Target, sent: Sent) {
    const { kind } = command;
    const tell = (notice: Notice, now: BedState) =>
      put(target.bedId, { phase: "told", notice, before: target.state, now, command });
    if (sent.status === "done") {
      tell(succeeded(kind, target), RESULT[kind]);
      onSettled();
    } else if (sent.status === "not_sent") {
      tell({ title: "Nada foi gravado.", text: "Sistema indisponível: tente de novo." }, target.state);
    } else if (sent.status === "unknown") {
      put(target.bedId, { phase: "unanswered", command, target, isChecking: false, hasFailed: false });
    } else {
      put(target.bedId, { phase: "busy", kind });
      await check(command, target, sent);
    }
  }

  return {
    progressOf: (bedId: string) => all[bedId],
    ask: (target: Target, command: QuickCommand) => put(target.bedId, { phase: "asking", command, target }),
    write: (target: Target, form: Form) =>
      put(target.bedId, { phase: "writing", form, draft: draftOf(all[target.bedId], form.kind), target }),
    /** Ends a question, a window or a message. What is on its way, or without an answer, stays. */
    dismiss(bedId: string) {
      const phase = all[bedId]?.phase;
      if (phase !== "busy" && phase !== "unanswered") put(bedId);
    },
    async confirm({ command, target }: Extract<Progress, { phase: "asking" }>) {
      put(target.bedId, { phase: "busy", kind: command.kind });
      await settle(command, target, await source.send(command));
    },
    settle,
    async checkAgain({ command, target }: Extract<Progress, { phase: "unanswered" }>) {
      put(target.bedId, { phase: "unanswered", command, target, isChecking: true, hasFailed: false });
      await check(command, target, { status: "unknown" });
    },
  };
}

/** After a lost answer that was not saved, the person does not write everything again. */
function draftOf(progress: Progress | undefined, kind: Form["kind"]): FormCommand | null {
  if (progress?.phase !== "told" || progress.now !== progress.before) return null;
  const { command } = progress;
  return (command.kind === "block" || command.kind === "reject") && command.kind === kind ? command : null;
}
