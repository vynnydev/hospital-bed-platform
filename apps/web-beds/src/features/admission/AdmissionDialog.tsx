import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { type Answer, useAnswer } from "../../use-answer";
import type { BedMapSource, Hospital } from "../bed-map/bed-map";

import {
  type AdmissionSource,
  type BedPlace,
  type BedRequest,
  type Option,
  otherBedsFor,
  type Outcome,
  patientsFor,
  readBed,
  tryToAdmit,
} from "./admission";
import { AlertIcon } from "./AlertIcon";
import { describePatient, describePlace, placeInText, placeLabel, REFUSALS, waitUntil } from "./labels";
import { OptionCard, REASON_ID } from "./OptionCard";

/** What the person knows when the window closes. */
export type Closing =
  | { status: "admitted"; option: Option }
  | { status: "unknown"; option: Option }
  | { status: "nothing" };

interface Props {
  place: BedPlace;
  hospital: Hospital;
  source: AdmissionSource;
  findFloor: BedMapSource["findFloor"];
  onClose: (closing: Closing) => void;
}

interface Notice {
  title: string;
  text: string;
}

/** Chooses who goes to a free bed. The person decides: the order of the list is only the waiting time. */
export function AdmissionDialog({ place, hospital, source, findFloor, onClose }: Readonly<Props>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [now] = useState(() => new Date());

  // Set when the chosen bed was taken: the patient stays, and the person chooses another bed.
  const [lost, setLost] = useState<{ place: BedPlace; request: BedRequest } | null>(null);
  // The admission without an answer. While it is set, the only way forward is to read the bed.
  const [unanswered, setUnanswered] = useState<Option | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  // How it ends, told only when the window is closed, so the focus goes back first.
  // Null while an answer is on its way. It is a ref because the window can close before React draws again.
  const closing = useRef<Closing | null>({ status: "nothing" });

  const options = useAnswer(
    useCallback(
      () =>
        lost
          ? otherBedsFor(source, findFloor, hospital, lost.request, lost.place)
          : patientsFor(source, hospital.id, place),
      [source, findFloor, hospital, place, lost],
    ),
  );
  const list = options.status === "ready" ? options.data : [];
  const idOf = (option: Option) => (lost ? option.place.bed.id : option.request.id);
  const chosen = list.find((option) => idOf(option) === chosenId && !option.check.refusal);
  // The bed was taken between the map and this window.
  const isGone = !lost && list.some(({ check }) => check.refusal === "bed_not_available");
  const canConfirm = unanswered !== null || (list.length > 0 && !isGone);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  useEffect(() => title.current?.focus(), [lost, unanswered]);

  function choose(option: Option) {
    // The reason belongs to one patient in one bed.
    if (idOf(option) !== chosenId) setReason("");
    setChosenId(idOf(option));
    setProblem(null);
  }

  function settle(outcome: Outcome, option: Option) {
    setBusy(false);
    const { patient } = option.request;
    const label = placeInText(option.place);

    if (outcome.status === "admitted") {
      closing.current = { status: "admitted", option };
      dialog.current?.close();
      return;
    }
    if (outcome.status === "unknown") {
      closing.current = { status: "unknown", option };
      if (unanswered) setProblem("Ainda sem resposta. Confira de novo em instantes.");
      setUnanswered(option);
      return;
    }
    closing.current = { status: "nothing" };
    setUnanswered(null);

    if (outcome.status === "not_sent") {
      setProblem("Sistema indisponível. Nada foi gravado: tente de novo.");
      return;
    }
    if (outcome.status === "refused" && outcome.reason === "bed_not_available") {
      setNotice({
        title: `A internação de ${patient.name} não foi gravada.`,
        text: `O ${label} deixou de estar livre antes da confirmação.`,
      });
      setLost({ place: option.place, request: option.request });
      setChosenId(null);
      setReason("");
      return;
    }
    if (outcome.status === "not_saved") {
      setNotice({
        title: "A internação não foi gravada.",
        text: `Ninguém está no ${label}. Confira a escolha e confirme de novo.`,
      });
    } else {
      setNotice({
        title: `A internação de ${patient.name} não foi gravada.`,
        text: REFUSALS[outcome.reason],
      });
    }
    // Something changed in the hospital: the list and the warnings are read again.
    if (options.status === "ready") options.refresh();
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (isBusy) return;
    if (!unanswered) {
      if (!chosen) {
        setProblem(lost ? "Escolha um leito." : "Escolha um paciente.");
        return;
      }
      if (chosen.check.warnings.length > 0 && !reason.trim()) {
        setProblem("Escreva a justificativa para seguir com o alerta.");
        document.getElementById(REASON_ID)?.focus();
        return;
      }
    }
    // The fields are disabled while it waits, and would lose the focus.
    (event.nativeEvent as SubmitEvent).submitter?.focus();
    setProblem(null);
    setNotice(null);
    setBusy(true);
    closing.current = null;
    if (unanswered) settle(await readBed(source, unanswered), unanswered);
    else if (chosen) settle(await tryToAdmit(source, chosen, reason.trim()), chosen);
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="admission-title"
      // The answer matters: the window stays until it comes, even when the browser insists.
      onCancel={(event) => isBusy && event.preventDefault()}
      onClose={() => (closing.current ? onClose(closing.current) : dialog.current?.showModal())}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[min(41rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-card bg-surface text-content shadow-lg backdrop:bg-black/60 open:flex max-sm:m-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-screen max-sm:max-w-none max-sm:rounded-none"
    >
      <form noValidate onSubmit={confirm} className="flex min-h-0 flex-1 flex-col">
        <header className="px-6 pt-6 pb-3 max-sm:px-4 max-sm:pt-4">
          <h2 ref={title} id="admission-title" tabIndex={-1} className="text-2xl font-light outline-none">
            {titleOf(lost?.place ?? null, unanswered)}
          </h2>
          {!lost && !unanswered && (
            <p className="mt-1 text-muted">
              {placeLabel(place)}. {describePlace(place)}
            </p>
          )}
        </header>

        <div className="min-h-0 flex-1 overflow-auto px-6 pb-4 max-sm:px-4">
          {notice && !isGone && (
            <NoticeCard title={notice.title} role="alert">
              {notice.text}
            </NoticeCard>
          )}
          {unanswered ? (
            <NoticeCard title={`${unanswered.request.patient.name}, ${placeInText(unanswered.place)}`}>
              A resposta não chegou. A internação pode ter sido gravada ou não. Confira o leito antes de tentar
              de novo.
            </NoticeCard>
          ) : (
            <>
              {lost && (
                <p className="mb-3 rounded-2xl bg-raised px-4 py-3">
                  <strong className="block font-medium">{lost.request.patient.name}</strong>
                  <span className="text-sm">{describePatient(lost.request, now)}. Continua na sua escolha.</span>
                </p>
              )}
              <Options options={options} isEmpty={list.length === 0} isGone={isGone} hasLost={lost !== null}>
                <fieldset disabled={isBusy}>
                  <legend className="mb-1 font-medium">
                    {lost ? "Escolha outro leito livre" : "Quem vai para este leito?"}
                  </legend>
                  <p className="mb-2 text-sm text-muted">
                    {lost
                      ? "Os mais próximos vêm antes. A escolha é sua."
                      : "Pacientes fictícios, em ordem de espera. A escolha é sua."}
                  </p>
                  {list.map((option) => (
                    <OptionCard
                      key={idOf(option)}
                      option={option}
                      title={lost ? placeLabel(option.place) : option.request.patient.name}
                      description={
                        lost ? describePlace(option.place) : describePatient(option.request, now)
                      }
                      note={lost ? null : `Espera há ${waitUntil(now, option.request.requestedAt)}`}
                      isChosen={option === chosen}
                      onChoose={() => choose(option)}
                      reason={reason}
                      onReason={(text) => {
                        setReason(text);
                        setProblem(null);
                      }}
                    />
                  ))}
                </fieldset>
              </Options>
            </>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-wall px-6 py-4 max-sm:px-4">
          <p role="alert" className="flex flex-1 basis-48 items-start gap-2 empty:hidden max-sm:basis-full">
            {problem && (
              <>
                <AlertIcon />
                {problem}
              </>
            )}
          </p>
          <button
            type="button"
            aria-disabled={isBusy}
            onClick={() => !isBusy && dialog.current?.close()}
            className="focus-ring min-h-11 cursor-pointer rounded-full bg-raised px-5 aria-disabled:opacity-60 max-sm:grow max-sm:px-4"
          >
            Voltar ao mapa
          </button>
          {canConfirm && (
            <button
              type="submit"
              aria-disabled={isBusy}
              className="focus-ring min-h-11 cursor-pointer rounded-full bg-content px-5 text-page aria-disabled:opacity-60 max-sm:grow max-sm:px-4"
            >
              {actionOf(unanswered !== null, isBusy)}
            </button>
          )}
        </footer>
      </form>
    </dialog>
  );
}

function titleOf(lost: BedPlace | null, unanswered: Option | null) {
  if (unanswered) return "Não sabemos se a internação foi gravada";
  return lost ? `O ${placeInText(lost)} não está mais livre` : "Internar paciente";
}

function actionOf(isReading: boolean, isBusy: boolean) {
  if (isReading) return isBusy ? "Conferindo…" : "Conferir agora";
  return isBusy ? "Internando…" : "Confirmar internação";
}

interface OptionsProps {
  options: Answer<Option[]>;
  isEmpty: boolean;
  isGone: boolean;
  hasLost: boolean;
  children: ReactNode;
}

function Options({ options, isEmpty, isGone, hasLost, children }: Readonly<OptionsProps>) {
  if (options.status === "loading") return <output className="block py-6">Carregando…</output>;
  if (options.status === "failed") {
    return (
      <div className="py-4">
        <p role="alert">Sistema indisponível: não foi possível ler a lista.</p>
        <button
          type="button"
          onClick={options.retry}
          className="focus-ring mt-3 min-h-10 cursor-pointer rounded-full bg-raised px-5"
        >
          Tentar de novo
        </button>
      </div>
    );
  }
  if (isGone) return <p className="py-6">Este leito não está mais livre. Volte ao mapa e escolha outro.</p>;
  if (isEmpty) {
    return (
      <p className="py-6">
        {hasLost
          ? "Nenhum outro leito livre para este paciente agora."
          : "Ninguém espera leito agora."}
      </p>
    );
  }
  return children;
}

function NoticeCard({
  title,
  role,
  children,
}: Readonly<{ title: string; role?: "alert"; children: ReactNode }>) {
  return (
    <div role={role} className="mb-3 flex gap-3 rounded-2xl bg-notice px-4 py-3">
      <AlertIcon />
      <div>
        <p className="font-medium">{title}</p>
        <p>{children}</p>
      </div>
    </div>
  );
}
