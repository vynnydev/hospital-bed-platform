import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import type { Bed, Department, Floor, Room } from "../bed-map/bed-map";

import type { AdmissionSource, BedRequest, Check, Sent } from "./admission";
import { AdmissionDialog } from "./AdmissionDialog";

const requestOf = (id: string, name: string): BedRequest => ({
  id,
  patient: { id: `p-${id}`, name, birthDate: "1958-03-12", gender: "female" },
  neededSpecialty: "surgery",
  requestedAt: "2026-12-26T11:10:00Z",
});
const bed: Bed = { id: "b1", name: "A", kind: "inpatient", state: "available" };
const room: Room = { id: "r1", name: "101", corridorSide: "left", beds: [bed] };
const department: Department = { id: "ward", name: "Enfermaria", rooms: [room] };
const floor: Floor = { id: "f1", name: "1º andar", departments: [department] };
const place = { floor, department, room, bed };
const free: Check = { refusal: null, warnings: [] };

function open(changes: Partial<AdmissionSource> = {}) {
  const onClose = vi.fn();
  const source = {
    listRequests: vi.fn(() => Promise.resolve([requestOf("q1", "Íris Modelo"), requestOf("q2", "Lia Exemplo")])),
    check: vi.fn((pairs: unknown[]) => Promise.resolve(pairs.map(() => free))),
    admit: vi.fn(() => Promise.resolve<Sent>({ status: "admitted" })),
    findOccupant: vi.fn(() => Promise.resolve(null)),
    ...changes,
  };
  render(
    <AdmissionDialog
      place={place}
      hospital={{ id: "h1", name: "Hospital Modelo", floors: [floor] }}
      source={source}
      findFloor={() => Promise.resolve(floor)}
      onClose={onClose}
    />,
  );
  return { onClose, source };
}
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const choose = async (name: RegExp) => fireEvent.click(await screen.findByRole("radio", { name }));

test("nothing is sent without a choice", async () => {
  const { source } = open();
  await screen.findAllByRole("radio");

  click("Confirmar internação");

  expect(await screen.findByText("Escolha um paciente.")).toBeVisible();
  expect(source.admit).not.toHaveBeenCalled();
});

test("two clicks send the admission once, and the window waits for the answer", async () => {
  let answer: (sent: Sent) => void = () => {};
  const admit = vi.fn(() => new Promise<Sent>((resolve) => (answer = resolve)));
  const { onClose } = open({ admit });
  await choose(/Íris/);

  click("Confirmar internação");
  click("Internando…");
  click("Voltar ao mapa");
  expect(admit).toHaveBeenCalledTimes(1);
  expect(onClose).not.toHaveBeenCalled();

  answer({ status: "admitted" });
  await vi.waitFor(() =>
    expect(onClose).toHaveBeenCalledWith(expect.objectContaining({ status: "admitted" })),
  );
});

test("the reason belongs to one patient", async () => {
  open({ check: (pairs) => Promise.resolve(pairs.map(() => ({ refusal: null, warnings: ["department_specialty"] }))) });
  await choose(/Íris/);
  expect(screen.getByText(/Íris Modelo precisa de cirurgia/)).toBeVisible();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Motivo da Íris" } });

  await choose(/Lia/);

  expect(screen.getByRole("textbox")).toHaveValue("");
});

test.each([
  ["different_hospital", "O pedido é de outro hospital."],
  ["justification_required", "Há um alerta novo. Leia e escreva a justificativa."],
  ["patient_already_admitted", "O paciente já tem uma internação aberta."],
  ["not_found", "O pedido ou o leito não existe mais."],
] as const)("the refusal %s is explained, and the list is read again", async (reason, text) => {
  const { source } = open({ admit: () => Promise.resolve({ status: "refused", reason }) });
  await choose(/Íris/);
  click("Confirmar internação");

  expect(await screen.findByText(text)).toBeVisible();
  await vi.waitFor(() => expect(source.listRequests).toHaveBeenCalledTimes(2));
});

test("a bed that was taken, with no other free bed, says so", async () => {
  open({ admit: () => Promise.resolve({ status: "refused", reason: "bed_not_available" }) });
  await choose(/Íris/);
  click("Confirmar internação");

  expect(await screen.findByText(/Nenhum outro leito livre para este paciente/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Confirmar internação" })).not.toBeInTheDocument();
});

test("nobody waiting, and a bed that is no longer free, have their own texts", async () => {
  open({ listRequests: () => Promise.resolve([]) });
  expect(await screen.findByText("Ninguém espera leito agora.")).toBeVisible();

  open({ check: (pairs) => Promise.resolve(pairs.map(() => ({ refusal: "bed_not_available", warnings: [] }))) });
  expect(await screen.findByText(/Este leito não está mais livre/)).toBeVisible();
});

test("when the list fails, trying again works", async () => {
  const listRequests = vi
    .fn<AdmissionSource["listRequests"]>()
    .mockRejectedValueOnce(new Error("down"))
    .mockResolvedValue([requestOf("q1", "Íris Modelo")]);
  open({ listRequests });

  expect(await screen.findByText(/não foi possível ler a lista/)).toBeVisible();
  click("Tentar de novo");

  expect(await screen.findByRole("radio", { name: /Íris/ })).toBeInTheDocument();
});
