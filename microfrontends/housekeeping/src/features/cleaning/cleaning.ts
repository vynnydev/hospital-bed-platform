export type CleaningState = "awaiting_cleaning" | "cleaning" | "awaiting_release";

export interface Hospital {
  id: string;
  name: string;
  floors: { id: string; name: string }[];
}

/** A bed that is not ready yet. It never says who was in the bed, or why they left. */
export interface CleaningTask {
  id: string;
  bedId: string;
  bedName: string;
  roomName: string;
  departmentName: string;
  floorId: string;
  floorName: string;
  state: CleaningState;
  /** Since the patient left. A rejected cleaning does not change it. */
  waitingSince: string;
  stepStartedAt: string;
  rejectionNote: string | null;
}

export type Step = "start" | "finish";

export type Refusal = "step_changed" | "task_closed" | "note_required" | "not_found";

export type Sent =
  | { status: "done" }
  | { status: "refused"; reason: Refusal }
  /** Surely not saved. */
  | { status: "not_sent" }
  /** It may have been saved: read the queue before trying again. */
  | { status: "unknown" };

export interface CleaningSource {
  listHospitals: () => Promise<Hospital[]>;
  listTasks: (hospitalId: string) => Promise<CleaningTask[]>;
  isBlocked: (bedId: string) => Promise<boolean>;
  send: (step: Step, taskId: string) => Promise<Sent>;
}

/** What the cleaning team does in each state. To release the bed is not with them. */
export const STEPS = {
  awaiting_cleaning: { step: "start", to: "cleaning" },
  cleaning: { step: "finish", to: "awaiting_release" },
} as const satisfies Partial<Record<CleaningState, { step: Step; to: CleaningState }>>;

export type WorkState = keyof typeof STEPS;
export type WorkTask = CleaningTask & { state: WorkState };

/** The three lists of the screen, each with the longest wait first. */
export function splitQueue(tasks: CleaningTask[], floorId: string | null) {
  const inState = <State extends CleaningState>(state: State, since: "waitingSince" | "stepStartedAt") =>
    tasks
      .filter(
        (task): task is CleaningTask & { state: State } =>
          task.state === state && (floorId === null || task.floorId === floorId),
      )
      .sort((a, b) => Date.parse(a[since]) - Date.parse(b[since]));
  return {
    waiting: inState("awaiting_cleaning", "waitingSince"),
    cleaning: inState("cleaning", "stepStartedAt"),
    toRelease: inState("awaiting_release", "stepStartedAt"),
  };
}

/** The task as the service left it, to show at once, before the queue is read again. */
export function afterStep<Task extends WorkTask>(task: Task, now: Date): CleaningTask {
  const { step, to } = STEPS[task.state];
  return {
    ...task,
    state: to,
    stepStartedAt: now.toISOString(),
    rejectionNote: step === "finish" ? null : task.rejectionNote,
  };
}
