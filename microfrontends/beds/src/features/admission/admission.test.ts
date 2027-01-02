import { expect, test, vi } from "vitest";

import { type Floor, type Hospital, placedBedsOf } from "../bed-map/bed-map";

import {
  type AdmissionSource,
  type BedPlace,
  type BedRequest,
  type Occupant,
  otherBedsFor,
  patientsFor,
  readBed,
  type Sent,
  tryToAdmit,
} from "./admission";
import { ageOn, waitUntil } from "./labels";

const request: BedRequest = {
  id: "q1",
  patient: { id: "p1", name: "Íris Modelo", birthDate: "1958-03-12", gender: "female" },
  neededSpecialty: null,
  requestedAt: "2026-12-26T11:10:00Z",
};
const floorWith = (id: string, departments: [string, string[]][]): Floor => ({
  id,
  name: id,
  departments: departments.map(([department, beds]) => ({
    id: department,
    name: department,
    rooms: [
      {
        id: `${department}-room`,
        name: "1",
        corridorSide: "left",
        beds: beds.map((name) => ({
          id: name,
          name,
          kind: "inpatient",
          state: name.startsWith("busy") ? "occupied" : "available",
        })),
      },
    ],
  })),
});
const floors = [
  floorWith("f1", [["far", ["far-1"]]]),
  floorWith("f2", [
    ["near", ["near-1"]],
    ["same", ["lost", "same-1", "busy-1"]],
  ]),
];
function placeOf(bedId: string): BedPlace {
  const places = floors.flatMap((floor) =>
    placedBedsOf(floor.departments).map((placed) => ({ ...placed, floor })),
  );
  const found = places.find(({ bed }) => bed.id === bedId);
  if (!found) throw new Error(`No bed ${bedId}`);
  return found;
}
const place = placeOf("lost");
const option = { request, place, check: { refusal: null, warnings: [] } };

const occupant = (id: string): Occupant => ({
  admissionId: "a1",
  patient: { id, name: id },
  admittedAt: "2026-12-26T14:20:00Z",
  expectedDischargeDate: null,
  dischargeOrderedAt: null,
});
const source = (changes: Partial<AdmissionSource>): AdmissionSource => ({
  listRequests: () => Promise.resolve([request]),
  check: (pairs) => Promise.resolve(pairs.map(() => ({ refusal: null, warnings: [] }))),
  admit: () => Promise.resolve({ status: "admitted" }),
  findOccupant: () => Promise.resolve(null),
  ...changes,
});
const down = () => Promise.reject(new Error("down"));

test.each<{ name: string; findOccupant: AdmissionSource["findOccupant"]; expected: unknown }>([
  { name: "the patient is there", findOccupant: async () => occupant("p1"), expected: { status: "admitted" } },
  { name: "nobody is there", findOccupant: async () => null, expected: { status: "not_saved" } },
  {
    name: "someone else is there",
    findOccupant: async () => occupant("p2"),
    expected: { status: "refused", reason: "bed_not_available" },
  },
  { name: "the bed cannot be read", findOccupant: down, expected: { status: "unknown" } },
])("reading the bed when $name", async ({ findOccupant, expected }) => {
  expect(await readBed(source({ findOccupant }), option)).toEqual(expected);
});

const taken: Sent = { status: "refused", reason: "bed_not_available" };
const elsewhere: Sent = { status: "refused", reason: "patient_already_admitted" };

test.each<{ name: string; sent: Sent; findOccupant: AdmissionSource["findOccupant"]; expected: Sent }>([
  { name: "taken by the same patient", sent: taken, findOccupant: async () => occupant("p1"), expected: { status: "admitted" } },
  { name: "taken by someone else", sent: taken, findOccupant: async () => occupant("p2"), expected: taken },
  { name: "blocked, with nobody in it", sent: taken, findOccupant: async () => null, expected: taken },
  { name: "taken, and it cannot be read", sent: taken, findOccupant: down, expected: { status: "unknown" } },
  { name: "refused because of an admission in this bed", sent: elsewhere, findOccupant: async () => occupant("p1"), expected: { status: "admitted" } },
  { name: "refused because of an admission elsewhere", sent: elsewhere, findOccupant: async () => null, expected: elsewhere },
])("a bed that is $name", async ({ sent, findOccupant, expected }) => {
  const admit = vi.fn(() => Promise.resolve(sent));

  expect(await tryToAdmit(source({ admit, findOccupant }), option, "")).toEqual(expected);
  expect(admit).toHaveBeenCalledTimes(1);
});

test("an unknown result is not read or repeated alone", async () => {
  const admit = vi.fn(() => Promise.resolve<Sent>({ status: "unknown" }));
  const findOccupant = vi.fn(() => Promise.resolve(null));

  expect(await tryToAdmit(source({ admit, findOccupant }), option, "")).toEqual({ status: "unknown" });
  expect(admit).toHaveBeenCalledTimes(1);
  expect(findOccupant).not.toHaveBeenCalled();
});

test("other beds: only the free ones that accept the patient, the closest first", async () => {
  const hospital: Hospital = { id: "h1", name: "Hospital Modelo", floors };
  const findFloor = async (id: string) => floors.find((floor) => floor.id === id) ?? floorWith(id, []);
  const find = (changes: Partial<AdmissionSource>) =>
    otherBedsFor(source(changes), findFloor, hospital, request, place);

  expect((await find({})).map((found) => found.place.bed.id)).toEqual(["same-1", "near-1", "far-1"]);

  const refused = await find({
    check: async (pairs) =>
      pairs.map(({ bedId }) => ({ refusal: bedId === "near-1" ? "bed_not_available" : null, warnings: [] })),
  });
  expect(refused.map((found) => found.place.bed.id)).toEqual(["same-1", "far-1"]);
});

test("a missing check is a failure: a warning could stay hidden", async () => {
  await expect(patientsFor(source({ check: async () => [] }), "h1", place)).rejects.toThrow();
});

test.each([
  ["1958-12-29", "68 anos"],
  ["1958-12-30", "67 anos"],
  ["2025-12-29", "1 ano"],
  ["2026-03-01", "menos de 1 ano"],
])("who was born on %s is %s old", (birthDate, age) => {
  expect(ageOn(new Date(2026, 11, 29), birthDate)).toBe(age);
});

test.each([
  ["2026-12-29T11:15:00Z", "45 min"],
  ["2026-12-29T10:00:00Z", "2 h"],
  ["2026-12-29T10:40:00Z", "1 h 20 min"],
  ["2026-12-28T10:00:00Z", "1 dia"],
  ["2026-12-26T10:00:00Z", "3 dias"],
  // The clock of the computer is behind the clock of the service.
  ["2026-12-29T12:05:00Z", "0 min"],
])("who asked at %s waits for %s", (requestedAt, wait) => {
  expect(waitUntil(new Date("2026-12-29T12:00:00Z"), requestedAt)).toBe(wait);
});
