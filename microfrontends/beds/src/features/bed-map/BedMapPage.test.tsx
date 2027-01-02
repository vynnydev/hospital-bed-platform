import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import type { AdmissionSource } from "../admission/admission";
import type { BedActionsSource } from "../bed-actions/bed-actions";

import { type Bed, BED_STATES, type BedMapSource, type Floor, type Hospital } from "./bed-map";
import { BedMapPage } from "./BedMapPage";
import { STATES } from "./labels";

const bed = (name: string, state: Bed["state"] = "available", kind: Bed["kind"] = "inpatient"): Bed => ({
  id: name,
  name,
  kind,
  state,
});

/** One bed in each state, plus an idle extra one, in two departments. */
const secondFloor: Floor = {
  id: "f2",
  name: "2º andar",
  departments: [
    {
      id: "icu",
      name: "UTI",
      rooms: [
        { id: "r201", name: "201", corridorSide: "left", beds: BED_STATES.map((s, i) => bed(`L${i}`, s)) },
        { id: "r202", name: "202", corridorSide: "right", beds: [bed("X", "available", "extra")] },
      ],
    },
    {
      id: "ward",
      name: "Enfermaria",
      rooms: [{ id: "r211", name: "211", corridorSide: "left", beds: [bed("W")] }],
    },
  ],
};
const emptyFloor: Floor = { id: "f3", name: "3º andar", departments: [] };

const hospitals: Hospital[] = [
  { id: "h1", name: "Hospital Modelo", floors: [secondFloor, emptyFloor] },
  { id: "h2", name: "Hospital Novo", floors: [] },
];

const source = (changes?: Partial<BedMapSource>): BedMapSource => ({
  listHospitals: () => Promise.resolve(hospitals),
  findFloor: (id) => Promise.resolve(id === "f2" ? secondFloor : emptyFloor),
  listTasks: () => Promise.resolve([]),
  ...changes,
});

const admission: AdmissionSource = {
  listRequests: () => Promise.resolve([]),
  check: () => Promise.resolve([]),
  admit: () => Promise.resolve({ status: "not_sent" }),
  findOccupant: () => Promise.resolve(null),
};

const actions: BedActionsSource = {
  findBlock: () => Promise.resolve(null),
  send: () => Promise.resolve({ status: "not_sent" }),
};

async function openMap(changes?: Partial<BedMapSource>) {
  render(<BedMapPage source={source(changes)} admission={admission} actions={actions} />);
  await screen.findByRole("heading", { name: "UTI" });
}

const group = (name: string) => within(screen.getByRole("group", { name }));
const bedButton = (name: string) => screen.getByRole("button", { name: new RegExp(`^Leito \\d+-${name},`) });
const isFaded = (element: HTMLElement) => element.hasAttribute("data-faded");
const click = (element: HTMLElement) => fireEvent.click(element);

afterEach(() => vi.restoreAllMocks());

test.each(BED_STATES.map((state, index) => ({ state, index, label: STATES[state].label })))(
  "a bed that is $state has an icon, a text and a place in the count",
  async ({ index, label, state }) => {
    await openMap();

    const button = bedButton(`L${index}`);
    expect(button).toHaveTextContent(label);
    expect(button).toHaveAccessibleName(`Leito 201-L${index}, ${label.toLowerCase()}`);
    expect(button.querySelector("svg")).toBeInTheDocument();
    // The ward has one more available bed.
    const total = state === "available" ? 2 : 1;
    expect(group("Filtrar por estado").getByRole("button", { name: `${total} ${label}` })).toBeVisible();
  },
);

test("each state has its own drawing", () => {
  expect(new Set(BED_STATES.map((state) => STATES[state].icon)).size).toBe(BED_STATES.length);
});

test("an idle extra bed is drawn, but stays out of the count and of the filter", async () => {
  await openMap();
  const filter = group("Filtrar por estado");
  expect(filter.getByRole("button", { name: "8 Todos os leitos" })).toBeVisible();
  expect(screen.getByText("1 leito extra vazio, fora da conta.")).toBeVisible();
  expect(bedButton("X")).toHaveTextContent("Extra");

  click(filter.getByRole("button", { name: "2 Livre" }));

  expect(isFaded(bedButton("X"))).toBe(true);
  expect(isFaded(bedButton("L0"))).toBe(false);
  expect(isFaded(bedButton("L2"))).toBe(true);
  expect(screen.getByRole("status")).toHaveTextContent("2 leitos no estado livre");

  click(filter.getByRole("button", { name: "2 Livre" }));
  expect(isFaded(bedButton("X"))).toBe(false);
});

test("choosing a bed shows its details, and choosing again closes them", async () => {
  await openMap();
  const detail = within(screen.getByRole("complementary", { name: "Leito escolhido" }));

  click(bedButton("X"));
  expect(detail.getByRole("heading", { name: "Leito 202-X" })).toBeVisible();
  for (const text of ["Livre", "202", "UTI", "Extra"]) expect(detail.getByText(text)).toBeVisible();

  click(bedButton("X"));
  expect(detail.getByRole("heading", { name: "Nenhum leito escolhido" })).toBeVisible();
});

test("rooms stay on their side of the corridor", async () => {
  await openMap();
  const icu = screen.getByRole("region", { name: "UTI" });

  expect(icu.textContent).toMatch(/Quarto 201.*Corredor.*Quarto 202/);
});

test("choosing a department shows only its beds", async () => {
  await openMap();

  click(group("Área").getByRole("button", { name: "Enfermaria" }));

  expect(screen.queryByRole("heading", { name: "UTI" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "1 Todos os leitos" })).toBeVisible();
});

test("the arrows walk through the beds, and Tab stops once in the map", async () => {
  await openMap();
  const beds = screen.getAllByRole("button", { name: /^Leito / });
  const press = (key: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key });
  beds.forEach((element, index) => {
    vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(index * 100, 0, 80, 80));
  });
  const tabStops = () => beds.filter((element) => element.tabIndex === 0);
  expect(tabStops()).toEqual([beds[0]]);

  beds[0]?.focus();
  press("ArrowRight");
  expect(beds[1]).toHaveFocus();
  expect(tabStops()).toEqual([beds[1]]);

  press("ArrowUp");
  expect(beds[1]).toHaveFocus();
});

test("a floor without beds and a hospital without floors say so", async () => {
  await openMap();

  click(group("Andar").getByRole("button", { name: "3º andar" }));
  expect(await screen.findByText("Este andar ainda não tem leitos.")).toBeVisible();

  click(group("Hospital").getByRole("button", { name: "Hospital Novo" }));
  expect(await screen.findByText("Este hospital ainda não tem andares.")).toBeVisible();
});

test("without hospitals, the screen says so", async () => {
  render(<BedMapPage source={source({ listHospitals: () => Promise.resolve([]) })} admission={admission} actions={actions} />);

  expect(screen.getByRole("status")).toHaveTextContent("Carregando o mapa");
  expect(await screen.findByText("Nenhum hospital cadastrado.")).toBeVisible();
});

test.each(["listHospitals", "findFloor"] as const)("when %s fails, trying again works", async (call) => {
  const working = source();
  const ask = vi.fn<() => Promise<never>>().mockRejectedValueOnce(new Error("down"));
  ask.mockImplementation(working[call] as () => Promise<never>);
  render(<BedMapPage source={{ ...working, [call]: ask }} admission={admission} actions={actions} />);

  expect(await screen.findByRole("alert")).toHaveTextContent("Sistema indisponível");
  click(screen.getByRole("button", { name: "Tentar de novo" }));

  expect(await screen.findByRole("heading", { name: "UTI" })).toBeVisible();
  expect(ask).toHaveBeenCalledTimes(2);
});

test("a late answer from the previous floor does not replace the current one", async () => {
  let answerSecondFloor: (floor: Floor) => void = () => {};
  const findFloor = (id: string) =>
    id === "f2"
      ? new Promise<Floor>((resolve) => (answerSecondFloor = resolve))
      : Promise.resolve(emptyFloor);
  render(<BedMapPage source={source({ findFloor })} admission={admission} actions={actions} />);

  click(await screen.findByRole("button", { name: "3º andar" }));
  await screen.findByText("Este andar ainda não tem leitos.");
  answerSecondFloor(secondFloor);
  await Promise.resolve();

  expect(screen.queryByRole("heading", { name: "UTI" })).not.toBeInTheDocument();
});

test("only a free bed can receive a patient", async () => {
  await openMap();

  for (const [index, state] of BED_STATES.entries()) {
    click(bedButton(`L${index}`));
    const admit = screen.queryByRole("button", { name: "Internar paciente" });
    expect(admit !== null, state).toBe(state === "available");
  }
});

test("the card of an occupied bed says who is there, and a failure can be tried again", async () => {
  const findOccupant = vi
    .fn<AdmissionSource["findOccupant"]>()
    .mockRejectedValueOnce(new Error("down"))
    .mockResolvedValue({
      admissionId: "a1",
      patient: { id: "p1", name: "Íris Modelo" },
      admittedAt: "2026-12-26T14:20:00Z",
      expectedDischargeDate: null,
      dischargeOrderedAt: null,
    });
  render(<BedMapPage source={source()} admission={{ ...admission, findOccupant }} actions={actions} />);
  await screen.findByRole("heading", { name: "UTI" });

  click(bedButton(`L${BED_STATES.indexOf("occupied")}`));
  expect(await screen.findByText(/Não foi possível ler o paciente/)).toBeVisible();
  click(screen.getByRole("button", { name: "Tentar de novo" }));

  expect(await screen.findByText("Íris Modelo")).toBeVisible();
});
