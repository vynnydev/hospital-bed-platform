import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { type TestContext, test } from "node:test";

import { gatewayFor, post, startService } from "./support.ts";

const BED_ID = "0197f3a0-0000-7000-8000-00000000000a";
const REQUEST_ID = "0197f3a0-0000-7000-8000-00000000000b";
const HOSPITAL_ID = "0197f3a0-0000-7000-8000-00000000000c";
const ADMIT = `mutation ($input: AdmitPatientInput!) {
  admitPatient(input: $input) {
    __typename
    ... on PatientAdmitted { admissionId }
    ... on AdmissionRefused { reason warnings }
  }
}`;
const INPUT = { bedId: BED_ID, bedRequestId: REQUEST_ID };

const patient = { id: "p1", name: "Ana Exemplo", birth_date: "1980-05-17", gender: "female" };
const patientAnswer = { id: "p1", name: "Ana Exemplo", birthDate: "1980-05-17", gender: "female" };

interface Answer {
  data?: Record<string, unknown> | null;
  errors?: { message: string; extensions?: { code?: string } }[];
}

interface Call {
  method: string | undefined;
  path: string | undefined;
  body: string;
}

/** Keeps every call before it is answered. */
async function start(t: TestContext, answer: RequestListener, timeoutMs = 5000) {
  const calls: Call[] = [];
  const url = await startService(t, (request, response) => {
    let body = "";
    request.on("data", (chunk: Buffer) => (body += chunk.toString()));
    request.on("end", () => {
      calls.push({ method: request.method, path: request.url, body });
      answer(request, response);
    });
  });
  return { calls, gateway: gatewayFor(url, { timeoutMs }) };
}

const json =
  (status: number, body: unknown): RequestListener =>
  (_request, response) =>
    response
      .writeHead(status, { "content-type": "application/json" })
      .end(JSON.stringify(body));

async function ask(gateway: ReturnType<typeof gatewayFor>, query: string, variables = {}) {
  return (await (await post(gateway, query, { variables })).json()) as Answer;
}

test("admitting sends one POST and returns the admission", async (t) => {
  const { calls, gateway } = await start(t, json(201, { id: "a1" }));

  const answer = await ask(gateway, ADMIT, { input: { ...INPUT, justification: "Única vaga" } });

  assert.deepEqual(answer, {
    data: { admitPatient: { __typename: "PatientAdmitted", admissionId: "a1" } },
  });
  assert.deepEqual(
    calls.map(({ body, ...call }) => ({ ...call, body: JSON.parse(body) as unknown })),
    [
      {
        method: "POST",
        path: `/beds/${BED_ID}/admissions`,
        body: { bed_request_id: REQUEST_ID, justification: "Única vaga" },
      },
    ],
  );
});

for (const { reason, warnings } of [
  { reason: "bed_not_available", warnings: [] },
  { reason: "patient_already_admitted", warnings: [] },
  { reason: "different_hospital", warnings: [] },
  { reason: "justification_required", warnings: ["room_gender", "department_specialty"] },
]) {
  test(`the conflict ${reason} is an expected result, not an error`, async (t) => {
    const { gateway } = await start(t, json(409, { detail: reason, warnings }));

    assert.deepEqual(await ask(gateway, ADMIT, { input: INPUT }), {
      data: { admitPatient: { __typename: "AdmissionRefused", reason, warnings } },
    });
  });
}

test("a bed or request that does not exist is an expected result", async (t) => {
  const { gateway } = await start(t, json(404, { detail: "not_found" }));

  assert.deepEqual(await ask(gateway, ADMIT, { input: INPUT }), {
    data: { admitPatient: { __typename: "AdmissionRefused", reason: "not_found", warnings: [] } },
  });
});

const uncertain: { name: string; handler: RequestListener; timeoutMs?: number }[] = [
  { name: "never answers", handler: () => {}, timeoutMs: 500 },
  { name: "closes the connection", handler: (request) => request.socket.destroy() },
  { name: "answers 500", handler: json(500, {}) },
  { name: "answers 201 without JSON", handler: (_, response) => response.writeHead(201).end("<") },
];

for (const { name, handler, timeoutMs } of uncertain) {
  test(`when the service ${name}, the result is unknown and nothing is repeated`, async (t) => {
    t.mock.method(console, "warn", () => {});
    const { calls, gateway } = await start(t, handler, timeoutMs);

    const answer = await ask(gateway, ADMIT, { input: INPUT });

    assert.equal(answer.errors?.[0]?.extensions?.code, "RESULT_UNKNOWN");
    assert.equal(calls.length, 1);
  });
}

test("a service that is down received nothing, so the failure is certain", async (t) => {
  t.mock.method(console, "warn", () => {});

  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, "close");

  const answer = await ask(gatewayFor(`http://127.0.0.1:${port}`), ADMIT, { input: INPUT });

  assert.equal(answer.errors?.[0]?.extensions?.code, "SERVICE_UNAVAILABLE");
});

test("input refused by the service is reported as invalid", async (t) => {
  t.mock.method(console, "warn", () => {});
  const { gateway } = await start(t, json(422, {}));

  const answer = await ask(gateway, ADMIT, { input: INPUT });

  assert.equal(answer.errors?.[0]?.extensions?.code, "BAD_USER_INPUT");
});

test("the log of a failure has no name and no justification", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const { gateway } = await start(t, json(500, patient));

  await ask(gateway, ADMIT, { input: { ...INPUT, justification: "Ana Exemplo pediu" } });

  assert.equal(warn.mock.callCount(), 1);
  assert.doesNotMatch(String(warn.mock.calls[0]?.arguments[0]), /Ana/);
});

test("the queue, the check and the occupant are translated", async (t) => {
  const answers: Record<string, unknown> = {
    [`/hospitals/${HOSPITAL_ID}/bed-requests`]: [
      { id: REQUEST_ID, patient, needed_specialty: null, requested_at: "2026-12-29T12:00:00Z" },
    ],
    [`/beds/${BED_ID}/admission-check?bed_request_id=${REQUEST_ID}`]: {
      refusal: null,
      warnings: ["room_gender"],
    },
    [`/beds/${BED_ID}/occupant`]: { patient, admitted_at: "2026-12-29T13:00:00Z" },
  };
  const { gateway } = await start(t, (request, response) =>
    json(200, answers[request.url ?? ""])(request, response),
  );

  const answer = await ask(
    gateway,
    `{
      bedRequests(hospitalId: "${HOSPITAL_ID}") {
        id patient { id name birthDate gender } neededSpecialty requestedAt
      }
      admissionCheck(bedId: "${BED_ID}", bedRequestId: "${REQUEST_ID}") { refusal warnings }
      bedOccupant(bedId: "${BED_ID}") { patient { id name birthDate gender } admittedAt }
    }`,
  );

  assert.deepEqual(answer, {
    data: {
      bedRequests: [
        {
          id: REQUEST_ID,
          patient: patientAnswer,
          neededSpecialty: null,
          requestedAt: "2026-12-29T12:00:00Z",
        },
      ],
      admissionCheck: { refusal: null, warnings: ["room_gender"] },
      bedOccupant: { patient: patientAnswer, admittedAt: "2026-12-29T13:00:00Z" },
    },
  });
});

test("only ids reach the address of the service", async (t) => {
  const { calls, gateway } = await start(t, json(200, []));
  const bad = `${BED_ID}/../../hospitals`;

  const answer = await ask(
    gateway,
    `mutation { admitPatient(input: { bedId: "${bad}", bedRequestId: "${REQUEST_ID}" }) {
      ... on AdmissionRefused { reason }
    } }`,
  );
  const reads = await ask(
    gateway,
    `{ bedRequests(hospitalId: "${bad}") { id }
       admissionCheck(bedId: "${BED_ID}", bedRequestId: "${bad}") { refusal }
       bedOccupant(bedId: "${bad}") { admittedAt } }`,
  );

  assert.deepEqual(answer, { data: { admitPatient: { reason: "not_found" } } });
  assert.deepEqual(reads, { data: { bedRequests: [], admissionCheck: null, bedOccupant: null } });
  assert.deepEqual(calls, []);
});

const mutation = `mutation { admitPatient(input: { bedId: "${BED_ID}", bedRequestId: "${REQUEST_ID}" }) { __typename } }`;
const form = new FormData();
form.set("operations", JSON.stringify({ query: mutation }));
form.set("map", "{}");

/** What a page on another site can send without the browser asking the gateway first. */
const fromOtherSites: { name: string; init: RequestInit; query?: string }[] = [
  { name: "a form", init: { method: "POST", body: new URLSearchParams({ query: mutation }) } },
  { name: "a form with files", init: { method: "POST", body: form } },
  { name: "plain text", init: { method: "POST", body: JSON.stringify({ query: mutation }) } },
  { name: "a body without type", init: { method: "POST", body: Buffer.from(JSON.stringify({ query: mutation })) } },
  { name: "a link", init: {}, query: `?query=${encodeURIComponent(mutation)}` },
];

for (const { name, init, query = "" } of fromOtherSites) {
  test(`${name} from another site cannot admit a patient`, async (t) => {
    const { calls, gateway } = await start(t, json(201, { id: "a1" }));

    const response = await gateway.fetch(`http://gateway/api/graphql${query}`, init);

    assert.ok([405, 415].includes(response.status), `status ${response.status}`);
    assert.deepEqual(calls, []);
  });
}
