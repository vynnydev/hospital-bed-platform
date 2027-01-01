import assert from "node:assert/strict";
import { test } from "node:test";

import { ask, json, startRecording } from "./support.ts";

const ADMISSION_ID = "0197f3a0-0000-7000-8000-00000000000a";
const BED_ID = "0197f3a0-0000-7000-8000-00000000000b";
const RESULT = `{
  __typename
  ... on DischargeSaved { admissionId }
  ... on DischargeRefused { reason }
}`;

const actions: { field: string; input?: string; path: string; body: object }[] = [
  { field: "planDischarge", input: 'date: "2027-01-05"', path: "expected-discharge", body: { date: "2027-01-05" } },
  { field: "planDischarge", input: "date: null", path: "expected-discharge", body: { date: null } },
  { field: "orderDischarge", path: "discharge", body: {} },
  { field: "cancelDischarge", input: 'reason: "Febre"', path: "discharge/cancel", body: { reason: "Febre" } },
  { field: "confirmDeparture", input: "reason: death", path: "departure", body: { reason: "death" } },
];

const mutation = (field: string, admissionId: string, input?: string) => {
  const id = `admissionId: "${admissionId}"`;
  return `mutation { result: ${field}(${input ? `input: { ${id}, ${input} }` : id}) ${RESULT} }`;
};

for (const { field, input, path, body } of actions) {
  const name = input ? `${field} with ${input}` : field;
  const query = mutation(field, ADMISSION_ID, input);

  test(`${name} sends one POST and returns the admission`, async (t) => {
    const { calls, gateway } = await startRecording(t, json(200, { id: ADMISSION_ID }));

    assert.deepEqual(await ask(gateway, query), {
      data: { result: { __typename: "DischargeSaved", admissionId: ADMISSION_ID } },
    });
    assert.deepEqual(
      calls.map((call) => ({ ...call, body: JSON.parse(call.body) as unknown })),
      [{ method: "POST", path: `/admissions/${ADMISSION_ID}/${path}`, body }],
    );
  });

  test(`${name} without a clear answer is unknown, not repeated and not described in the log`, async (t) => {
    const warn = t.mock.method(console, "warn", () => {});
    const { calls, gateway } = await startRecording(t, json(500, { reason: "Febre" }));

    const answer = await ask(gateway, query);

    assert.equal(answer.errors?.[0]?.extensions?.code, "RESULT_UNKNOWN");
    assert.equal(calls.length, 1);
    assert.doesNotMatch(String(warn.mock.calls[0]?.arguments[0]), /Febre/);
  });

  test(`${name} only lets an id reach the address of the service`, async (t) => {
    const { calls, gateway } = await startRecording(t, json(200, {}));

    assert.deepEqual(await ask(gateway, mutation(field, `${ADMISSION_ID}/../x`, input)), {
      data: { result: { __typename: "DischargeRefused", reason: "not_found" } },
    });
    assert.deepEqual(calls, []);
  });
}

for (const [status, reason] of [
  [409, "admission_closed"],
  [409, "bed_changed"],
  [409, "discharge_not_ordered"],
  [409, "discharge_already_ordered"],
  [409, "reason_required"],
  [409, "invalid_date"],
  [404, "not_found"],
] as const) {
  test(`the refusal ${reason} is an expected result, not an error`, async (t) => {
    const { gateway } = await startRecording(t, json(status, { detail: reason }));

    assert.deepEqual(await ask(gateway, mutation("orderDischarge", ADMISSION_ID)), {
      data: { result: { __typename: "DischargeRefused", reason } },
    });
  });
}

test("a date left out does not become a request to remove it", async (t) => {
  t.mock.method(console, "warn", () => {});
  const { calls, gateway } = await startRecording(t, json(422, {}));

  const answer = await ask(
    gateway,
    `mutation { planDischarge(input: { admissionId: "${ADMISSION_ID}" }) { __typename } }`,
  );

  assert.equal(answer.errors?.[0]?.extensions?.code, "BAD_USER_INPUT");
  assert.deepEqual(calls.map((call) => call.body), ["{}"]);
});

test("the occupant comes with the admission and what is known about the discharge", async (t) => {
  const { gateway } = await startRecording(
    t,
    json(200, {
      admission_id: ADMISSION_ID,
      expected_discharge_date: "2027-01-05",
      discharge_ordered_at: "2026-12-31T12:00:00Z",
    }),
  );

  const answer = await ask(
    gateway,
    `{ bedOccupant(bedId: "${BED_ID}") { admissionId expectedDischargeDate dischargeOrderedAt } }`,
  );

  assert.deepEqual(answer, {
    data: {
      bedOccupant: {
        admissionId: ADMISSION_ID,
        expectedDischargeDate: "2027-01-05",
        dischargeOrderedAt: "2026-12-31T12:00:00Z",
      },
    },
  });
});
