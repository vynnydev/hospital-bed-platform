import assert from "node:assert/strict";
import { test } from "node:test";

import { ask, json, startRecording } from "./support.ts";

const BED_ID = "0197f3a0-0000-7000-8000-00000000000a";
const BLOCK = `mutation ($input: BlockBedInput!) {
  result: blockBed(input: $input) {
    __typename
    ... on BedBlocked { blockId }
    ... on BedChangeRefused { reason }
  }
}`;
const UNBLOCK = `mutation ($bedId: ID!) {
  result: unblockBed(bedId: $bedId) {
    __typename
    ... on BedUnblocked { blockId }
    ... on BedChangeRefused { reason }
  }
}`;

const actions = [
  {
    name: "blocking",
    query: BLOCK,
    variables: { input: { bedId: BED_ID, reason: "other", note: "Obra ao lado" } },
    path: `/beds/${BED_ID}/block`,
    body: { reason: "other", note: "Obra ao lado" },
    status: 201,
    done: "BedBlocked",
    refusals: ["bed_occupied", "bed_reserved", "already_blocked", "note_required"],
  },
  {
    name: "unblocking",
    query: UNBLOCK,
    variables: { bedId: BED_ID },
    path: `/beds/${BED_ID}/unblock`,
    body: {},
    status: 200,
    done: "BedUnblocked",
    refusals: ["not_blocked"],
  },
];

for (const { name, query, variables, path, body, status, done, refusals } of actions) {
  test(`${name} sends one POST and returns the block`, async (t) => {
    const { calls, gateway } = await startRecording(t, json(status, { id: "b1" }));

    assert.deepEqual(await ask(gateway, query, variables), {
      data: { result: { __typename: done, blockId: "b1" } },
    });
    assert.deepEqual(
      calls.map((call) => ({ ...call, body: JSON.parse(call.body) as unknown })),
      [{ method: "POST", path, body }],
    );
  });

  for (const [code, reason] of [...refusals.map((r) => [409, r] as const), [404, "not_found"] as const]) {
    test(`${name} refused with ${reason} is an expected result, not an error`, async (t) => {
      const { gateway } = await startRecording(t, json(code, { detail: reason }));

      assert.deepEqual(await ask(gateway, query, variables), {
        data: { result: { __typename: "BedChangeRefused", reason } },
      });
    });
  }

  test(`${name} without a clear answer is unknown, not repeated and not described in the log`, async (t) => {
    const warn = t.mock.method(console, "warn", () => {});
    const { calls, gateway } = await startRecording(t, json(500, { note: "Obra ao lado" }));

    const answer = await ask(gateway, query, variables);

    assert.equal(answer.errors?.[0]?.extensions?.code, "RESULT_UNKNOWN");
    assert.equal(calls.length, 1);
    assert.doesNotMatch(String(warn.mock.calls[0]?.arguments[0]), /Obra/);
  });
}

test("a block without a note sends an empty one", async (t) => {
  const { calls, gateway } = await startRecording(t, json(201, { id: "b1" }));

  await ask(gateway, BLOCK, { input: { bedId: BED_ID, reason: "isolation" } });

  assert.deepEqual(JSON.parse(calls[0]?.body ?? ""), { reason: "isolation", note: "" });
});

test("the open block is translated, and a bed without one has null", async (t) => {
  const query = `{ bedBlock(bedId: "${BED_ID}") { id reason note startedAt } }`;
  const block = { id: "b1", reason: "maintenance", note: null };
  const blocked = await startRecording(t, json(200, { ...block, started_at: "2026-12-29T12:00:00Z" }));
  const free = await startRecording(t, json(404, { detail: "not_found" }));

  assert.deepEqual(await ask(blocked.gateway, query), {
    data: { bedBlock: { ...block, startedAt: "2026-12-29T12:00:00Z" } },
  });
  assert.equal(blocked.calls[0]?.path, `/beds/${BED_ID}/block`);
  assert.deepEqual(await ask(free.gateway, query), { data: { bedBlock: null } });
});

test("only ids reach the address of the service", async (t) => {
  const { calls, gateway } = await startRecording(t, json(200, {}));
  const bedId = `${BED_ID}/../../hospitals`;
  const refused = { data: { result: { __typename: "BedChangeRefused", reason: "not_found" } } };

  assert.deepEqual(await ask(gateway, BLOCK, { input: { bedId, reason: "isolation" } }), refused);
  assert.deepEqual(await ask(gateway, UNBLOCK, { bedId }), refused);
  assert.deepEqual(await ask(gateway, `{ bedBlock(bedId: "${bedId}") { id } }`), {
    data: { bedBlock: null },
  });
  assert.deepEqual(calls, []);
});
