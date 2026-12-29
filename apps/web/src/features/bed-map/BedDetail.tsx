import type { Department } from "./bed-map";
import { bedLabel, KINDS, STATES } from "./labels";
import { StateIcon } from "./StateIcon";

interface Props {
  departments: Department[];
  bedId: string | null;
}

/** The chosen bed. On small screens it stays at the bottom, so it is visible next to the map. */
export function BedDetail({ departments, bedId }: Readonly<Props>) {
  const found = departments
    .flatMap((department) => department.rooms.map((room) => ({ department, room })))
    .flatMap(({ department, room }) => room.beds.map((bed) => ({ department, room, bed })))
    .find(({ bed }) => bed.id === bedId);

  return (
    <aside
      aria-live="polite"
      aria-label="Leito escolhido"
      data-state={found?.bed.state}
      className={`self-start rounded-card bg-surface p-6 lg:sticky lg:top-6 ${found ? "max-lg:sticky max-lg:bottom-4 max-lg:border max-lg:border-wall max-lg:p-4 max-lg:shadow-lg" : ""}`}
    >
      {found ? (
        <>
          <h2 className="text-2xl font-light">{bedLabel(found.room.name, found.bed.name)}</h2>
          <p className="mt-2 flex items-center gap-2">
            <StateIcon state={found.bed.state} />
            {STATES[found.bed.state].label}
          </p>
          <dl className="mt-4 grid grid-cols-3 gap-3 lg:grid-cols-1">
            {[
              ["Quarto", found.room.name],
              ["Área", found.department.name],
              ["Tipo", KINDS[found.bed.kind]],
            ].map(([term, value]) => (
              <div key={term}>
                <dt className="text-sm text-muted">{term}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <>
          <h2 className="text-lg font-medium">Nenhum leito escolhido</h2>
          <p className="mt-2 text-muted">Escolha um leito no mapa para ver os detalhes.</p>
        </>
      )}
    </aside>
  );
}
