/** What the bed map shows, and the rules of the count. Rules: docs/domain/bed-states.md. */

export const BED_STATES = [
  "available",
  "reserved",
  "occupied",
  "awaiting_cleaning",
  "cleaning",
  "awaiting_release",
  "blocked",
] as const;

export type BedState = (typeof BED_STATES)[number];
export type BedKind = "inpatient" | "observation" | "extra";

export interface Bed {
  id: string;
  name: string;
  kind: BedKind;
  state: BedState;
}

export interface Room {
  id: string;
  name: string;
  corridorSide: "left" | "right";
  beds: Bed[];
}

export interface Department {
  id: string;
  name: string;
  rooms: Room[];
}

export interface Floor {
  id: string;
  name: string;
  departments: Department[];
}

export interface Hospital {
  id: string;
  name: string;
  floors: { id: string; name: string }[];
}

/** The cleaning of a bed that is not ready yet. */
export interface CleaningTask {
  id: string;
  bedId: string;
  state: BedState;
  /** Since the patient left. A rejected cleaning does not change it. */
  waitingSince: string;
  stepStartedAt: string;
  rejectionNote: string | null;
}

/** Where the map comes from. A failure is a rejected promise. */
export interface BedMapSource {
  listHospitals: () => Promise<Hospital[]>;
  findFloor: (id: string) => Promise<Floor>;
  listTasks: (hospitalId: string) => Promise<CleaningTask[]>;
}

export interface PlacedBed {
  bed: Bed;
  room: Room;
  department: Department;
}

export const placedBedsOf = (departments: Department[]): PlacedBed[] =>
  departments.flatMap((department) =>
    department.rooms.flatMap((room) => room.beds.map((bed) => ({ bed, room, department }))),
  );

export const bedsOf = (departments: Department[]): Bed[] =>
  placedBedsOf(departments).map(({ bed }) => bed);

/** An extra bed counts only while it is occupied. */
const counts = (bed: Bed) => bed.kind !== "extra" || bed.state === "occupied";

export interface BedCount {
  total: number;
  byState: Record<BedState, number>;
  /** Extra beds left out of the numbers above. */
  idleExtras: number;
}

export function countBeds(beds: Bed[]): BedCount {
  const counted = beds.filter(counts);
  const byState = Object.fromEntries(
    BED_STATES.map((state) => [state, counted.filter((bed) => bed.state === state).length]),
  ) as Record<BedState, number>;
  return { total: counted.length, byState, idleExtras: beds.length - counted.length };
}

/** Beds outside the filter stay on the map, but faded. The filter shows the same beds it counts. */
export const matchesFilter = (bed: Bed, filter: BedState | null) =>
  filter === null || (counts(bed) && bed.state === filter);
