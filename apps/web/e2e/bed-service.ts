/** Fictional answers of the bed service, in the format of its REST API. */

const id = (number: number) => `00000000-0000-7000-8000-${String(number).padStart(12, "0")}`;

let next = 100;
const bed = (name: string, state = "available", kind = "inpatient") => ({
  id: id(next++),
  name,
  kind,
  position: 1,
  state,
});
const room = (name: string, side: "left" | "right", ...beds: ReturnType<typeof bed>[]) => ({
  id: id(next++),
  name,
  corridor_side: side,
  position: 1,
  beds,
});
const department = (name: string, ...rooms: ReturnType<typeof room>[]) => ({
  id: id(next++),
  name,
  position: 1,
  specialty: null,
  rooms,
});

const floors = [
  {
    id: id(1),
    name: "1º andar",
    level: 1,
    departments: [department("Observação", room("101", "left", bed("A", "available", "observation")))],
  },
  {
    id: id(2),
    name: "2º andar",
    level: 2,
    // One bed in each state, plus an idle extra one.
    departments: [
      department(
        "UTI",
        room("201", "left", bed("A")),
        room("203", "left", bed("A", "occupied")),
        room("202", "right", bed("A", "reserved")),
        room("204", "right", bed("A", "blocked")),
      ),
      department(
        "Enfermaria",
        room("211", "left", bed("A", "awaiting_cleaning"), bed("B", "cleaning")),
        room("212", "right", bed("A", "awaiting_release"), bed("B", "available", "extra")),
      ),
    ],
  },
];

const answers = new Map<string, unknown>([
  [
    "/hospitals",
    [
      {
        id: id(3),
        name: "Hospital Modelo",
        floors: floors.map((floor) => ({ ...floor, departments: [] })),
      },
    ],
  ],
  ...floors.map((floor) => [`/floors/${floor.id}`, floor] as const),
]);

export function answerOf(path: string): unknown {
  if (!answers.has(path)) throw new Error(`The simulated bed service has no answer for ${path}`);
  return answers.get(path);
}
