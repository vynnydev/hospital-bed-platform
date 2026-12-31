import assert from "node:assert/strict";
import { test } from "node:test";

import { ask, json, startRecording } from "./support.ts";

const TASK_ID = "0197f3a0-0000-7000-8000-00000000000a";
const HOSPITAL_ID = "0197f3a0-0000-7000-8000-00000000000c";
const RESULT = `{
  __typename
  ... on CleaningStepTaken { bedState }
  ... on CleaningRefused { reason }
}`;

const steps = [
  { field: "startCleaning", step: "start", state: "cleaning" },
  { field: "finishCleaning", step: "finish", state: "awaiting_release" },
  { field: "releaseBed", step: "release", state: "available" },
  { field: "rejectCleaning", step: "reject", state: "awaiting_cleaning", note: "Piso molhado" },
];

const mutation = (field: string, taskId: string, note?: string) =>
  note === undefined
    ? `mutation { result: ${field}(taskId: "${taskId}") ${RESULT} }`
    : `mutation { result: ${field}(input: { taskId: "${taskId}", note: "${note}" }) ${RESULT} }`;

for (const { field, step, state, note } of steps) {
  const query = mutation(field, TASK_ID, note);

  test(`${field} sends one POST and returns the state of the bed`, async (t) => {
    const { calls, gateway } = await startRecording(t, json(200, { id: TASK_ID, state }));

    assert.deepEqual(await ask(gateway, query), {
      data: { result: { __typename: "CleaningStepTaken", bedState: state } },
    });
    assert.deepEqual(
      calls.map((call) => ({ ...call, body: JSON.parse(call.body) as unknown })),
      [{ method: "POST", path: `/cleaning-tasks/${TASK_ID}/${step}`, body: note ? { note } : {} }],
    );
  });

  test(`${field} without a clear answer is unknown, not repeated and not described in the log`, async (t) => {
    const warn = t.mock.method(console, "warn", () => {});
    const { calls, gateway } = await startRecording(t, json(500, { note: "Piso molhado" }));

    const answer = await ask(gateway, query);

    assert.equal(answer.errors?.[0]?.extensions?.code, "RESULT_UNKNOWN");
    assert.equal(calls.length, 1);
    assert.doesNotMatch(String(warn.mock.calls[0]?.arguments[0]), /Piso/);
  });

  test(`${field} only lets an id reach the address of the service`, async (t) => {
    const { calls, gateway } = await startRecording(t, json(200, {}));

    assert.deepEqual(await ask(gateway, mutation(field, `${TASK_ID}/../x`, note)), {
      data: { result: { __typename: "CleaningRefused", reason: "not_found" } },
    });
    assert.deepEqual(calls, []);
  });
}

for (const [status, reason] of [
  [409, "step_changed"],
  [409, "task_closed"],
  [409, "note_required"],
  [404, "not_found"],
] as const) {
  test(`the refusal ${reason} is an expected result, not an error`, async (t) => {
    const { gateway } = await startRecording(t, json(status, { detail: reason }));

    assert.deepEqual(await ask(gateway, mutation("rejectCleaning", TASK_ID, "")), {
      data: { result: { __typename: "CleaningRefused", reason } },
    });
  });
}

test("the queue is translated, in one call and in the order of the service", async (t) => {
  const task = (id: string, extra: object) => ({
    id,
    bed_id: `bed-${id}`,
    bed_name: "A",
    room_name: "201",
    department_name: "UTI",
    floor_id: "f2",
    floor_name: "2º andar",
    state: "awaiting_cleaning",
    waiting_since: "2026-12-31T12:00:00Z",
    step_started_at: "2026-12-31T12:30:00Z",
    started_by: null,
    rejection_note: null,
    ...extra,
  });
  const { calls, gateway } = await startRecording(
    t,
    json(200, [task("t2", { rejection_note: "Piso molhado" }), task("t1", { state: "cleaning", started_by: "demo-cleaner" })]),
  );

  const answer = await ask(
    gateway,
    `{ cleaningTasks(hospitalId: "${HOSPITAL_ID}") {
      id bedId bedName roomName departmentName floorId floorName
      state waitingSince stepStartedAt startedBy rejectionNote
    } }`,
  );

  const translated = {
    bedName: "A",
    roomName: "201",
    departmentName: "UTI",
    floorId: "f2",
    floorName: "2º andar",
    waitingSince: "2026-12-31T12:00:00Z",
    stepStartedAt: "2026-12-31T12:30:00Z",
  };
  assert.deepEqual(answer, {
    data: {
      cleaningTasks: [
        { ...translated, id: "t2", bedId: "bed-t2", state: "awaiting_cleaning", startedBy: null, rejectionNote: "Piso molhado" },
        { ...translated, id: "t1", bedId: "bed-t1", state: "cleaning", startedBy: "demo-cleaner", rejectionNote: null },
      ],
    },
  });
  assert.deepEqual(calls.map((call) => call.path), [`/hospitals/${HOSPITAL_ID}/cleaning-tasks`]);
});

test("a queue without a valid hospital is empty", async (t) => {
  const { calls, gateway } = await startRecording(t, json(200, []));

  assert.deepEqual(await ask(gateway, `{ cleaningTasks(hospitalId: "../x") { id } }`), {
    data: { cleaningTasks: [] },
  });
  assert.deepEqual(calls, []);
});
