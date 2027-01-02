import { useState } from "react";

import type { BedState } from "../bed-map/bed-map";

import {
  type BedActionsSource,
  type Command,
  type Kind,
  type Now,
  type QuickCommand,
  readNow,
  type Refusal,
  RESULT,
  type Sent,
  type Target,
} from "./bed-actions";
import { explainStay, savedStay } from "./discharge-labels";
import type { Form, FormCommand } from "./form";
import { explain, type Notice, succeeded } from "./labels";

export type Progress =
  | { phase: "asking"; command: QuickCommand; target: Target }
  /** The window is open. */
  | { phase: "writing"; form: Form; lost: FormCommand | null; target: Target }
  | { phase: "busy"; kind: Kind; target: Target }
  /** It may have been saved. Nothing else can be done with this bed before reading it. */
  | { phase: "unanswered"; command: Command; target: Target; isChecking: boolean; hasFailed: boolean }
  /** What happened. `now` is the state it talks about: null when it was not possible to read it. */
  | { phase: "told"; notice: Notice; before: BedState; now: BedState | null; command: Command; hasChanged: boolean };

/**
 * What is happening with each bed, by its id. It is not lost when the person looks at another bed.
 * `onSettled` runs when the map may be old.
 */
export function useBedActions(
  source: BedActionsSource,
  reads: Parameters<typeof readNow>[0],
  onSettled: () => void,
) {
  const [all, setAll] = useState<Record<string, Progress | undefined>>({});
  const put = (bedId: string, progress?: Progress) => setAll((current) => ({ ...current, [bedId]: progress }));

  /** Reads the bed to find out what happened. Nothing is sent again. */
  async function check(command: Command, target: Target, sent: Exclude<Sent, { status: "done" | "not_sent" }>) {
    const reason = sent.status === "refused" ? sent.reason : null;
    const now = await readNow(reads, target);
    if (now === null && reason === null) {
      put(target.bedId, { phase: "unanswered", command, target, isChecking: false, hasFailed: true });
      return;
    }
    const notice = explanationOf(command, target, now ?? target, reason);
    put(target.bedId, {
      phase: "told",
      notice,
      before: target.state,
      now: now?.state ?? null,
      command,
      hasChanged: now !== null && isChanged(target, now),
    });
    onSettled();
  }

  /** What to do with each answer of the service. */
  async function settle(command: Command, target: Target, sent: Sent) {
    const { kind } = command;
    const tell = (notice: Notice, now: BedState) =>
      put(target.bedId, {
        phase: "told",
        notice,
        before: target.state,
        now,
        command,
        hasChanged: sent.status === "done",
      });
    if (sent.status === "done") {
      tell("admissionId" in command ? savedStay(command) : succeeded(command.kind, target), RESULT[kind]);
      onSettled();
    } else if (sent.status === "not_sent") {
      tell({ title: "Nada foi gravado.", text: "Sistema indisponível: tente de novo." }, target.state);
    } else if (sent.status === "unknown") {
      put(target.bedId, { phase: "unanswered", command, target, isChecking: false, hasFailed: false });
    } else {
      put(target.bedId, { phase: "busy", kind, target });
      await check(command, target, sent);
    }
  }

  return {
    progressOf: (bedId: string) => all[bedId],
    ask: (target: Target, command: QuickCommand) => put(target.bedId, { phase: "asking", command, target }),
    write: (target: Target, form: Form) =>
      put(target.bedId, { phase: "writing", form, lost: lostOf(all[target.bedId], form), target }),
    /** Ends a question, a window or a message. What is on its way, or without an answer, stays. */
    dismiss(bedId: string) {
      const phase = all[bedId]?.phase;
      if (phase !== "busy" && phase !== "unanswered") put(bedId);
    },
    async confirm({ command, target }: Extract<Progress, { phase: "asking" }>) {
      put(target.bedId, { phase: "busy", kind: command.kind, target });
      await settle(command, target, await source.send(command));
    },
    settle,
    async checkAgain({ command, target }: Extract<Progress, { phase: "unanswered" }>) {
      put(target.bedId, { phase: "unanswered", command, target, isChecking: true, hasFailed: false });
      await check(command, target, { status: "unknown" });
    },
  };
}

const explanationOf = (command: Command, target: Target, now: Now, reason: Refusal | null) =>
  "admissionId" in command
    ? explainStay(command, target, now, reason)
    : explain(command.kind, target, now.state, reason);

const isChanged = (before: Now, now: Now) =>
  now.state !== before.state ||
  now.stay?.admissionId !== before.stay?.admissionId ||
  now.stay?.dischargeOrderedAt !== before.stay?.dischargeOrderedAt ||
  now.stay?.expectedDischargeDate !== before.stay?.expectedDischargeDate;

/** After a lost answer that was not saved, the person does not write everything again. */
function lostOf(progress: Progress | undefined, form: Form): FormCommand | null {
  if (progress?.phase !== "told" || progress.hasChanged) return null;
  const { command } = progress;
  if (command.kind === "release" || command.kind === "unblock" || command.kind === "order") return null;
  // Taking the date away is done in the same window as changing it.
  return (command.kind === "unplan" ? "plan" : command.kind) === form.kind ? command : null;
}
