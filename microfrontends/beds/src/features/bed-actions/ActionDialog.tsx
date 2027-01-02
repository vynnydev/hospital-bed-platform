import { type FormEvent, useEffect, useRef, useState } from "react";

import { WindowFooter } from "../../WindowFooter";
import type { BedState } from "../bed-map/bed-map";
import { STATES } from "../bed-map/labels";

import type { BedActionsSource, FieldRefusal, Refusal, Sent } from "./bed-actions";
import { planLabel } from "./discharge-labels";
import { Fields } from "./Fields";
import { commandOf, FIELD_OF, type Form, type FormCommand, type Problem, startOf } from "./form";
import { ACTIONS, REFUSALS } from "./labels";

interface Props {
  form: Form;
  /** What was written before an answer was lost. */
  lost: FormCommand | null;
  title: string;
  state: BedState;
  departmentName: string;
  send: BedActionsSource["send"];
  /** Null when nothing was sent. */
  onClose: (result: { command: FormCommand; sent: Sent } | null) => void;
}

const isFieldRefusal = (reason: Refusal): reason is FieldRefusal => reason in FIELD_OF;

/** The window of every action that has something to fill in. */
export function ActionDialog({ form, lost, title, state, departmentName, send, onClose }: Readonly<Props>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(() => startOf(form, lost));
  const [problem, setProblem] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  // Told only when the window is closed, so the focus goes back first. Refs, because it can close before React draws.
  const result = useRef<{ command: FormCommand; sent: Sent } | null>(null);
  const isWaiting = useRef(false);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const action = ACTIONS[form.kind === "plan" && draft.choice === "remove" ? "unplan" : form.kind];

  function complain({ problem: text, field }: Problem) {
    setProblem(text);
    document.getElementById(field)?.focus();
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (isWaiting.current) return;
    const command = commandOf(form, draft);
    if ("problem" in command) return complain(command);
    // The fields are disabled while it waits, and would lose the focus.
    (event.nativeEvent as SubmitEvent).submitter?.focus();
    setProblem(null);
    setBusy(true);
    isWaiting.current = true;
    const sent = await send(command);
    isWaiting.current = false;
    setBusy(false);
    if (sent.status === "not_sent") {
      setProblem("Sistema indisponível. Nada foi gravado: tente de novo.");
    } else if (sent.status === "refused" && isFieldRefusal(sent.reason)) {
      complain({ problem: REFUSALS[sent.reason], field: FIELD_OF[sent.reason] });
    } else {
      result.current = { command, sent };
      dialog.current?.close();
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="action-title"
      // The answer matters: the window stays until it comes, even when the browser insists.
      onCancel={(event) => isBusy && event.preventDefault()}
      onClose={() => (isWaiting.current ? dialog.current?.showModal() : onClose(result.current))}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[min(32rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-card bg-surface text-content shadow-lg backdrop:bg-black/60 open:flex max-sm:m-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-screen max-sm:max-w-none max-sm:rounded-none"
    >
      <form noValidate onSubmit={confirm} className="flex min-h-0 flex-1 flex-col">
        <header className="px-6 pt-6 pb-3 max-sm:px-4 max-sm:pt-4">
          <h2 id="action-title" tabIndex={-1} className="text-2xl font-light outline-none">
            {form.kind === "plan" ? planLabel(form.stay) : action.verb}
          </h2>
          <p className="mt-1 text-muted">
            {"stay" in form && `${form.stay.patient.name}. `}
            {title}, {STATES[state].label.toLowerCase()}. {departmentName}
          </p>
        </header>

        <fieldset disabled={isBusy} className="min-h-0 flex-1 overflow-auto px-6 pb-4 max-sm:px-4">
          <Fields
            form={form}
            draft={draft}
            state={state}
            onChange={(change) => {
              setDraft({ ...draft, ...change });
              setProblem(null);
            }}
          />
          <p className="mt-4 text-sm text-muted">{action.who}</p>
        </fieldset>

        <WindowFooter
          problem={problem}
          isBusy={isBusy}
          action={isBusy ? action.busy : action.verb}
          onBack={() => dialog.current?.close()}
        />
      </form>
    </dialog>
  );
}
