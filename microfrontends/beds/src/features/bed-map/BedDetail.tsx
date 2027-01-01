import { useCallback } from "react";

import { useAnswer } from "../../use-answer";
import type { AdmissionSource } from "../admission/admission";

import { type Department, type PlacedBed, placedBedsOf } from "./bed-map";
import { bedLabel, KINDS, STATES } from "./labels";
import { StateIcon } from "./StateIcon";

interface Props {
  departments: Department[];
  bedId: string | null;
  admission: AdmissionSource;
  onAdmit: (placed: PlacedBed) => void;
}

/** The chosen bed. On small screens it stays at the bottom, so it is visible next to the map. */
export function BedDetail({ departments, bedId, admission, onAdmit }: Readonly<Props>) {
  const found = placedBedsOf(departments).find(({ bed }) => bed.id === bedId);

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
          {found.bed.state === "occupied" && (
            <Occupant key={found.bed.id} bedId={found.bed.id} admission={admission} />
          )}
          {found.bed.state === "available" && (
            <button
              type="button"
              onClick={() => onAdmit(found)}
              className="focus-ring mt-4 min-h-11 w-full cursor-pointer rounded-full bg-content px-5 text-page"
            >
              Internar paciente
            </button>
          )}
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

const DATE_AND_TIME = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

/** The name appears only here, never on the map. */
function Occupant({ bedId, admission }: Readonly<{ bedId: string; admission: AdmissionSource }>) {
  const { findOccupant } = admission;
  const occupant = useAnswer(useCallback(() => findOccupant(bedId), [findOccupant, bedId]));

  if (occupant.status === "loading") return <p className="mt-3 text-muted">Buscando o paciente…</p>;
  if (occupant.status === "failed") {
    return (
      <p className="mt-3">
        Não foi possível ler o paciente.{" "}
        <button type="button" onClick={occupant.retry} className="focus-ring cursor-pointer underline">
          Tentar de novo
        </button>
      </p>
    );
  }
  if (!occupant.data) return <p className="mt-3 text-muted">Sem paciente registrado neste leito.</p>;
  return (
    <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-1">
      <div>
        <dt className="text-sm text-muted">Paciente fictício</dt>
        <dd>{occupant.data.patient.name}</dd>
      </div>
      <div>
        <dt className="text-sm text-muted">Internação</dt>
        <dd>{DATE_AND_TIME.format(new Date(occupant.data.admittedAt))}</dd>
      </div>
    </dl>
  );
}
