import type { WorkTask } from "./cleaning";
import { Icon } from "./Icon";
import { ACTIONS, bedInText, bedLabel, waited, WHO } from "./labels";

/** The elements that receive the focus after each action. */
export const titleId = (taskId: string) => `bed-${taskId}`;
export const actionId = (taskId: string) => `action-${taskId}`;

interface Props {
  task: WorkTask;
  now: Date;
  phase: "idle" | "asking" | "busy";
  /** Another action is on its way, or waits to be checked. */
  isLocked: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export function TaskCard({ task, now, phase, isLocked, onAsk, onCancel, onConfirm }: Readonly<Props>) {
  const isCleaning = task.state === "cleaning";
  const action = ACTIONS[task.state];
  const askId = `ask-${task.id}`;
  return (
    <li data-task={task.id} data-state={task.state} className="rounded-card bg-surface p-5 data-[state=cleaning]:bg-tinted max-sm:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 id={titleId(task.id)} tabIndex={-1} className="focus-ring rounded text-2xl font-light">
          {bedLabel(task)}
        </h3>
        <p className="flex items-center gap-2">
          <Icon name={isCleaning ? "drop" : "clock"} className="stroke-icon" />
          {isCleaning
            ? `Limpando há ${waited(task.stepStartedAt, now)}`
            : `Espera há ${waited(task.waitingSince, now)}`}
        </p>
      </div>
      <p className={isCleaning ? "" : "text-muted"}>
        {task.departmentName}, {task.floorName}
      </p>
      {isCleaning && <p>Iniciada por {WHO}</p>}
      {task.rejectionNote && (
        <div className="mt-3 flex gap-3 rounded-2xl bg-notice px-4 py-3">
          <Icon name="back" className="mt-0.5 stroke-alert" />
          <p className="min-w-0 wrap-anywhere">
            <strong className="font-medium">
              {isCleaning ? "Tinha sido reprovada." : `Reprovada há ${waited(task.stepStartedAt, now)}.`}
            </strong>{" "}
            {task.rejectionNote}
          </p>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        {phase === "asking" && (
          <>
            <p id={askId} className="basis-full">
              {action.ask(bedInText(task))}
            </p>
            <button type="button" onClick={onCancel} className={`${BUTTON} ${isCleaning ? "bg-surface" : "bg-raised"}`}>
              Ainda não
            </button>
          </>
        )}
        {phase === "asking" ? (
          <button
            key="action"
            id={actionId(task.id)}
            type="button"
            aria-describedby={askId}
            onClick={onConfirm}
            className={`${BUTTON} bg-content text-page`}
          >
            {action.yes}
          </button>
        ) : (
          <button
            key="action"
            id={actionId(task.id)}
            type="button"
            aria-label={phase === "busy" ? undefined : `${action.verb} do ${bedInText(task)}`}
            aria-disabled={isLocked || phase === "busy"}
            onClick={() => !isLocked && phase === "idle" && onAsk()}
            className={`${BUTTON} ${isCleaning ? "bg-content text-page" : "bg-raised"}`}
          >
            {phase === "busy" ? action.busy : action.verb}
          </button>
        )}
      </div>
    </li>
  );
}

const BUTTON =
  "focus-ring min-h-13 flex-1 basis-32 cursor-pointer rounded-full px-4 text-lg aria-disabled:cursor-default aria-disabled:opacity-60";
