import { type FormEvent, useEffect, useRef, useState } from "react";

import { WindowFooter } from "../../WindowFooter";
import type { BedState } from "../bed-map/bed-map";
import { STATES } from "../bed-map/labels";

import type { BedActionsSource, BlockReason, Command, Sent } from "./bed-actions";
import { ACTIONS, BLOCK_EFFECTS, REASONS, REFUSALS } from "./labels";

/** The limit of the service. */
const NOTE_LENGTH = 500;
const NOTE = "action-note";
const FIRST_REASON = "action-reason";

export type FormCommand = Extract<Command, { kind: "block" | "reject" }>;
/** What the window knows before the person writes. */
export type Form = { kind: "block"; bedId: string } | { kind: "reject"; taskId: string };

interface Props {
  form: Form;
  /** What was written before an answer was lost. */
  draft: FormCommand | null;
  title: string;
  state: BedState;
  departmentName: string;
  send: BedActionsSource["send"];
  /** Null when nothing was sent. */
  onClose: (result: { command: FormCommand; sent: Sent } | null) => void;
}

/** Blocks a bed or rejects a cleaning: the two actions that need a reason. */
export function ActionDialog({ form, draft, title, state, departmentName, send, onClose }: Readonly<Props>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState<BlockReason | null>(draft?.kind === "block" ? draft.reason : null);
  const [note, setNote] = useState(draft?.note ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  // Told only when the window is closed, so the focus goes back first. Refs, because it can close before React draws.
  const result = useRef<{ command: FormCommand; sent: Sent } | null>(null);
  const isWaiting = useRef(false);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const isBlock = form.kind === "block";
  const { verb, busy, who } = ACTIONS[form.kind];
  const isNoteRequired = !isBlock || reason === "other";

  function complain(text: string, fieldId: string) {
    setProblem(text);
    document.getElementById(fieldId)?.focus();
  }

  /** Null when something is missing, already said on the screen. */
  function commandOf(): FormCommand | null {
    const written = note.trim();
    if (isBlock && !reason) {
      complain("Escolha o motivo.", FIRST_REASON);
      return null;
    }
    if (isNoteRequired && !written) {
      complain(isBlock ? "Escreva o detalhe." : "Escreva o que precisa ser refeito.", NOTE);
      return null;
    }
    if (form.kind === "reject") return { ...form, note: written };
    return reason && { ...form, reason, note: written };
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (isWaiting.current) return;
    const command = commandOf();
    if (!command) return;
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
    } else if (sent.status === "refused" && sent.reason === "note_required") {
      complain(REFUSALS.note_required, NOTE);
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
            {verb}
          </h2>
          <p className="mt-1 text-muted">
            {title}, {STATES[state].label.toLowerCase()}. {departmentName}
          </p>
        </header>

        <fieldset disabled={isBusy} className="min-h-0 flex-1 overflow-auto px-6 pb-4 max-sm:px-4">
          <p className="mb-4">
            {isBlock ? BLOCK_EFFECTS[state] : "O leito volta para a fila, e a equipe de limpeza lê o motivo."}
          </p>
          {isBlock && (
            <Reasons
              chosen={reason}
              onChoose={(value) => {
                setReason(value);
                setProblem(null);
              }}
            />
          )}
          <label htmlFor={NOTE} className="font-medium">
            {isBlock ? "Detalhe" : "O que precisa ser refeito?"} {isNoteRequired ? "(obrigatório)" : "(opcional)"}
          </label>
          <textarea
            id={NOTE}
            rows={3}
            maxLength={NOTE_LENGTH}
            required={isNoteRequired}
            aria-describedby="action-note-help"
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              setProblem(null);
            }}
            className="focus-ring mt-1 w-full rounded-xl border border-muted bg-surface px-3 py-2"
          />
          <p id="action-note-help" className="text-sm text-muted">
            Não escreva dado pessoal nem de saúde. {note.length} de {NOTE_LENGTH} caracteres.
          </p>
          <p className="mt-4 text-sm text-muted">{who}</p>
        </fieldset>

        <WindowFooter
          problem={problem}
          isBusy={isBusy}
          action={isBusy ? busy : verb}
          onBack={() => dialog.current?.close()}
        />
      </form>
    </dialog>
  );
}

interface ReasonsProps {
  chosen: BlockReason | null;
  onChoose: (reason: BlockReason) => void;
}

const Reasons = ({ chosen, onChoose }: Readonly<ReasonsProps>) => (
  <fieldset className="mb-4">
    <legend className="mb-1 font-medium">Por que bloquear?</legend>
    {(Object.keys(REASONS) as BlockReason[]).map((reason, index) => (
      <label
        key={reason}
        className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl px-4 has-checked:bg-raised has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-content"
      >
        <input
          id={index === 0 ? FIRST_REASON : undefined}
          type="radio"
          name="block-reason"
          checked={reason === chosen}
          onChange={() => onChoose(reason)}
          className="size-4.5 accent-content outline-none"
        />
        {REASONS[reason]}
      </label>
    ))}
  </fieldset>
);
