/** Admitting a patient from the screen. Rules: docs/domain/bed-states.md, sections 2 and 7. */

import {
  type BedMapSource,
  type Floor,
  type Hospital,
  type PlacedBed,
  placedBedsOf,
} from "../bed-map/bed-map";

export type Gender = "female" | "male" | "other" | "not_informed";
export type Specialty = "intensive_care" | "internal_medicine" | "surgery" | "pediatrics";
export type Warning = "room_gender" | "department_specialty";
export type Refusal =
  | "bed_not_available"
  | "patient_already_admitted"
  | "different_hospital"
  | "reserved_elsewhere"
  | "justification_required"
  | "not_found";

export interface BedRequest {
  id: string;
  patient: { id: string; name: string; birthDate: string; gender: Gender };
  neededSpecialty: Specialty | null;
  /** ISO 8601. */
  requestedAt: string;
}

export interface Check {
  /** What no justification changes. */
  refusal: Refusal | null;
  warnings: Warning[];
}

export interface Occupant {
  admissionId: string;
  patient: { id: string; name: string };
  admittedAt: string;
  /** YYYY-MM-DD. An estimate of the team. */
  expectedDischargeDate: string | null;
  /** The doctor ended the admission, and the patient is still in the bed. */
  dischargeOrderedAt: string | null;
}

/** What is known after sending an admission. It is never a rejected promise: each case needs an answer. */
export type Sent =
  | { status: "admitted" }
  | { status: "refused"; reason: Refusal }
  /** It certainly never reached the service. */
  | { status: "not_sent" }
  /** It may have been saved. Read the bed before trying again. */
  | { status: "unknown" };

export interface AdmissionSource {
  /** By time of the request. The order is not a priority. */
  listRequests: (hospitalId: string) => Promise<BedRequest[]>;
  /** One check for each pair, in the same order. */
  check: (pairs: { bedId: string; requestId: string }[]) => Promise<Check[]>;
  admit: (bedId: string, requestId: string, justification: string) => Promise<Sent>;
  findOccupant: (bedId: string) => Promise<Occupant | null>;
}

export interface BedPlace extends PlacedBed {
  floor: Pick<Floor, "id" | "name">;
}

/** One patient in one bed, and what the service says about it. */
export interface Option {
  request: BedRequest;
  place: BedPlace;
  check: Check;
}

export type Outcome = Sent | { status: "not_saved" };

/**
 * Sends the admission once. A refusal can be the echo of an earlier try that was saved late,
 * so the bed is read before saying that someone else took it.
 */
export async function tryToAdmit(
  source: AdmissionSource,
  { request, place }: Option,
  justification: string,
): Promise<Outcome> {
  const sent = await source.admit(place.bed.id, request.id, justification);
  if (sent.status !== "refused") return sent;
  if (sent.reason !== "bed_not_available" && sent.reason !== "patient_already_admitted") return sent;
  const found = await readBed(source, { request, place });
  return found.status === "admitted" || found.status === "unknown" ? found : sent;
}

/** Reads the bed to find out what happened to an admission without an answer. */
export async function readBed(
  source: AdmissionSource,
  { request, place }: Pick<Option, "request" | "place">,
): Promise<Outcome> {
  try {
    const occupant = await source.findOccupant(place.bed.id);
    if (!occupant) return { status: "not_saved" };
    return occupant.patient.id === request.patient.id
      ? { status: "admitted" }
      : { status: "refused", reason: "bed_not_available" };
  } catch {
    return { status: "unknown" };
  }
}

/** Everyone who waits, with what the service says about this bed. */
export async function patientsFor(
  source: AdmissionSource,
  hospitalId: string,
  place: BedPlace,
): Promise<Option[]> {
  const requests = await source.listRequests(hospitalId);
  const checks = await source.check(
    requests.map(({ id }) => ({ bedId: place.bed.id, requestId: id })),
  );
  return requests.map((request, index) => ({ request, place, check: checkAt(checks, index) }));
}

/** Free beds that accept this patient, from the closest to the lost one. */
export async function otherBedsFor(
  source: AdmissionSource,
  findFloor: BedMapSource["findFloor"],
  hospital: Hospital,
  request: BedRequest,
  lost: BedPlace,
): Promise<Option[]> {
  const floors = await Promise.all(hospital.floors.map(({ id }) => findFloor(id)));
  const distance = ({ department, floor }: BedPlace) => {
    if (department.id === lost.department.id) return 0;
    return floor.id === lost.floor.id ? 1 : 2;
  };
  const places = floors
    .flatMap((floor) => placedBedsOf(floor.departments).map((placed) => ({ ...placed, floor })))
    .filter(({ bed }) => bed.state === "available" && bed.id !== lost.bed.id)
    .sort((a, b) => distance(a) - distance(b));
  const checks = await source.check(
    places.map(({ bed }) => ({ bedId: bed.id, requestId: request.id })),
  );
  return places
    .map((place, index) => ({ request, place, check: checkAt(checks, index) }))
    .filter(({ check }) => !check.refusal);
}

function checkAt(checks: Check[], index: number): Check {
  const check = checks[index];
  // Without the check, a warning could stay hidden.
  if (!check) throw new Error("A check is missing");
  return check;
}
