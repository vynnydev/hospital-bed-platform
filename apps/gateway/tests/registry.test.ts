import assert from "node:assert/strict";
import type { RequestListener } from "node:http";
import { type TestContext, test } from "node:test";

import { gatewayFor, post, startService } from "./support.ts";

const FLOOR_ID = "0197f3a0-0000-7000-8000-000000000001";
const HOSPITALS_QUERY = "{ hospitals { id name floors { id name level } } }";
const FLOOR_QUERY = `query ($id: ID!) {
  floor(id: $id) {
    id name level
    departments { id name rooms { id name corridorSide beds { id name kind state } } }
  }
}`;
const STATES = [
  "available",
  "reserved",
  "occupied",
  "awaiting_cleaning",
  "cleaning",
  "awaiting_release",
  "blocked",
];

const hospitals = [
  {
    id: "h1",
    name: "Hospital Modelo",
    // The service sends the floors of this list without what is inside them.
    floors: [{ id: FLOOR_ID, name: "2º andar", level: 2, departments: [] }],
  },
];

const floor = {
  id: FLOOR_ID,
  name: "2º andar",
  level: 2,
  departments: [
    {
      id: "d1",
      name: "UTI",
      position: 1,
      rooms: [
        {
          id: "r1",
          name: "201",
          corridor_side: "left",
          position: 1,
          beds: STATES.map((state, index) => ({
            id: `b${index}`,
            name: String(index),
            kind: index ? "inpatient" : "extra",
            position: index + 1,
            state,
          })),
        },
        { id: "r2", name: "202", corridor_side: "right", position: 1, beds: [] },
      ],
    },
  ],
};

interface Answer {
  data?: { hospitals?: unknown; floor?: unknown } | null;
  errors?: { message: string; extensions?: { code?: string } }[];
}

/** Answers every call with the same JSON and keeps the paths that were asked. */
async function startRegistry(t: TestContext, status: number, body: unknown) {
  const paths: (string | undefined)[] = [];
  const url = await startService(t, (request, response) => {
    paths.push(request.url);
    response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
  });
  return { paths, gateway: gatewayFor(url) };
}

async function ask(gateway: ReturnType<typeof gatewayFor>, query: string, variables = {}) {
  return (await (await post(gateway, query, { variables })).json()) as Answer;
}

test("lists the hospitals and their floors with one call", async (t) => {
  const { gateway, paths } = await startRegistry(t, 200, hospitals);

  assert.deepEqual(await ask(gateway, HOSPITALS_QUERY), {
    data: {
      hospitals: [
        {
          id: "h1",
          name: "Hospital Modelo",
          floors: [{ id: FLOOR_ID, name: "2º andar", level: 2 }],
        },
      ],
    },
  });
  assert.deepEqual(paths, ["/hospitals"]);
});

test("a complete floor comes in the same order, with one call", async (t) => {
  const { gateway, paths } = await startRegistry(t, 200, floor);

  assert.deepEqual(await ask(gateway, FLOOR_QUERY, { id: FLOOR_ID }), {
    data: {
      floor: {
        id: FLOOR_ID,
        name: "2º andar",
        level: 2,
        departments: [
          {
            id: "d1",
            name: "UTI",
            rooms: [
              {
                id: "r1",
                name: "201",
                corridorSide: "left",
                beds: STATES.map((state, index) => ({
                  id: `b${index}`,
                  name: String(index),
                  kind: index ? "inpatient" : "extra",
                  state,
                })),
              },
              { id: "r2", name: "202", corridorSide: "right", beds: [] },
            ],
          },
        ],
      },
    },
  });
  assert.deepEqual(paths, [`/floors/${FLOOR_ID}`]);
});

test("repeating a floor in one query calls the service once", async (t) => {
  const { gateway, paths } = await startRegistry(t, 200, floor);
  const repeated = Array.from({ length: 20 }, (_, i) => `f${i}: floor(id: "${FLOOR_ID}") { name }`);

  const { errors } = await ask(gateway, `{ ${repeated.join(" ")} }`);

  assert.equal(errors, undefined);
  assert.equal(paths.length, 1);
});

test("a floor that does not exist is null, not an error", async (t) => {
  const { gateway } = await startRegistry(t, 404, { detail: "not_found" });

  assert.deepEqual(await ask(gateway, FLOOR_QUERY, { id: FLOOR_ID }), { data: { floor: null } });
});

for (const id of ["", "1", "../hospitals", `${FLOOR_ID}/../../hospitals`, `${FLOOR_ID}?x=1`]) {
  test(`the id ${JSON.stringify(id)} never reaches the service`, async (t) => {
    const { gateway, paths } = await startRegistry(t, 200, floor);

    assert.deepEqual(await ask(gateway, FLOOR_QUERY, { id }), { data: { floor: null } });
    assert.deepEqual(paths, []);
  });
}

const failures: { name: string; handler: RequestListener }[] = [
  { name: "answers 500", handler: (_, response) => response.writeHead(500).end("db at 10.0.0.1") },
  { name: "answers something that is not JSON", handler: (_, response) => response.end("<html>") },
  { name: "never answers", handler: () => {} },
];

for (const { name, handler } of failures) {
  test(`a service that ${name} becomes a clear error`, { timeout: 3000 }, async (t) => {
    const warn = t.mock.method(console, "warn", () => {});
    const url = await startService(t, handler);

    const answer = await ask(gatewayFor(url, { timeoutMs: 200 }), HOSPITALS_QUERY);

    assert.equal(answer.errors?.[0]?.message, "Service unavailable");
    assert.equal(answer.errors[0].extensions?.code, "SERVICE_UNAVAILABLE");
    assert.doesNotMatch(JSON.stringify(answer), /127\.0\.0\.1|10\.0\.0\.1/);
    assert.equal(warn.mock.callCount(), 1, "the reason goes to the log");
  });
}

test("a service that is down does not show its address", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});

  const answer = await ask(gatewayFor("http://127.0.0.1:1"), FLOOR_QUERY, { id: FLOOR_ID });

  assert.equal(answer.errors?.[0]?.extensions?.code, "SERVICE_UNAVAILABLE");
  assert.doesNotMatch(JSON.stringify(answer) + String(warn.mock.calls[0]?.arguments[0]), /127\.0/);
});
