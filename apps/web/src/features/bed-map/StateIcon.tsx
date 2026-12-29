import type { BedState } from "./bed-map";
import { STATES } from "./labels";

/** Uses the colour of the state, set by `data-state` on it or on a parent. */
export function StateIcon({ state }: Readonly<{ state: BedState }>) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-4 shrink-0 fill-none stroke-icon stroke-2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={STATES[state].icon} />
    </svg>
  );
}
