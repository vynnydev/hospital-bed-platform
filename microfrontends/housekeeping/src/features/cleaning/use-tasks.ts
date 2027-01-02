import { useCallback, useEffect, useRef, useState } from "react";

import type { CleaningSource, CleaningTask } from "./cleaning";

/** Our choice, to review with the use. */
export const READ_AGAIN_MS = 30_000;

/**
 * Keeps the queue up to date: when the page comes back to the screen and every 30 seconds, only while it is visible.
 * While `isPaused`, nothing changes by itself. A failure keeps the last queue, and `hasFailed` says that it is old.
 */
export function useTasks(
  { listTasks }: Pick<CleaningSource, "listTasks">,
  hospitalId: string,
  isPaused: boolean,
  /** Called just before the lists change. */
  onChange: () => void,
) {
  const [last, setLast] = useState<{ tasks: CleaningTask[]; readAt: Date } | null>(null);
  const [hasFailed, setFailed] = useState(false);
  const number = useRef(0);
  const now = useRef({ isPaused, onChange });
  useEffect(() => {
    now.current = { isPaused, onChange };
  });

  /** Null when it was not possible to read. An answer older than the last question changes nothing. */
  const read = useCallback(
    ({ isAutomatic = false } = {}): Promise<CleaningTask[] | null> => {
      number.current += 1;
      const mine = number.current;
      return listTasks(hospitalId)
        .catch(() => null)
        .then((tasks) => {
          if (mine !== number.current || (isAutomatic && now.current.isPaused)) return tasks;
          setFailed(tasks === null);
          if (tasks) {
            now.current.onChange();
            setLast({ tasks, readAt: new Date() });
          }
          return tasks;
        });
    },
    [listTasks, hospitalId],
  );

  useEffect(() => {
    void read();
    const readAgain = () => {
      if (document.visibilityState === "visible" && !now.current.isPaused) void read({ isAutomatic: true });
    };
    const timer = setInterval(readAgain, READ_AGAIN_MS);
    document.addEventListener("visibilitychange", readAgain);
    return () => {
      number.current += 1;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", readAgain);
    };
  }, [read]);

  /** Shows a saved change before the queue is read again. */
  const replace = useCallback((changed: CleaningTask) => {
    number.current += 1;
    setLast((current) =>
      current && { ...current, tasks: current.tasks.map((task) => (task.id === changed.id ? changed : task)) },
    );
  }, []);

  return { last, hasFailed, read, replace };
}
