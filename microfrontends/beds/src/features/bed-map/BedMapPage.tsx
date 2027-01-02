import { type ReactNode, useEffect, useRef, useState } from "react";

import { PageHeader } from "../../design/PageHeader";
import { type Answer, useAnswer } from "../../use-answer";
import type { AdmissionSource, BedPlace } from "../admission/admission";
import { AdmissionDialog, type Closing } from "../admission/AdmissionDialog";
import { placeInText } from "../admission/labels";
import type { BedActionsSource } from "../bed-actions/bed-actions";
import { type Progress, useBedActions } from "../bed-actions/use-bed-actions";

import {
  type BedCount,
  type BedMapSource,
  type BedState,
  bedsOf,
  countBeds,
  type Hospital,
  placedBedsOf,
} from "./bed-map";
import { BedCard, NoBedChosen } from "./BedDetail";
import { Choices } from "./Choices";
import { ActionWindow, ChosenBed } from "./ChosenBed";
import { FloorPlan } from "./FloorPlan";
import { Freshness } from "./Freshness";
import { STATES } from "./labels";
import { StateFilter } from "./StateFilter";
import { useMap, useReadAgain } from "./use-map";
import { useOccupant } from "./use-occupant";

interface Props {
  source: BedMapSource;
  admission: AdmissionSource;
  actions: BedActionsSource;
}

export function BedMapPage({ source, admission, actions }: Readonly<Props>) {
  const hospitals = useAnswer(source.listHospitals);
  const [hospitalId, setHospitalId] = useState<string | null>(null);

  if (hospitals.status !== "ready") {
    return (
      <Page>
        <Waiting answer={hospitals} />
      </Page>
    );
  }
  const hospital = hospitals.data.find(({ id }) => id === hospitalId) ?? hospitals.data[0];
  if (!hospital) {
    return (
      <Page>
        <Card>Nenhum hospital cadastrado.</Card>
      </Page>
    );
  }
  return (
    <HospitalMap
      hospital={hospital}
      source={source}
      admission={admission}
      actions={actions}
      hospitalChoices={
        <Choices
          label="Hospital"
          options={hospitals.data.map(({ id, name }) => ({ value: id, name }))}
          chosen={hospital.id}
          onChoose={setHospitalId}
        />
      }
    />
  );
}

interface HospitalMapProps {
  hospital: Hospital;
  source: BedMapSource;
  admission: AdmissionSource;
  actions: BedActionsSource;
  hospitalChoices: ReactNode;
}

/** While one of these is on the screen, the map does not change by itself. */
const WAITS_FOR_SOMEONE = new Set<Progress["phase"] | undefined>([
  "asking",
  "writing",
  "busy",
  "unanswered",
]);

function HospitalMap({ hospital, source, admission, actions, hospitalChoices }: Readonly<HospitalMapProps>) {
  // Ids that are not in the hospital or floor on the screen are ignored.
  const [chosenFloor, setChosenFloor] = useState<string | null>(null);
  const [chosenDepartment, setChosenDepartment] = useState<string | null>(null);
  const [chosenBed, setChosenBed] = useState<string | null>(null);
  const [filter, setFilter] = useState<BedState | null>(null);
  const [admitting, setAdmitting] = useState<BedPlace | null>(null);
  const [news, setNews] = useState<string | null>(null);

  const floorId = (hospital.floors.find(({ id }) => id === chosenFloor) ?? hospital.floors[0])?.id;
  const { findFloor } = source;
  const map = useMap(source, hospital.id, floorId);
  const all = (map.status === "ready" && map.data.floor?.departments) || [];
  const department = all.find(({ id }) => id === chosenDepartment);
  const departments = department ? [department] : all;
  const beds = bedsOf(departments);
  const count = countBeds(beds);
  const placed = placedBedsOf(departments).find(({ bed }) => bed.id === chosenBed) ?? null;

  const occupant = useOccupant(admission, placed);
  function readAgain() {
    if (map.status === "ready") map.refresh();
    if (occupant?.status === "ready") occupant.refresh();
    if (occupant?.status === "failed") occupant.retry();
  }
  const bedActions = useBedActions(
    actions,
    { findFloor, findOccupant: admission.findOccupant },
    readAgain,
  );
  const progress = placed ? bedActions.progressOf(placed.bed.id) : undefined;

  useReadAgain(readAgain, admitting !== null || WAITS_FOR_SOMEONE.has(progress?.phase));

  function choose(bedId: string | null) {
    setNews(null);
    if (chosenBed) bedActions.dismiss(chosenBed);
    setChosenBed(bedId);
  }

  function finishAdmission(closing: Closing) {
    setAdmitting(null);
    // Whatever happened, the map shows what is saved now.
    readAgain();
    if (closing.status === "nothing") return;
    const { place, request } = closing.option;
    // The patient may have gone to a bed on another floor.
    setChosenFloor(place.floor.id);
    if (place.floor.id !== floorId || place.department.id !== chosenDepartment) setChosenDepartment(null);
    setChosenBed(place.bed.id);
    const where = `${request.patient.name}, ${placeInText(place)}`;
    setNews(
      closing.status === "admitted"
        ? `Internação gravada: ${where}.`
        : `Internação sem resposta: ${where}. Veja na ficha do leito se o paciente está nele antes de tentar de novo.`,
    );
  }

  const controls = (
    <>
      {hospitalChoices}
      {floorId && (
        <Choices
          label="Andar"
          options={hospital.floors.map(({ id, name }) => ({ value: id, name }))}
          chosen={floorId}
          onChoose={(id) => {
            choose(null);
            setChosenFloor(id);
            setChosenDepartment(null);
          }}
        />
      )}
      {all.length > 0 && (
        <Choices
          label="Área"
          options={[
            { value: null, name: "Todas" },
            ...all.map(({ id, name }) => ({ value: id, name })),
          ]}
          chosen={department?.id ?? null}
          onChoose={(id) => {
            choose(null);
            setChosenDepartment(id);
          }}
        />
      )}
    </>
  );

  if (!floorId) {
    return (
      <Page controls={controls}>
        <Card>Este hospital ainda não tem andares.</Card>
      </Page>
    );
  }
  if (map.status !== "ready") {
    return (
      <Page controls={controls} news={news}>
        <Waiting answer={map} />
      </Page>
    );
  }
  if (beds.length === 0) {
    return (
      <Page controls={controls}>
        <Card>{department ? "Esta área ainda não tem leitos." : "Este andar ainda não tem leitos."}</Card>
      </Page>
    );
  }
  return (
    <Page controls={controls} news={news}>
      <StateFilter count={count} chosen={filter} onChoose={setFilter} />
      <div className="my-6 text-muted">
        <output className="block">{describe(count, filter)}</output>
        {count.idleExtras > 0 && (
          <p>
            {count.idleExtras === 1
              ? "1 leito extra vazio, fora da conta."
              : `${count.idleExtras} leitos extras vazios, fora da conta.`}
          </p>
        )}
        <Freshness
          map={map.data}
          onRead={() => {
            // A question is about the bed that was on the screen.
            if (chosenBed) bedActions.dismiss(chosenBed);
            readAgain();
          }}
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <FloorPlan
          departments={departments}
          filter={filter}
          chosenBed={chosenBed}
          onChoose={(id) => choose(id === chosenBed ? null : id)}
        />
        <BedCard state={placed?.bed.state ?? null} version={versionOf(occupant)}>
          {placed ? (
            <ChosenBed
              placed={placed}
              floorId={floorId}
              map={map.data}
              occupant={occupant}
              actions={actions}
              bedActions={bedActions}
              onAdmit={() => {
                choose(placed.bed.id);
                if (map.data.floor) setAdmitting({ ...placed, floor: map.data.floor });
              }}
              onClose={() => {
                choose(null);
                document.querySelector<HTMLElement>(`[data-bed="${placed.bed.id}"]`)?.focus();
              }}
            />
          ) : (
            <NoBedChosen />
          )}
        </BedCard>
      </div>
      {placed && <ActionWindow placed={placed} actions={actions} bedActions={bedActions} />}
      {admitting && (
        <AdmissionDialog
          place={admitting}
          hospital={hospital}
          source={admission}
          findFloor={findFloor}
          onClose={finishAdmission}
        />
      )}
    </Page>
  );
}

/** Another one when the card has other buttons for the same state of the bed. */
function versionOf(occupant: ReturnType<typeof useOccupant>) {
  if (occupant?.status !== "ready") return occupant?.status;
  return `${occupant.data?.admissionId} ${Boolean(occupant.data?.dischargeOrderedAt)}`;
}

function describe({ byState }: BedCount, filter: BedState | null): string {
  if (!filter) return "Escolha um leito para ver os detalhes. As setas do teclado andam pelo mapa.";
  const label = STATES[filter].label.toLowerCase();
  const total = byState[filter];
  if (total === 0) return `Nenhum leito no estado ${label}. Tente outro andar ou área.`;
  return `${total} ${total === 1 ? "leito" : "leitos"} no estado ${label}. Os outros ficam apagados.`;
}

interface PageProps {
  controls?: ReactNode;
  /** The result of the last action. */
  news?: string | null;
  children: ReactNode;
}

function Page({ controls, news, children }: Readonly<PageProps>) {
  const card = useRef<HTMLOutputElement>(null);
  // The button that opened the window is gone, so the focus comes to the result, which is read aloud.
  useEffect(() => {
    if (news) card.current?.focus();
  }, [news]);

  return (
    <>
      <PageHeader title="Mapa de leitos">{controls}</PageHeader>
      <main className="page-width -mt-14 pb-8">
        {news && (
          <output
            ref={card}
            tabIndex={-1}
            className="focus-ring mb-3 block rounded-card bg-surface px-6 py-4 shadow-lg"
          >
            {news}
          </output>
        )}
        {children}
      </main>
    </>
  );
}

const Card = ({ children }: Readonly<{ children: ReactNode }>) => (
  <div className="rounded-card bg-surface p-6 shadow-lg">{children}</div>
);

type NotReady = Exclude<Answer<unknown>, { status: "ready" }>;

function Waiting({ answer }: Readonly<{ answer: NotReady }>) {
  if (answer.status === "loading") {
    return (
      <Card>
        <output>Carregando o mapa…</output>
      </Card>
    );
  }
  return (
    <Card>
      <p role="alert">Sistema indisponível: verifique os serviços e o banco.</p>
      <button
        type="button"
        onClick={answer.retry}
        className="focus-ring mt-4 min-h-10 cursor-pointer rounded-full bg-content px-5 text-page"
      >
        Tentar de novo
      </button>
    </Card>
  );
}
