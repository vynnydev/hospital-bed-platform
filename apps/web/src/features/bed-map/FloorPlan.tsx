import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";

import { type Bed, type BedState, bedsOf, type Department, matchesFilter, type Room } from "./bed-map";
import { bedLabel, STATES } from "./labels";
import { type ArrowKey, DIRECTIONS, nearest } from "./nearest";
import { StateIcon } from "./StateIcon";

interface Props {
  departments: Department[];
  filter: BedState | null;
  chosenBed: string | null;
  onChoose: (bedId: string) => void;
}

/** The departments seen from above. Tab enters the map once, and the arrows walk through the beds. */
export function FloorPlan({ departments, filter, chosenBed, onChoose }: Readonly<Props>) {
  const map = useRef<HTMLDivElement>(null);
  const [lastFocused, setLastFocused] = useState<string | null>(null);

  const beds = bedsOf(departments);
  const isHere = (id: string | null) => beds.some((bed) => bed.id === id);
  const tabStop = [lastFocused, chosenBed].find(isHere) ?? beds[0]?.id;

  function walk(event: KeyboardEvent<HTMLElement>) {
    if (!(event.key in DIRECTIONS)) return;
    const buttons = [...(map.current?.querySelectorAll<HTMLElement>("[data-bed]") ?? [])];
    const from = buttons.indexOf(event.currentTarget);
    event.preventDefault();
    const boxes = buttons.map((button) => button.getBoundingClientRect());
    buttons[nearest(boxes, from, event.key as ArrowKey)]?.focus();
  }

  const roomView = (room: Room) => (
    <RoomView
      key={room.id}
      room={room}
      renderBed={(bed) => (
        <BedButton
          key={bed.id}
          bed={bed}
          label={bedLabel(room.name, bed.name)}
          isFaded={!matchesFilter(bed, filter)}
          isChosen={bed.id === chosenBed}
          isTabStop={bed.id === tabStop}
          onFocus={() => setLastFocused(bed.id)}
          onKeyDown={walk}
          onChoose={() => onChoose(bed.id)}
        />
      )}
    />
  );
  const side = (department: Department, corridorSide: Room["corridorSide"]) => (
    <div className="flex flex-wrap gap-y-px">
      {department.rooms.filter((room) => room.corridorSide === corridorSide).map(roomView)}
    </div>
  );

  return (
    <div ref={map} className="grid gap-6">
      {departments.map((department) => (
        <section key={department.id} aria-label={department.name}>
          <h2 className="mb-3 text-lg font-medium">{department.name}</h2>
          {department.rooms.length === 0 ? (
            <p className="text-muted">Nenhum quarto cadastrado nesta área.</p>
          ) : (
            <div className="overflow-hidden rounded-card border border-wall bg-floor">
              {side(department, "left")}
              <p className="border-y border-wall px-4 py-2 text-sm text-muted">Corredor</p>
              {side(department, "right")}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

interface RoomViewProps {
  room: Room;
  renderBed: (bed: Bed) => ReactNode;
}

function RoomView({ room, renderBed }: Readonly<RoomViewProps>) {
  // A room is as wide as the beds in it.
  const size = Math.max(room.beds.length, 1);
  return (
    <fieldset
      aria-label={`Quarto ${room.name}`}
      style={{ flex: `${size} 1 ${size * 5.75 + 1}rem` }}
      className="p-2 shadow-[1px_0_0_var(--wall),0_1px_0_var(--wall)]"
    >
      <h3 className="mb-2 px-1 text-sm text-muted">Quarto {room.name}</h3>
      <div className="flex gap-1.5">
        {room.beds.length ? room.beds.map(renderBed) : <p className="px-1 text-sm">Sem leitos</p>}
      </div>
    </fieldset>
  );
}

interface BedButtonProps {
  bed: Bed;
  label: string;
  isFaded: boolean;
  isChosen: boolean;
  isTabStop: boolean;
  onFocus: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onChoose: () => void;
}

function BedButton({
  bed,
  label,
  isFaded,
  isChosen,
  isTabStop,
  onFocus,
  onKeyDown,
  onChoose,
}: Readonly<BedButtonProps>) {
  const state = STATES[bed.state].label;
  const isExtra = bed.kind === "extra";
  return (
    <button
      type="button"
      data-bed={bed.id}
      data-state={bed.state}
      data-faded={isFaded || undefined}
      aria-pressed={isChosen}
      aria-label={`${label}, ${state.toLowerCase()}${isExtra ? ", extra" : ""}`}
      tabIndex={isTabStop ? 0 : -1}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      onClick={onChoose}
      className="focus-ring group flex min-w-0 flex-1 cursor-pointer scroll-mt-4 flex-col gap-1.5 rounded-2xl border border-transparent bg-surface p-1.5 text-xs hover:border-muted aria-pressed:border-content aria-pressed:bg-raised data-faded:bg-transparent data-faded:text-muted max-lg:scroll-mb-56"
    >
      <span className="text-center text-sm font-medium">
        {bed.name}
        {isExtra && <span className="font-normal"> · Extra</span>}
      </span>
      <span className="flex min-h-18 flex-1 flex-col items-center justify-center gap-1 rounded-xl bg-blanket px-0.5 text-center leading-tight group-data-faded:bg-transparent">
        <StateIcon state={bed.state} />
        {state}
      </span>
    </button>
  );
}
