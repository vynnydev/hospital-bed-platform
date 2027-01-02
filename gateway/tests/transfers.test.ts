import assert from "node:assert/strict";
import { test } from "node:test";

import { ask, json, startRecording } from "./support.ts";

const TRANSFER_ID = "0197f3a0-0000-7000-8000-00000000000a";
const ADMISSION_ID = "0197f3a0-0000-7000-8000-00000000000b";
const BED_ID = "0197f3a0-0000-7000-8000-00000000000c";
const HOSPITAL_ID = "0197f3a0-0000-7000-8000-00000000000d";
const UNTIL = "2027-01-04T18:30:00Z";
const REASON = "Ar-condicionado do quarto com defeito";

const mutation = (name: string, input: string) => `mutation {
  result: ${name}(input: { ${input} }) {
    __typename
    ... on TransferSaved { transferId reservedUntil }
    ... on TransferRefused { reason warnings }
  }
}`;
const ending = (name: string, action: string) => ({
  name,
  query: (id = TRANSFER_ID) => mutation(name, `transferId: "${id}", reason: "${REASON}"`),
  path: `/transfers/${TRANSFER_ID}/${action}`,
  body: { reason: REASON } as object,
  answer: json(200, { id: TRANSFER_ID }),
  reservedUntil: null as string | null,
  refusals: ["transfer_closed", "step_changed", "reason_required"],
});

const step = (name: string, action: string, body: object, refusals: string[]) => ({
  ...ending(name, action),
  query: (id = TRANSFER_ID) => mutation(name, `transferId: "${id}"`),
  body,
  refusals: ["transfer_closed", "step_changed", "reservation_expired", ...refusals],
});

const actions = [
  {
    name: "requestTransfer",
    query: (id = ADMISSION_ID) =>
      mutation(
        "requestTransfer",
        `admissionId: "${id}", neededSpecialty: surgery, reason: "${REASON}"`,
      ),
    path: `/admissions/${ADMISSION_ID}/transfers`,
    body: { needed_specialty: "surgery", reason: REASON },
    answer: json(201, { id: TRANSFER_ID }),
    reservedUntil: null,
    refusals: ["admission_closed", "already_requested", "step_changed", "reason_required"],
  },
  {
    name: "approveTransfer",
    query: (id = TRANSFER_ID) =>
      mutation("approveTransfer", `transferId: "${id}", bedId: "${BED_ID}"`),
    path: `/transfers/${TRANSFER_ID}/approve`,
    body: { bed_id: BED_ID, minutes: null, justification: "" },
    answer: json(200, { id: TRANSFER_ID, reservation_id: BED_ID, expires_at: UNTIL }),
    reservedUntil: UNTIL,
    refusals: [
      "transfer_closed",
      "step_changed",
      "bed_not_available",
      "different_hospital",
      "invalid_duration",
    ],
  },
  ending("rejectTransfer", "reject"),
  ending("withdrawTransfer", "withdraw"),
  ending("cancelTransfer", "cancel"),
  step("startTransfer", "start", { justification: "" }, ["justification_required"]),
  step("completeTransfer", "complete", {}, []),
];

for (const { name, query, path, body, answer, reservedUntil, refusals } of actions) {
  test(`${name} sends one POST and returns the transfer`, async (t) => {
    const { calls, gateway } = await startRecording(t, answer);

    assert.deepEqual(await ask(gateway, query()), {
      data: { result: { __typename: "TransferSaved", transferId: TRANSFER_ID, reservedUntil } },
    });
    assert.deepEqual(
      calls.map((call) => ({ ...call, body: JSON.parse(call.body) as unknown })),
      [{ method: "POST", path, body }],
    );
  });

  test(`${name} turns each refusal into an expected result, not an error`, async (t) => {
    for (const reason of [...refusals, "not_found"]) {
      const status = reason === "not_found" ? 404 : 409;
      const { gateway } = await startRecording(t, json(status, { detail: reason, warnings: [] }));

      assert.deepEqual(await ask(gateway, query()), {
        data: { result: { __typename: "TransferRefused", reason, warnings: [] } },
      });
    }
  });

  test(`${name} without a clear answer is unknown, not repeated and not described in the log`, async (t) => {
    const warn = t.mock.method(console, "warn", () => {});
    const { calls, gateway } = await startRecording(t, json(500, { reason: REASON }));

    const unknown = await ask(gateway, query());

    assert.equal(unknown.errors?.[0]?.extensions?.code, "RESULT_UNKNOWN");
    assert.equal(calls.length, 1);
    assert.doesNotMatch(String(warn.mock.calls[0]?.arguments[0]), /condicionado/);
  });

  test(`${name} only lets an id reach the address of the service`, async (t) => {
    const { calls, gateway } = await startRecording(t, answer);

    assert.deepEqual(await ask(gateway, query(`${TRANSFER_ID}/../x`)), {
      data: { result: { __typename: "TransferRefused", reason: "not_found", warnings: [] } },
    });
    assert.deepEqual(calls, []);
  });
}

test("an approval with warnings asks for a justification, which is sent with the duration", async (t) => {
  const warnings = ["room_gender", "department_specialty"];
  const { calls, gateway } = await startRecording(
    t,
    json(409, { detail: "justification_required", warnings }),
  );

  const answer = await ask(
    gateway,
    mutation(
      "approveTransfer",
      `transferId: "${TRANSFER_ID}", bedId: "${BED_ID}", minutes: 30, justification: "Único leito"`,
    ),
  );

  assert.deepEqual(answer, {
    data: { result: { __typename: "TransferRefused", reason: "justification_required", warnings } },
  });
  assert.deepEqual(JSON.parse(calls[0]?.body ?? ""), {
    bed_id: BED_ID,
    minutes: 30,
    justification: "Único leito",
  });
});

test("starting sends the justification of a new warning", async (t) => {
  const { calls, gateway } = await startRecording(t, json(200, { id: TRANSFER_ID }));

  await ask(
    gateway,
    mutation("startTransfer", `transferId: "${TRANSFER_ID}", justification: "Combinado"`),
  );

  assert.deepEqual(JSON.parse(calls[0]?.body ?? ""), { justification: "Combinado" });
});

const CHECK = (bedId = BED_ID) =>
  `{ transferCheck(transferId: "${TRANSFER_ID}", bedId: "${bedId}") { refusal warnings } }`;

test("the check says what prevents the approval, and null is for what does not exist", async (t) => {
  const check = { refusal: null, warnings: ["room_gender"] };
  const { calls, gateway } = await startRecording(t, json(200, check));

  assert.deepEqual(await ask(gateway, CHECK()), { data: { transferCheck: check } });
  assert.deepEqual(await ask(gateway, CHECK("1&x=2")), { data: { transferCheck: null } });
  assert.deepEqual(
    calls.map((call) => call.path),
    [`/transfers/${TRANSFER_ID}/check?bed_id=${BED_ID}`],
  );

  const missing = await startRecording(t, json(404, {}));
  assert.deepEqual(await ask(missing.gateway, CHECK()), { data: { transferCheck: null } });
});

const LIST = (hospitalId = HOSPITAL_ID) => `{ transfers(hospitalId: "${hospitalId}") {
  id admissionId state reservedUntil transitStartedAt neededSpecialty reason requestedBy requestedAt
  dischargeOrderedAt endedAt endReason patient { name }
  origin { bedId bedName roomName departmentName floorId floorName }
  destination { bedId } expiredChoice { expiredAt bed { bedId } }
} }`;

test("the list keeps the order of the service and says where each patient goes", async (t) => {
  const place = {
    bed_id: BED_ID,
    bed_name: "A",
    room_name: "201",
    department_name: "UTI",
    floor_id: "f1",
    floor_name: "2º andar",
  };
  const pending = {
    id: "t1",
    admission_id: ADMISSION_ID,
    patient: { name: "Íris Modelo" },
    state: "pending",
    origin: place,
    destination: null,
    reserved_until: null,
    expired_choice: { bed: place, expired_at: UNTIL },
    needed_specialty: "surgery",
    reason: REASON,
    requested_by: "demo-nurse",
    requested_at: UNTIL,
    discharge_ordered_at: UNTIL,
    ended_at: null,
    end_reason: null,
  };
  const approved = {
    ...pending,
    id: "t2",
    state: "approved",
    destination: place,
    reserved_until: UNTIL,
    expired_choice: null,
  };
  const going = {
    ...approved,
    id: "t3",
    state: "in_progress",
    reserved_until: null,
    transit_started_at: UNTIL,
  };
  const { calls, gateway } = await startRecording(t, json(200, [pending, approved, going]));

  const first = {
    id: "t1",
    admissionId: ADMISSION_ID,
    state: "pending",
    reservedUntil: null,
    transitStartedAt: null,
    neededSpecialty: "surgery",
    reason: REASON,
    requestedBy: "demo-nurse",
    requestedAt: UNTIL,
    dischargeOrderedAt: UNTIL,
    endedAt: null,
    endReason: null,
    patient: { name: "Íris Modelo" },
    origin: {
      bedId: BED_ID,
      bedName: "A",
      roomName: "201",
      departmentName: "UTI",
      floorId: "f1",
      floorName: "2º andar",
    },
    destination: null,
    expiredChoice: { expiredAt: UNTIL, bed: { bedId: BED_ID } },
  };
  assert.deepEqual(await ask(gateway, LIST()), {
    data: {
      transfers: [
        first,
        {
          ...first,
          id: "t2",
          state: "approved",
          reservedUntil: UNTIL,
          destination: { bedId: BED_ID },
          expiredChoice: null,
        },
        {
          ...first,
          id: "t3",
          state: "in_progress",
          transitStartedAt: UNTIL,
          destination: { bedId: BED_ID },
          expiredChoice: null,
        },
      ],
    },
  });
  assert.deepEqual(await ask(gateway, LIST("x")), { data: { transfers: [] } });
  assert.deepEqual(
    calls.map((call) => call.path),
    [`/hospitals/${HOSPITAL_ID}/transfers`],
  );
});
