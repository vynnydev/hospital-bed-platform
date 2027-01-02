import { type ReactNode, useCallback, useEffect, useRef } from "react";

import { type Answer, useAnswer } from "../../use-answer";
import type { Occupant } from "../admission/admission";
import { waitUntil } from "../admission/labels";
import type { BedActionsSource } from "../bed-actions/bed-actions";
import { dayText, momentText } from "../bed-actions/discharge-labels";
import { REASONS } from "../bed-actions/labels";

import type { BedState, CleaningTask, PlacedBed } from "./bed-map";
import { bedLabel, KINDS, STATES } from "./labels";
import { StateIcon } from "./StateIcon";

interface CardProps {
  /** Null when no bed is chosen. */
  state: BedState | null;
  /** Changes when the buttons of the same state are others. */
  version?: string;
  children: ReactNode;
}

/**
 * The card next to the map. On small screens it stays at the bottom, so it is visible with the map.
 * It is always the same element: a screen reader only reads the changes of an area that it already knows.
 */
export function BedCard({ state, version, children }: Readonly<CardProps>) {
  const card = useRef<HTMLElement>(null);
  const hasFocus = useRef(false);
  // The map reads itself again, and may take away the button that had the focus.
  useEffect(() => {
    if (!hasFocus.current || document.activeElement !== document.body) return;
    card.current?.querySelector("h2")?.focus({ preventScroll: true });
  }, [state, version]);
  return (
    <aside
      ref={card}
      aria-live="polite"
      aria-label="Leito escolhido"
      data-state={state ?? undefined}
      onFocus={() => {
        hasFocus.current = true;
      }}
      onBlur={({ relatedTarget }) => {
        // Without a new place, the element with the focus is gone from the page.
        if (relatedTarget) hasFocus.current = false;
      }}
      className={`self-start rounded-card bg-surface p-6 lg:sticky lg:top-6 ${state ? "max-lg:sticky max-lg:bottom-4 max-lg:max-h-[75dvh] max-lg:overflow-auto max-lg:border max-lg:border-wall max-lg:p-4 max-lg:shadow-lg" : ""}`}
    >
      {children}
    </aside>
  );
}

export const NoBedChosen = () => (
  <>
    <h2 className="text-lg font-medium">Nenhum leito escolhido</h2>
    <p className="mt-2 text-muted">Escolha um leito no mapa para ver os detalhes.</p>
  </>
);

interface Props {
  placed: PlacedBed;
  /** The cleaning of this bed. */
  task: CleaningTask | null;
  /** When the map was read. */
  now: Date;
  /** Null when the bed is not occupied. */
  occupant: Answer<Occupant | null> | null;
  actions: Pick<BedActionsSource, "findBlock">;
  onClose: () => void;
}

/** What is known about the chosen bed. */
export function BedDetail({ placed: { bed, room, department }, task, now, occupant, actions, onClose }: Readonly<Props>) {
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <h2 tabIndex={-1} className="focus-ring rounded text-2xl font-light">
          {bedLabel(room.name, bed.name)}
        </h2>
        <button
          type="button"
          aria-label="Fechar o leito"
          onClick={onClose}
          className="focus-ring -mt-1 -mr-1 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-raised"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 stroke-current stroke-2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <p className="mt-1 flex items-center gap-2">
        <StateIcon state={bed.state} />
        {STATES[bed.state].label}
      </p>
      <dl className="mt-3 grid grid-cols-3 gap-3 lg:grid-cols-1">
        <Fact term="Quarto">{room.name}</Fact>
        <Fact term="Área">{department.name}</Fact>
        <Fact term="Tipo">{KINDS[bed.kind]}</Fact>
      </dl>
      {occupant && <Stay occupant={occupant} now={now} />}
      {bed.state === "blocked" && <Block bedId={bed.id} actions={actions} />}
      {task && <Cleaning task={task} now={now} />}
    </>
  );
}

const Fact = ({ term, children }: Readonly<{ term: string; children: ReactNode }>) => (
  <div className="min-w-0">
    <dt className="text-sm text-muted">{term}</dt>
    <dd className="wrap-anywhere">{children}</dd>
  </div>
);

/** "0 min" says little. */
const ago = (now: Date, since: string) => `Há ${waitUntil(now, since).replace(/^0 min$/, "menos de 1 min")}`;

const FACTS = "mt-3 grid grid-cols-2 gap-3 lg:grid-cols-1";

/** The first fact of each step is how long it takes. */
function Cleaning({ task, now }: Readonly<{ task: CleaningTask; now: Date }>) {
  const inStep = ago(now, task.stepStartedAt);
  return (
    <dl className={FACTS}>
      {task.state === "awaiting_cleaning" && <Fact term="Espera">{ago(now, task.waitingSince)}</Fact>}
      {task.state === "cleaning" && <Fact term="Limpando">{inStep}</Fact>}
      {task.state === "awaiting_release" && <Fact term="Limpeza concluída">{inStep}</Fact>}
      {task.state === "awaiting_cleaning" && task.rejectionNote && (
        <Fact term={`Limpeza reprovada ${inStep.toLowerCase()}`}>{task.rejectionNote}</Fact>
      )}
    </dl>
  );
}

const DATE_AND_TIME = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });
const dateAndTime = (text: string) => DATE_AND_TIME.format(new Date(text));

function Block({ bedId, actions }: Readonly<{ bedId: string; actions: Props["actions"] }>) {
  const { findBlock } = actions;
  const answer = useAnswer(useCallback(() => findBlock(bedId), [findBlock, bedId]));
  return (
    <Found answer={answer} what="o motivo do bloqueio" nothing="Sem bloqueio registrado neste leito.">
      {({ reason, note, startedAt }) => (
        <dl className={FACTS}>
          <Fact term="Motivo">{REASONS[reason]}</Fact>
          <Fact term="Bloqueado desde">{dateAndTime(startedAt)}</Fact>
          {note && <Fact term="Detalhe">{note}</Fact>}
        </dl>
      )}
    </Found>
  );
}

function Stay({ occupant, now }: Readonly<{ occupant: Answer<Occupant | null>; now: Date }>) {
  return (
    <Found answer={occupant} what="o paciente" nothing="Sem paciente registrado neste leito.">
      {({ patient, admittedAt, expectedDischargeDate, dischargeOrderedAt }) => (
        <dl className={FACTS}>
          <Fact term="Paciente fictício">{patient.name}</Fact>
          <Fact term="Internação">{dateAndTime(admittedAt)}</Fact>
          <Fact term="Alta prevista">
            {expectedDischargeDate ? capital(dayText(expectedDischargeDate, now)) : "Sem data"}
          </Fact>
          {dischargeOrderedAt && <Fact term="Alta dada">{capital(momentText(dischargeOrderedAt, now))}</Fact>}
        </dl>
      )}
    </Found>
  );
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

interface FoundProps<Data> {
  answer: Answer<Data | null>;
  what: string;
  nothing: string;
  children: (data: Data) => ReactNode;
}

function Found<Data>({ answer, what, nothing, children }: Readonly<FoundProps<Data>>) {
  if (answer.status === "loading") return <p className="mt-3 text-muted">Buscando {what}…</p>;
  if (answer.status === "failed") {
    return (
      <p className="mt-3">
        Não foi possível ler {what}.{" "}
        <button type="button" onClick={answer.retry} className="focus-ring cursor-pointer underline">
          Tentar de novo
        </button>
      </p>
    );
  }
  return answer.data ? children(answer.data) : <p className="mt-3 text-muted">{nothing}</p>;
}
