import { type ReactNode, useEffect, useState } from "react";

import { PageHeader } from "../../design/PageHeader";
import { useAnswer } from "../../use-answer";

import {
  afterStep,
  type CleaningSource,
  type Hospital,
  type Refusal,
  splitQueue,
  STEPS,
  type WorkState,
  type WorkTask,
} from "./cleaning";
import { Choices } from "./Choices";
import { Icon } from "./Icon";
import { bedInText, bedLabel, explain, type Notice, REFUSALS, timeOf, waited, WHO } from "./labels";
import { actionId, TaskCard, titleId } from "./TaskCard";
import { useTasks } from "./use-tasks";

/** The cleaning team sees only the place and the wait. */
export function QueuePage({ source }: Readonly<{ source: CleaningSource }>) {
  const hospitals = useAnswer(source.listHospitals);
  const [hospitalId, setHospitalId] = useState<string | null>(null);

  if (hospitals.status === "loading") return <Page><Card><output>Carregando a fila…</output></Card></Page>;
  if (hospitals.status === "failed") return <Page><Unavailable onRetry={hospitals.retry} /></Page>;
  const hospital = hospitals.data.find(({ id }) => id === hospitalId) ?? hospitals.data[0];
  if (!hospital) return <Page><Card>Nenhum hospital cadastrado.</Card></Page>;
  return (
    <HospitalQueue
      key={hospital.id}
      hospital={hospital}
      source={source}
      hospitalChoices={
        <Choices
          label="Hospital"
          options={hospitals.data.map(({ id, name }) => ({ value: id, name }))}
          chosen={hospital.id}
          onChoose={setHospitalId}
        />
      }
    />
  );
}

/** One action at a time. The state says which question was made, in case the bed changes meanwhile. */
type Action =
  | { phase: "idle" }
  | { phase: "asking"; taskId: string; state: WorkState }
  | { phase: "busy"; taskId: string }
  /** The answer was lost. The only way forward is to read the queue. */
  | { phase: "unanswered"; task: WorkTask; isChecking: boolean; hasFailed: boolean };

const IDLE: Action = { phase: "idle" };
const LINE_TITLE = "line-title";
const NOTICE = "notice";

interface HospitalQueueProps {
  hospital: Hospital;
  source: CleaningSource;
  hospitalChoices: ReactNode;
}

function HospitalQueue({ hospital, source, hospitalChoices }: Readonly<HospitalQueueProps>) {
  const [floorId, setFloorId] = useState<string | null>(null);
  const [action, setAction] = useState<Action>(IDLE);
  const [news, setNews] = useState<Notice | null>(null);
  /** Read aloud by a screen reader. */
  const [said, setSaid] = useState("");
  const [isRefreshing, setRefreshing] = useState(false);
  const moveFocus = useFocus();

  const { last, hasFailed, read, replace } = useTasks(source, hospital.id, action.phase !== "idle", () => {
    // The card with the focus may go to another list, or leave: the focus goes with it.
    const taskId = document.activeElement?.closest<HTMLElement>("[data-task]")?.dataset.task;
    if (taskId) moveFocus(document.activeElement?.id ?? "", titleId(taskId), LINE_TITLE);
  });

  /** The button that led to the news may be gone, so the focus goes to the news. */
  function tell(notice: Notice) {
    setNews(notice);
    moveFocus(NOTICE);
  }

  /** Reads the queue after a refusal or a lost answer, and tells what happened to the bed. */
  async function check(task: WorkTask, reason: Refusal | null) {
    const tasks = await read();
    if (!tasks) {
      if (reason) {
        tell({ title: "Nada foi gravado.", text: REFUSALS[reason] });
        setAction(IDLE);
      } else {
        setAction({ phase: "unanswered", task, isChecking: false, hasFailed: true });
      }
      return;
    }
    const after = tasks.find(({ id }) => id === task.id);
    const isBlocked = !after && (await source.isBlocked(task.bedId).catch(() => false));
    setAction(IDLE);
    tell(explain(task, after, isBlocked, reason));
  }

  async function confirm(task: WorkTask) {
    setNews(null);
    setAction({ phase: "busy", taskId: task.id });
    moveFocus(actionId(task.id));
    const sent = await source.send(STEPS[task.state].step, task.id);

    if (sent.status === "unknown") {
      setAction({ phase: "unanswered", task, isChecking: false, hasFailed: false });
      moveFocus(NOTICE);
      return;
    }
    if (sent.status === "refused") {
      await check(task, sent.reason);
      return;
    }
    setAction(IDLE);
    if (sent.status === "not_sent") {
      tell({ title: "Nada foi gravado.", text: "Sistema indisponível: tente de novo." });
      return;
    }
    const isStart = task.state === "awaiting_cleaning";
    replace(afterStep(task, new Date()));
    setSaid(
      isStart
        ? `Limpeza do ${bedInText(task)} iniciada.`
        : `Limpeza do ${bedInText(task)} concluída. A enfermagem vai conferir.`,
    );
    moveFocus(isStart ? titleId(task.id) : LINE_TITLE);
    void read();
  }

  async function refresh() {
    setRefreshing(true);
    setSaid("");
    const tasks = await read();
    setRefreshing(false);
    if (!tasks) return;
    setSaid("Lista atualizada.");
    // The question on the screen is over if the bed is not in that state any more.
    setAction((current) =>
      current.phase === "asking" && !tasks.some(({ id, state }) => id === current.taskId && state === current.state)
        ? IDLE
        : current,
    );
  }

  const controls = (
    <>
      {hospitalChoices}
      <Choices
        label="Andar"
        options={[{ value: null, name: "Todos" }, ...hospital.floors.map(({ id, name }) => ({ value: id, name }))]}
        chosen={floorId}
        onChoose={(id) => {
          setFloorId(id);
          if (action.phase === "asking") setAction(IDLE);
        }}
      />
    </>
  );

  if (!last) {
    return (
      <Page controls={controls}>
        {hasFailed ? <Unavailable onRetry={() => void read()} /> : <Card><output>Carregando a fila…</output></Card>}
      </Page>
    );
  }

  const { readAt } = last;
  const { waiting, cleaning, toRelease } = splitQueue(last.tasks, floorId);
  const floor = hospital.floors.find(({ id }) => id === floorId);
  const where = floor ? ` no ${floor.name}` : "";

  const card = (task: WorkTask) => {
    const isAsking = action.phase === "asking" && action.taskId === task.id && action.state === task.state;
    const isBusy = action.phase === "busy" && action.taskId === task.id;
    const freePhase = isAsking ? "asking" : "idle";
    return (
      <TaskCard
        key={task.id}
        task={task}
        now={readAt}
        phase={isBusy ? "busy" : freePhase}
        isLocked={action.phase === "busy" || action.phase === "unanswered"}
        onAsk={() => {
          setAction({ phase: "asking", taskId: task.id, state: task.state });
          moveFocus(actionId(task.id));
        }}
        onCancel={() => {
          setAction(IDLE);
          moveFocus(actionId(task.id));
        }}
        onConfirm={() => void confirm(task)}
      />
    );
  };

  return (
    <Page controls={controls}>
      <Card>
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          <Count name="Na fila" value={waiting.length} />
          <Count name="Em limpeza" value={cleaning.length} />
          <Count name="À espera da enfermagem" value={toRelease.length} />
        </dl>
        <p className="mt-3 text-muted">Você registra como {WHO}.</p>
        <Freshness
          readAt={readAt}
          hasFailed={hasFailed}
          isReading={isRefreshing}
          onRead={() => !isRefreshing && action.phase !== "busy" && void refresh()}
        />
      </Card>
      <output className="sr-only">{said}</output>

      {action.phase === "unanswered" && (
        <NoticeCard
          notice={{
            title: "Não sabemos se foi gravado.",
            text: `A resposta sobre o ${bedInText(action.task)} não chegou. Confira antes de tentar de novo.`,
          }}
        >
          <button
            type="button"
            aria-disabled={action.isChecking}
            onClick={() => {
              if (action.isChecking) return;
              setAction({ ...action, isChecking: true, hasFailed: false });
              void check(action.task, null);
            }}
            className="focus-ring mt-3 min-h-11 cursor-pointer rounded-full bg-content px-5 text-page aria-disabled:opacity-60"
          >
            {action.isChecking ? "Conferindo…" : "Conferir agora"}
          </button>
          {action.hasFailed && <p role="alert" className="mt-2">Ainda sem resposta. Confira de novo em instantes.</p>}
        </NoticeCard>
      )}
      {news && <NoticeCard notice={news} />}

      <div className="mt-8 grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section aria-labelledby="cleaning-title">
          <h2 id="cleaning-title" className="text-lg font-medium">Em limpeza ({cleaning.length})</h2>
          <p className="mb-3 text-muted">A que começou há mais tempo vem primeiro.</p>
          {cleaning.length > 0 ? (
            <ul className="grid gap-3">{cleaning.map(card)}</ul>
          ) : (
            <Empty>Nenhuma limpeza em andamento{where}.</Empty>
          )}
        </section>
        <div>
          <section aria-labelledby={LINE_TITLE}>
            <h2 id={LINE_TITLE} tabIndex={-1} className="focus-ring rounded text-lg font-medium">
              Na fila ({waiting.length})
            </h2>
            <p className="mb-3 text-muted">
              Conta desde a saída do paciente. O que espera há mais tempo vem primeiro.
            </p>
            {waiting.length > 0 ? (
              <ul className="grid gap-3">{waiting.map(card)}</ul>
            ) : (
              <Empty>Nenhum leito espera limpeza{where}. Quando um paciente sair, o leito aparece aqui.</Empty>
            )}
          </section>
          {toRelease.length > 0 && (
            <details className="mt-5">
              <summary className="focus-ring cursor-pointer rounded-xl px-1 py-3">
                Limpos, à espera da enfermagem ({toRelease.length})
              </summary>
              <ul className="divide-y divide-wall px-1">
                {toRelease.map((task) => (
                  <li key={task.id} className="flex flex-wrap justify-between gap-x-4 py-2">
                    <span>
                      <span className="block font-medium">{bedLabel(task)}</span>
                      <span className="text-sm text-muted">
                        {task.departmentName}, {task.floorName}
                      </span>
                    </span>
                    <span className="text-sm text-muted">há {waited(task.stepStartedAt, readAt)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
    </Page>
  );
}

/** Moves the focus after React draws: to the first of these ids that is on the page. */
function useFocus() {
  const [target, setTarget] = useState<string[] | null>(null);
  useEffect(() => {
    const element = target?.map((id) => document.getElementById(id)).find(Boolean);
    // Nothing moves when it is already there, so a screen reader does not repeat it.
    if (element && element !== document.activeElement) element.focus();
  }, [target]);
  return (...ids: string[]) => setTarget(ids);
}

interface FreshnessProps {
  readAt: Date;
  hasFailed: boolean;
  isReading: boolean;
  onRead: () => void;
}

/** How old the queue is. The button stays the same element, so it keeps the focus. */
function Freshness({ readAt, hasFailed, isReading, onRead }: Readonly<FreshnessProps>) {
  const time = timeOf(readAt);
  const action = hasFailed ? "Tentar de novo" : "Atualizar";
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      <p role="alert" className="flex gap-2 empty:hidden">
        {hasFailed && (
          <>
            <Icon name="alert" className="mt-0.5 stroke-alert" />
            Não foi possível atualizar. Os dados são das {time}.
          </>
        )}
      </p>
      {!hasFailed && <p className="text-muted">Atualizado às {time}</p>}
      <button
        type="button"
        aria-disabled={isReading}
        onClick={onRead}
        className="focus-ring flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-raised px-5 aria-disabled:opacity-60"
      >
        <Icon name="again" className="stroke-current" />
        {isReading ? "Atualizando…" : action}
      </button>
    </div>
  );
}

function NoticeCard({ notice, children }: Readonly<{ notice: Notice; children?: ReactNode }>) {
  return (
    <div
      id={NOTICE}
      role="group"
      aria-label={notice.title}
      tabIndex={-1}
      className="focus-ring mt-4 flex gap-3 rounded-card bg-notice px-6 py-4 shadow-lg max-sm:px-4"
    >
      <Icon name="alert" className="mt-0.5 stroke-alert" />
      <div>
        <p className="font-medium">{notice.title}</p>
        <p>{notice.text}</p>
        {children}
      </div>
    </div>
  );
}

const Count = ({ name, value }: Readonly<{ name: string; value: number }>) => (
  <div className="flex flex-col-reverse">
    <dt className="text-sm text-muted">{name}</dt>
    <dd className="text-3xl font-light">{value}</dd>
  </div>
);

const Empty = ({ children }: Readonly<{ children: ReactNode }>) => (
  <p className="rounded-card bg-surface p-6 text-center text-muted">{children}</p>
);

const Card = ({ children }: Readonly<{ children: ReactNode }>) => (
  <div className="rounded-card bg-surface p-6 shadow-lg max-sm:p-4">{children}</div>
);

function Page({ controls, children }: Readonly<{ controls?: ReactNode; children: ReactNode }>) {
  return (
    <>
      <PageHeader title="Limpeza">{controls}</PageHeader>
      <main className="page-width -mt-14 pb-8">{children}</main>
    </>
  );
}

function Unavailable({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <Card>
      <p role="alert">Sistema indisponível: verifique os serviços e o banco.</p>
      <button
        type="button"
        onClick={onRetry}
        className="focus-ring mt-4 min-h-10 cursor-pointer rounded-full bg-content px-5 text-page"
      >
        Tentar de novo
      </button>
    </Card>
  );
}
