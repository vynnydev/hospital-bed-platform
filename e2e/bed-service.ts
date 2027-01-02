/** A bed service of pretend: a real HTTP server, with the format of its REST API and fictional data. */

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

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

const createFloors = () => [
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

type Warning = "room_gender" | "department_specialty";

const request = (
  number: number,
  name: string,
  gender: string,
  needed_specialty: string | null,
  requested_at: string,
  warnings: Warning[],
) => ({
  // The service does not send the warnings here. They are what its check answers for this patient.
  warnings,
  body: {
    id: id(number),
    hospital_id: id(3),
    patient: { id: id(number + 50), name, birth_date: "1958-03-12", gender },
    needed_specialty,
    requested_at,
  },
});

const createRequests = () => [
  request(10, "Íris Modelo", "female", "internal_medicine", "2026-12-26T11:10:00Z", []),
  request(11, "Davi Exemplo", "male", "surgery", "2026-12-26T11:55:00Z", ["room_gender", "department_specialty"]),
];

/** What happens to the next admission. Each one happens once, so the next try works. */
export type Trouble =
  | "saved, but the answer is lost"
  | "not saved, and the answer is lost"
  | "saved late, just before the next try"
  | "someone else takes the bed"
  | "the patient was admitted elsewhere"
  | "the room changed";

/** What happens to the next step of a cleaning. Each one happens once too. */
export type CleaningTrouble =
  | "saved, but the answer is lost"
  | "not saved, and the answer is lost"
  | "someone else does it first"
  | "the bed is blocked";

/** What happens to the next block or unblock. Each one happens once too. */
export type BlockTrouble = Exclude<CleaningTrouble, "the bed is blocked"> | "someone else admits a patient";

/** What happens to the next change of an admission. Each one happens once too. */
export type StayTrouble = Exclude<CleaningTrouble, "the bed is blocked"> | "the patient changed beds";

/** An admission, as the service answers it. */
interface Stay {
  admission_id: string;
  admitted_at: string;
  patient: unknown;
  expected_discharge_date: string | null;
  discharge_ordered_at: string | null;
}

/** What comes with each change of an admission. */
interface StayChange {
  date?: string | null;
  reason?: string;
}

/** From which state each step takes the bed, and to which one. */
const STEPS: Record<string, [string, string]> = {
  start: ["awaiting_cleaning", "cleaning"],
  finish: ["cleaning", "awaiting_release"],
  release: ["awaiting_release", "available"],
  reject: ["awaiting_release", "awaiting_cleaning"],
};

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

export async function startBedService() {
  const floors = createFloors();
  const requests = createRequests();
  const occupants = new Map<string, Stay>();
  const beds = floors.flatMap((floor) =>
    floor.departments.flatMap(({ rooms }) => rooms.flatMap((room) => room.beds)),
  );
  const tasks = floors.flatMap((floor) =>
    floor.departments.flatMap((department) =>
      department.rooms.flatMap((room) =>
        room.beds
          .filter(({ state }) => ["awaiting_cleaning", "cleaning", "awaiting_release"].includes(state))
          .map((bed) => ({
            id: id(next++),
            bed,
            room,
            department,
            floor,
            waiting_since: minutesAgo(95),
            step_started_at: minutesAgo(20),
            note: "Piso ainda molhado perto da janela",
          })),
      ),
    ),
  );
  const blocks = new Map<string, { reason: string; note: string | null; started_at: string }>(
    beds
      .filter(({ state }) => state === "blocked")
      .map((bed) => [bed.id, { reason: "maintenance", note: "Grade lateral solta", started_at: "2026-12-25T15:20:00Z" }]),
  );
  for (const { id: bedId, state } of beds) {
    if (state === "occupied") occupants.set(bedId, newStay({ ...PATIENT, id: id(71), name: "Otto Modelo" }));
  }
  /** An admission that is saved only when the next one arrives. */
  let late: (() => void) | null = null;

  const service = {
    isDown: false,
    trouble: null as Trouble | null,
    /** Every admission that arrived, with its justification. */
    admissions: [] as { bedId: string; bed_request_id: string; justification: string }[],
    cleaningTrouble: null as CleaningTrouble | null,
    blockTrouble: null as BlockTrouble | null,
    /** Every block and unblock that arrived. */
    blockings: [] as { what: string; reason?: string; note?: string }[],
    stayTrouble: null as StayTrouble | null,
    /** Every change of an admission that arrived. */
    stayChanges: [] as ({ what: string } & StayChange)[],
    /** The same as a click of someone else. */
    changeStay,
    /** Every step of a cleaning that arrived. */
    steps: [] as string[],
    /** The same as a click of someone else. */
    takeStep,
    url: "",
    stop,
    start,
  };

  function admit(bedId: string, patient: unknown, requestId?: string) {
    const bed = beds.find((one) => one.id === bedId);
    if (bed) bed.state = "occupied";
    occupants.set(bedId, newStay(patient));
    const index = requests.findIndex(({ body }) => body.id === requestId);
    if (index >= 0) requests.splice(index, 1);
  }

  /** Null closes the connection without an answer. */
  function receiveAdmission(
    bedId: string,
    sent: { bed_request_id: string; justification: string },
  ): [number, unknown] | null {
    service.admissions.push({ bedId, ...sent });
    late?.();
    late = null;
    const { trouble } = service;
    service.trouble = null;
    const refuse = (detail: string, warnings: Warning[] = []): [number, unknown] => [409, { detail, warnings }];

    if (trouble === "someone else takes the bed") admit(bedId, { ...PATIENT, id: id(70), name: "Beto Modelo" });
    if (beds.find((bed) => bed.id === bedId)?.state !== "available") return refuse("bed_not_available");
    const found = requests.find(({ body }) => body.id === sent.bed_request_id);
    if (!found) return [404, { detail: "not_found" }];
    const { patient } = found.body;

    if (trouble === "the patient was admitted elsewhere") {
      requests.splice(requests.indexOf(found), 1);
      return refuse("patient_already_admitted");
    }
    if (trouble === "the room changed") found.warnings = ["room_gender"];
    if (found.warnings.length > 0 && !sent.justification) {
      return refuse("justification_required", found.warnings);
    }
    if (trouble === "not saved, and the answer is lost") return null;
    if (trouble === "saved late, just before the next try") {
      late = () => admit(bedId, patient, found.body.id);
      return null;
    }
    admit(bedId, patient, found.body.id);
    return trouble === "saved, but the answer is lost" ? null : [201, { id: id(900) }];
  }

  function takeStep(roomName: string, bedName: string, step: string, note = "") {
    const task = tasks.find(({ room, bed }) => room.name === roomName && bed.name === bedName);
    const to = STEPS[step]?.[1];
    if (!task || !to) throw new Error(`No ${step} for ${roomName}-${bedName}`);
    task.bed.state = to;
    task.step_started_at = minutesAgo(0);
    if (step === "reject") task.note = note;
    if (step === "release") tasks.splice(tasks.indexOf(task), 1);
  }

  function block(bedId: string, reason = "maintenance", note = "") {
    const bed = beds.find((one) => one.id === bedId);
    if (!bed) throw new Error(`No bed ${bedId}`);
    bed.state = "blocked";
    blocks.set(bedId, { reason, note: note || null, started_at: minutesAgo(0) });
    const task = tasks.find((one) => one.bed === bed);
    if (task) tasks.splice(tasks.indexOf(task), 1);
  }

  /** The same change for every patient: these tests have one occupied bed. */
  function changeStay(what: string, { date = null }: StayChange = {}) {
    for (const [bedId, stay] of occupants) {
      if (what === "expected-discharge") stay.expected_discharge_date = date;
      if (what === "discharge") stay.discharge_ordered_at = minutesAgo(0);
      if (what === "discharge/cancel") stay.discharge_ordered_at = null;
      if (what === "departure") {
        occupants.delete(bedId);
        sendToCleaning(bedId);
      }
    }
  }

  function receiveStayChange(admissionId: string, what: string, sent: StayChange): [number, unknown] | null {
    service.stayChanges.push({ what, ...sent });
    const { stayTrouble: trouble } = service;
    service.stayTrouble = null;
    if (trouble === "someone else does it first") changeStay(what, sent);
    if (trouble === "the patient changed beds") {
      changeStay("departure");
      return [409, { detail: "bed_changed" }];
    }
    const stay = [...occupants.values()].find((one) => one.admission_id === admissionId);
    const refusal = refusalOf(stay, what, sent);
    if (refusal) return [409, { detail: refusal }];
    if (trouble === "not saved, and the answer is lost") return null;
    changeStay(what, sent);
    return trouble === "saved, but the answer is lost" ? null : [200, { id: admissionId }];
  }

  function unblock(bedId: string) {
    blocks.delete(bedId);
    sendToCleaning(bedId);
  }

  function sendToCleaning(bedId: string) {
    for (const floor of floors) {
      for (const department of floor.departments) {
        for (const room of department.rooms) {
          const bed = room.beds.find((one) => one.id === bedId);
          if (!bed) continue;
          bed.state = "awaiting_cleaning";
          const now = minutesAgo(0);
          const place = { bed, room, department, floor };
          tasks.push({ id: id(next++), ...place, waiting_since: now, step_started_at: now, note: "" });
        }
      }
    }
  }

  function receiveBlocking(
    bedId: string,
    what: string,
    sent: { reason?: string; note?: string },
  ): [number, unknown] | null {
    service.blockings.push({ what, ...sent });
    const { blockTrouble: trouble } = service;
    service.blockTrouble = null;
    const change = () => (what === "block" ? block(bedId, sent.reason, sent.note) : unblock(bedId));

    if (trouble === "someone else does it first") change();
    if (trouble === "someone else admits a patient") admit(bedId, { ...PATIENT, id: id(70), name: "Beto Modelo" });
    const isBlocked = blocks.has(bedId);
    if (what === "unblock" && !isBlocked) return [409, { detail: "not_blocked" }];
    if (what === "block" && isBlocked) return [409, { detail: "already_blocked" }];
    if (occupants.has(bedId)) return [409, { detail: "bed_occupied" }];
    if (trouble === "not saved, and the answer is lost") return null;
    change();
    return trouble === "saved, but the answer is lost" ? null : [200, { id: id(950) }];
  }

  function receiveStep(taskId: string, step: string, note?: string): [number, unknown] | null {
    service.steps.push(step);
    const { cleaningTrouble: trouble } = service;
    service.cleaningTrouble = null;
    const task = tasks.find((one) => one.id === taskId);
    const [from, to] = STEPS[step] ?? [];
    if (!task || !to) return [404, { detail: "not_found" }];

    if (trouble === "the bed is blocked") {
      block(task.bed.id);
      return [409, { detail: "task_closed" }];
    }
    if (trouble === "someone else does it first") takeStep(task.room.name, task.bed.name, step, note);
    if (task.bed.state !== from) return [409, { detail: "step_changed" }];
    if (trouble === "not saved, and the answer is lost") return null;
    takeStep(task.room.name, task.bed.name, step, note);
    return trouble === "saved, but the answer is lost" ? null : [200, { id: task.id, state: to }];
  }

  const listTasks = () =>
    tasks.map(({ id, bed, room, department, floor, waiting_since, step_started_at, note }) => ({
      id,
      bed_id: bed.id,
      bed_name: bed.name,
      room_name: room.name,
      department_name: department.name,
      floor_id: floor.id,
      floor_name: floor.name,
      state: bed.state,
      waiting_since,
      step_started_at,
      started_by: bed.state === "awaiting_cleaning" ? null : "demo-cleaner",
      rejection_note: bed.state === "awaiting_cleaning" && note ? note : null,
    }));

  const findBlock = (bedId: string) => blocks.has(bedId) ? { id: id(950), ...blocks.get(bedId) } : undefined;

  /** The answer of each change, by its address. */
  function receive(path: string, sent: Record<string, string>): [number, unknown] | null {
    const [, kind, one = "", what = "", more] = path.split("/");
    if (kind === "cleaning-tasks") return receiveStep(one, what, sent.note);
    if (kind === "admissions") return receiveStayChange(one, more ? `${what}/${more}` : what, sent);
    if (what === "block" || what === "unblock") return receiveBlocking(one, what, sent);
    return receiveAdmission(one, sent as { bed_request_id: string; justification: string });
  }

  function read(path: string, query: URLSearchParams): unknown {
    if (path === "/hospitals") {
      return [{ id: id(3), name: "Hospital Modelo", floors: floors.map((floor) => ({ ...floor, departments: [] })) }];
    }
    if (path === `/hospitals/${id(3)}/bed-requests`) return requests.map(({ body }) => body);
    if (path === `/hospitals/${id(3)}/cleaning-tasks`) return listTasks();
    const [, kind, one, what] = path.split("/");
    if (kind === "floors") return floors.find((floor) => floor.id === one);
    if (kind === "beds" && what === "occupant") return occupants.get(one ?? "");
    if (kind === "beds" && what === "block") return findBlock(one ?? "");
    if (kind === "beds" && what === "admission-check") {
      const found = requests.find(({ body }) => body.id === query.get("bed_request_id"));
      const bed = beds.find((bed) => bed.id === one);
      if (!found || !bed) return undefined;
      return bed.state === "available"
        ? { refusal: null, warnings: found.warnings }
        : { refusal: "bed_not_available", warnings: [] };
    }
    throw new Error(`The simulated bed service has no answer for ${path}`);
  }

  async function answer(message: IncomingMessage, response: ServerResponse) {
    const { pathname, searchParams } = new URL(message.url ?? "", "http://bed-service");
    const send = (status: number, body: unknown) =>
      response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    if (service.isDown) return send(503, {});

    if (message.method === "POST") {
      let text = "";
      for await (const part of message) text += String(part);
      const result = receive(pathname, JSON.parse(text || "{}") as Record<string, string>);
      return result ? send(...result) : message.socket.destroy();
    }
    const found = read(pathname, searchParams);
    send(found === undefined ? 404 : 200, found ?? { detail: "not_found" });
  }

  const server = createServer((message, response) => {
    // A path without an answer is a mistake of the test: the service fails, and the screen shows it.
    answer(message, response).catch(() => response.writeHead(500).end());
  });

  async function start() {
    const port = service.url ? Number(new URL(service.url).port) : 0;
    await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
    service.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }

  /** From here on, a connection is refused. */
  async function stop() {
    if (!server.listening) return;
    const closed = new Promise((resolve) => server.close(resolve));
    server.closeAllConnections();
    await closed;
  }

  await start();
  return service;
}

export type BedService = Awaited<ReturnType<typeof startBedService>>;

const newStay = (patient: unknown): Stay => ({
  admission_id: id(next++),
  admitted_at: "2026-12-26T14:20:00Z",
  patient,
  expected_discharge_date: null,
  discharge_ordered_at: null,
});

/** The rules of the service, in the same order. */
function refusalOf(stay: Stay | undefined, what: string, { date, reason }: StayChange): string | null {
  if (!stay) return "admission_closed";
  const isOrdered = stay.discharge_ordered_at !== null;
  const needsNoOrder = what === "expected-discharge" || what === "discharge";
  const needsOrder = what === "discharge/cancel" || reason === "discharge";
  if (needsNoOrder && isOrdered) return "discharge_already_ordered";
  if (needsOrder && !isOrdered) return "discharge_not_ordered";
  if (date && date < stay.admitted_at.slice(0, 10)) return "invalid_date";
  return what === "discharge/cancel" && !reason ? "reason_required" : null;
}

const PATIENT = { birth_date: "1971-09-04", gender: "male" };
