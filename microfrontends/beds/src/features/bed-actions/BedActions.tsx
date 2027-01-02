import { type ReactNode, useEffect, useRef } from "react";

import { AlertIcon } from "../../AlertIcon";
import type { Occupant } from "../admission/admission";
import type { BedState } from "../bed-map/bed-map";

import type { Kind, QuickCommand, Target } from "./bed-actions";
import { planLabel } from "./discharge-labels";
import { ACTIONS, MANAGER, type Notice, NURSING, QUESTIONS } from "./labels";
import type { Progress } from "./use-bed-actions";

const NOTICE = "bed-notice";
const CONFIRM = "bed-confirm";
const buttonOf = (kind: Kind) => `bed-${kind}`;

interface Props {
  state: BedState;
  /** Who is in the bed. Null while it is not known: nobody is discharged without it. */
  stay: Occupant | null;
  /** False when the cleaning could not be read: without its id, nobody releases or rejects it. */
  hasTask: boolean;
  progress: Progress | undefined;
  onAdmit: () => void;
  onChoose: (kind: Kind) => void;
  onCancel: () => void;
  onConfirm: (progress: Extract<Progress, { phase: "asking" }>) => void;
  onCheck: (progress: Extract<Progress, { phase: "unanswered" }>) => void;
}

/** What can be done with the chosen bed, and what happened with the last action. */
export function BedActions({
  state,
  stay,
  hasTask,
  progress,
  onAdmit,
  onChoose,
  onCancel,
  onConfirm,
  onCheck,
}: Readonly<Props>) {
  useFocusOn(progress);

  if (progress?.phase === "unanswered") {
    const { isChecking, hasFailed, command } = progress;
    return (
      <NoticeCard
        notice={{
          title: "Não sabemos se foi gravado.",
          text: `O sistema não respondeu a “${ACTIONS[command.kind].verb.toLowerCase()}”. Confira antes de tentar de novo.`,
        }}
      >
        <button
          type="button"
          aria-disabled={isChecking}
          onClick={() => !isChecking && onCheck(progress)}
          className={`${BUTTON} ${MAIN} mt-3`}
        >
          {isChecking ? "Conferindo…" : "Conferir agora"}
        </button>
        {hasFailed && (
          <p role="alert" className="mt-2">
            Ainda sem resposta. Confira de novo em instantes.
          </p>
        )}
      </NoticeCard>
    );
  }
  if (progress?.phase === "asking" || progress?.phase === "busy") {
    const asked = progress.phase === "asking" ? progress : null;
    return (
      <Question
        target={progress.target}
        kind={progress.phase === "busy" ? progress.kind : progress.command.kind}
        isBusy={!asked}
        onCancel={onCancel}
        onConfirm={() => asked && onConfirm(asked)}
      />
    );
  }

  const told = progress?.phase === "told" && isAbout(progress, state, stay) ? progress : null;
  // The map still shows the bed as it was: its actions are not for the bed of now.
  const isBehind = told !== null && told.now !== null && told.now !== state;
  return (
    <>
      {told && <NoticeCard notice={told.notice} />}
      {/* New buttons for each state: a focused "Liberar leito" never turns into "Internar paciente". */}
      {!isBehind && (
        <Choices
          key={`${state} ${Boolean(stay?.dischargeOrderedAt)}`}
          state={state}
          stay={stay}
          hasTask={hasTask}
          onAdmit={onAdmit}
          onChoose={onChoose}
        />
      )}
    </>
  );
}

/** A message about one patient is never shown with another one in the same bed. */
function isAbout(
  { before, now, command }: Extract<Progress, { phase: "told" }>,
  state: BedState,
  stay: Occupant | null,
) {
  if ("admissionId" in command && stay && stay.admissionId !== command.admissionId) return false;
  return state === before || state === now;
}

/** Each change takes the place of the button that was clicked, so the focus follows it. */
function useFocusOn(progress: Progress | undefined) {
  const last = useRef(progress);
  useEffect(() => {
    const before = last.current;
    last.current = progress;
    if (before?.phase === progress?.phase) return;
    if (progress?.phase === "asking") document.getElementById(CONFIRM)?.focus();
    else if (progress?.phase === "told" || progress?.phase === "unanswered") document.getElementById(NOTICE)?.focus();
    else if (!progress && before?.phase === "asking" && document.activeElement === document.body) {
      document.getElementById(buttonOf(before.command.kind))?.focus();
    }
  }, [progress]);
}

const isQuick = (kind: Kind): kind is QuickCommand["kind"] => kind in QUESTIONS;

interface QuestionProps {
  target: Target;
  kind: Kind;
  isBusy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function Question({ target, kind, isBusy, onCancel, onConfirm }: Readonly<QuestionProps>) {
  // The others were already confirmed in their window.
  if (!isQuick(kind)) return <p className="mt-4">{ACTIONS[kind].busy}</p>;
  const { ask, text, yes } = QUESTIONS[kind];
  return (
    <div className="mt-4">
      <div id="bed-question">
        <p className="font-medium">{ask(target)}</p>
        <p>{text}</p>
        <Who>{ACTIONS[kind].who}</Who>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {!isBusy && (
          <button type="button" onClick={onCancel} className={`${BUTTON} bg-raised`}>
            Ainda não
          </button>
        )}
        <button
          key="confirm"
          id={CONFIRM}
          type="button"
          aria-describedby="bed-question"
          aria-disabled={isBusy}
          onClick={onConfirm}
          className={`${BUTTON} ${MAIN}`}
        >
          {isBusy ? ACTIONS[kind].busy : yes}
        </button>
      </div>
    </div>
  );
}

type ChoicesProps = Pick<Props, "state" | "stay" | "hasTask" | "onAdmit" | "onChoose">;

/** The actions of each state, each group with who registers it. */
function Choices({ state, stay, hasTask, onAdmit, onChoose }: Readonly<ChoicesProps>) {
  const button = (kind: Kind, look = "bg-raised", label = ACTIONS[kind].verb) => (
    <button id={buttonOf(kind)} type="button" onClick={() => onChoose(kind)} className={`${BUTTON} ${look}`}>
      {label}
    </button>
  );
  switch (state) {
    case "available":
      return (
        <Group who={MANAGER}>
          <button type="button" onClick={onAdmit} className={`${BUTTON} ${MAIN}`}>
            Internar paciente
          </button>
          {button("block")}
        </Group>
      );
    case "awaiting_cleaning":
      return (
        <Group who={MANAGER} note="A equipe de limpeza inicia pela página Limpeza.">
          {button("block")}
        </Group>
      );
    case "cleaning":
      return (
        <Group who={MANAGER} note="A equipe de limpeza conclui pela página Limpeza.">
          {button("block")}
        </Group>
      );
    case "awaiting_release":
      return (
        <>
          {hasTask ? (
            <Group who={NURSING}>
              {button("release", MAIN)}
              {button("reject")}
            </Group>
          ) : (
            <p className="mt-3">Não foi possível ler a limpeza. Atualize o mapa para liberar ou reprovar.</p>
          )}
          <div className="mt-4 border-t border-wall">
            <Group who={MANAGER}>{button("block")}</Group>
          </div>
        </>
      );
    case "blocked":
      return <Group who={MANAGER}>{button("unblock", MAIN)}</Group>;
    case "reserved":
      return <p className="mt-3 text-muted">Separado para um paciente. Ainda não há ações nesta tela.</p>;
    case "occupied":
      if (!stay) return null;
      return stay.dischargeOrderedAt ? (
        <Group who={NURSING}>
          {button("depart", MAIN)}
          {button("cancel")}
        </Group>
      ) : (
        <Group who={NURSING}>
          {button("order", MAIN)}
          {button("depart")}
          {button("plan", "bg-raised", planLabel(stay))}
        </Group>
      );
  }
}

const Group = ({ who, note, children }: Readonly<{ who: string; note?: string; children: ReactNode }>) => (
  <div className="mt-4">
    <div className="flex flex-wrap gap-2">{children}</div>
    <Who>{who}</Who>
    {note && <p className="mt-1 text-sm text-muted">{note}</p>}
  </div>
);

const Who = ({ children }: Readonly<{ children: ReactNode }>) => (
  <p className="mt-2 text-sm text-muted">{children}</p>
);

function NoticeCard({ notice, children }: Readonly<{ notice: Notice; children?: ReactNode }>) {
  return (
    <div
      id={NOTICE}
      role="group"
      aria-label={notice.title}
      tabIndex={-1}
      className={`focus-ring mt-4 flex gap-3 rounded-2xl px-4 py-3 ${notice.isGood ? "bg-raised" : "bg-notice"}`}
    >
      {!notice.isGood && <AlertIcon />}
      <div className="min-w-0 grow">
        <p className="font-medium">{notice.title}</p>
        <p>{notice.text}</p>
        {children}
      </div>
    </div>
  );
}

const BUTTON =
  "focus-ring min-h-11 flex-auto cursor-pointer whitespace-nowrap rounded-full px-4 aria-disabled:cursor-default aria-disabled:opacity-60";
const MAIN = "bg-content text-page";
