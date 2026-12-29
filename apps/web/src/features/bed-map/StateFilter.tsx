import { BED_STATES, type BedCount, type BedState } from "./bed-map";
import { STATES } from "./labels";
import { StateIcon } from "./StateIcon";

interface Props {
  count: BedCount;
  chosen: BedState | null;
  onChoose: (state: BedState | null) => void;
}

/** How many beds are in each state. Choosing one fades the other beds of the map. */
export function StateFilter({ count, chosen, onChoose }: Readonly<Props>) {
  const button = (state: BedState | null, total: number) => (
    <button
      key={state}
      type="button"
      data-state={state}
      aria-pressed={state === chosen}
      onClick={() => onChoose(state === chosen ? null : state)}
      className="focus-ring flex cursor-pointer flex-col rounded-2xl border border-transparent bg-filter px-4 py-3 text-left hover:bg-raised aria-pressed:border-content aria-pressed:bg-raised"
    >
      <span className="text-3xl font-light">{total}</span>{" "}
      <span className="flex gap-1.5 text-sm">
        {state && <StateIcon state={state} />}
        {state ? STATES[state].label : "Todos os leitos"}
      </span>
    </button>
  );
  return (
    <fieldset
      aria-label="Filtrar por estado"
      className="grid grid-cols-2 gap-1.5 rounded-card bg-surface p-2 shadow-lg sm:grid-cols-4 xl:grid-cols-8"
    >
      {button(null, count.total)}
      {BED_STATES.map((state) => button(state, count.byState[state]))}
    </fieldset>
  );
}
