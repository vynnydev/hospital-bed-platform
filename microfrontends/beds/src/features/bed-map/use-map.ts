import { useEffect, useEffectEvent, useMemo } from "react";

import { useAnswer } from "../../use-answer";

import type { BedMapSource, CleaningTask, Floor } from "./bed-map";

/** Our choice, to review with the use. The cleaning queue has the same one. */
export const READ_AGAIN_MS = 30_000;

export interface MapRead {
  /** Null when the hospital has no floors. */
  floor: Floor | null;
  /** Null when only this part failed: the map is still useful without it. */
  tasks: CleaningTask[] | null;
  readAt: Date;
  /** The last try failed, so this is what was read before. */
  isOld: boolean;
}

/** After the first answer, a failure keeps the last one on the screen. */
export function keepLast(read: () => Promise<Omit<MapRead, "isOld">>): () => Promise<MapRead> {
  let last: Omit<MapRead, "isOld"> | null = null;
  return async () => {
    try {
      last = await read();
      return { ...last, isOld: false };
    } catch (error) {
      if (!last) throw error;
      return { ...last, isOld: true };
    }
  };
}

export function useMap(
  { findFloor, listTasks }: Pick<BedMapSource, "findFloor" | "listTasks">,
  hospitalId: string,
  floorId: string | undefined,
) {
  const read = useMemo(
    () =>
      keepLast(async () => {
        const [floor, tasks] = await Promise.all([
          floorId ? findFloor(floorId) : null,
          floorId ? listTasks(hospitalId).catch(() => null) : [],
        ]);
        return { floor, tasks, readAt: new Date() };
      }),
    [findFloor, listTasks, hospitalId, floorId],
  );
  return useAnswer(read);
}

/** When the page comes back to the screen and every 30 seconds, only while it is visible and not paused. */
export function useReadAgain(onRead: () => void, isPaused: boolean) {
  const readIfVisible = useEffectEvent(() => {
    if (document.visibilityState === "visible") onRead();
  });
  useEffect(() => {
    if (isPaused) return;
    const again = () => readIfVisible();
    const timer = setInterval(again, READ_AGAIN_MS);
    document.addEventListener("visibilitychange", again);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", again);
    };
  }, [isPaused]);
}
