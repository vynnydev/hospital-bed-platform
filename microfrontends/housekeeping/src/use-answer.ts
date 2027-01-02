import { useEffect, useState } from "react";

export type Answer<Data> =
  | { status: "loading" }
  | { status: "failed"; retry: () => void }
  /** `refresh` asks again and keeps this data on the screen until the new one comes. */
  | { status: "ready"; data: Data; refresh: () => void };

/**
 * Asks when the screen opens and again when `ask` changes, so `ask` must be stable.
 * An answer that arrives after the question changed is ignored.
 */
export function useAnswer<Data>(ask: () => Promise<Data>): Answer<Data> {
  const [attempt, setAttempt] = useState(0);
  const [last, setLast] = useState<{
    ask: () => Promise<Data>;
    attempt: number;
    result: { data: Data } | null;
  }>();

  useEffect(() => {
    let active = true;
    const keep = (result: { data: Data } | null) => {
      if (active) setLast({ ask, attempt, result });
    };
    ask().then(
      (data) => keep({ data }),
      () => keep(null),
    );
    return () => {
      active = false;
    };
  }, [ask, attempt]);

  const askAgain = () => setAttempt((current) => current + 1);
  if (last?.ask !== ask) return { status: "loading" };
  if (last.result) return { status: "ready", data: last.result.data, refresh: askAgain };
  return last.attempt === attempt ? { status: "failed", retry: askAgain } : { status: "loading" };
}
