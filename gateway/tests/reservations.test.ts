import assert from "node:assert/strict";
import { test } from "node:test";

import { ask, json, startRecording } from "./support.ts";

const BED_ID = "0197f3a0-0000-7000-8000-00000000000a";
const REQUEST_ID = "0197f3a0-0000-7000-8000-00000000000b";
const RESERVATION_ID = "0197f3a0-0000-7000-8000-00000000000c";
const HOSPITAL_ID = "0197f3a0-0000-7000-8000-00000000000d";
const EXPIRES_AT = "2026-12-31T14:00:00Z";
const REASON = "Chegada prevista para as 10h";

const reserve = (bedId = BED_ID, more = "") => `mutation {
  result: reserveBed(input: { bedId: "${bedId}", bedRequestId: "${REQUEST_ID}", reason: "${REASON}" ${more} }) {
    __typename
    ... on BedReserved { reservationId expiresAt }
    ... on ReservationRefused { reason }
  }
}`;
const cancel = (reservationId = RESERVATION_ID) => `mutation {
  result: cancelReservation(input: { reservationId: "${reservationId}", reason: "${REASON}" }) {
    __typename
    ... on ReservationCancelled { reservationId }
    ... on ReservationRefused { reason }
  }
}`;

const actions = [
  {
    name: "reserving",
    query: reserve,
    path: `/beds/${BED_ID}/reservation`,
    body: { bed_request_id: REQUEST_ID, reason: REASON, minutes: null },
    answer: json(201, { id: RESERVATION_ID, expires_at: EXPIRES_AT }),
    result: { __typename: "BedReserved", reservationId: RESERVATION_ID, expiresAt: EXPIRES_AT },
    refusals: [
      "bed_not_available",
      "patient_already_admitted",
      "patient_already_reserved",
      "different_hospital",
      "reason_required",
      "invalid_duration",
    ],
  },
  {
    name: "cancelling",
    query: cancel,
    path: `/reservations/${RESERVATION_ID}/cancel`,
    body: { reason: REASON },
    answer: json(200, { id: RESERVATION_ID }),
    result: { __typename: "ReservationCancelled", reservationId: RESERVATION_ID },
    refusals: ["reservation_ended", "reason_required", "held_for_transfer"],
  },
];

for (const { name, query, path, body, answer, result, refusals } of actions) {
  test(`${name} sends one POST and returns the reservation`, async (t) => {
    const { calls, gateway } = await startRecording(t, answer);

    assert.deepEqual(await ask(gateway, query()), { data: { result } });
    assert.deepEqual(
      calls.map((call) => ({ ...call, body: JSON.parse(call.body) as unknown })),
      [{ method: "POST", path, body }],
    );
  });

  for (const reason of [...refusals, "not_found"]) {
    test(`${name} with the refusal ${reason} is an expected result, not an error`, async (t) => {
      const status = reason === "not_found" ? 404 : 409;
      const { gateway } = await startRecording(t, json(status, { detail: reason }));

      assert.deepEqual(await ask(gateway, query()), {
        data: { result: { __typename: "ReservationRefused", reason } },
      });
    });
  }

  test(`${name} without a clear answer is unknown, not repeated and not described in the log`, async (t) => {
    const warn = t.mock.method(console, "warn", () => {});
    const { calls, gateway } = await startRecording(t, json(500, { reason: REASON }));

    const unknown = await ask(gateway, query());

    assert.equal(unknown.errors?.[0]?.extensions?.code, "RESULT_UNKNOWN");
    assert.equal(calls.length, 1);
    assert.doesNotMatch(String(warn.mock.calls[0]?.arguments[0]), /Chegada/);
  });

  test(`${name} only lets an id reach the address of the service`, async (t) => {
    const { calls, gateway } = await startRecording(t, answer);

    assert.deepEqual(await ask(gateway, query(`${BED_ID}/../x`)), {
      data: { result: { __typename: "ReservationRefused", reason: "not_found" } },
    });
    assert.deepEqual(calls, []);
  });
}

test("the duration is sent in minutes", async (t) => {
  const { calls, gateway } = await startRecording(
    t,
    json(201, { id: RESERVATION_ID, expires_at: EXPIRES_AT }),
  );

  await ask(gateway, reserve(BED_ID, "minutes: 30"));

  assert.equal((JSON.parse(calls[0]?.body ?? "") as { minutes: number }).minutes, 30);
});

const QUERY = `{ bedReservation(bedId: "${BED_ID}") {
  id bedRequestId reason reservedAt expiresAt transferId transitStartedAt patient { name }
} }`;

test("a reserved bed says for whom and until when", async (t) => {
  const { gateway } = await startRecording(
    t,
    json(200, {
      id: RESERVATION_ID,
      bed_request_id: REQUEST_ID,
      reason: REASON,
      reserved_at: "2026-12-31T12:00:00Z",
      expires_at: EXPIRES_AT,
      patient: { name: "Ana Exemplo" },
    }),
  );

  assert.deepEqual(await ask(gateway, QUERY), {
    data: {
      bedReservation: {
        id: RESERVATION_ID,
        bedRequestId: REQUEST_ID,
        reason: REASON,
        reservedAt: "2026-12-31T12:00:00Z",
        expiresAt: EXPIRES_AT,
        transferId: null,
        transitStartedAt: null,
        patient: { name: "Ana Exemplo" },
      },
    },
  });
});

test("a bed without a reservation is null", async (t) => {
  const { gateway } = await startRecording(t, json(404, {}));

  assert.deepEqual(await ask(gateway, QUERY), { data: { bedReservation: null } });
});

test("who waits shows the reserved bed, and an older answer without it still works", async (t) => {
  const held = { reservation_id: RESERVATION_ID, bed_id: BED_ID, expires_at: EXPIRES_AT };
  const { gateway } = await startRecording(
    t,
    json(200, [{ id: "r1", reservation: held }, { id: "r2", reservation: null }, { id: "r3" }]),
  );

  const answer = await ask(
    gateway,
    `{ bedRequests(hospitalId: "${HOSPITAL_ID}") { id reservation { reservationId bedId expiresAt } } }`,
  );

  assert.deepEqual(answer, {
    data: {
      bedRequests: [
        {
          id: "r1",
          reservation: { reservationId: RESERVATION_ID, bedId: BED_ID, expiresAt: EXPIRES_AT },
        },
        { id: "r2", reservation: null },
        { id: "r3", reservation: null },
      ],
    },
  });
});

test("admitting a patient who has another bed reserved is an expected refusal", async (t) => {
  const { gateway } = await startRecording(
    t,
    json(409, { detail: "reserved_elsewhere", warnings: [] }),
  );

  const answer = await ask(
    gateway,
    `mutation { admitPatient(input: { bedId: "${BED_ID}", bedRequestId: "${REQUEST_ID}" }) {
      ... on AdmissionRefused { reason }
    } }`,
  );

  assert.deepEqual(answer, { data: { admitPatient: { reason: "reserved_elsewhere" } } });
});
