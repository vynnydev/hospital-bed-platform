import { useEffect, useState } from "react";

export type Answer<Data> =
  | { status: "loading" }
  | { status: "failed"; retry: () => void }
  | { status: "ready"; data: Data };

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

  if (last?.ask !== ask || last.attempt !== attempt) return { status: "loading" };
  if (!last.result) return { status: "failed", retry: () => setAttempt(attempt + 1) };
  return { status: "ready", data: last.result.data };
}
