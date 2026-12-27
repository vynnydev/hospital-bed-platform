import assert from "node:assert/strict";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { type TestContext, test } from "node:test";

import { createGateway } from "../src/gateway.ts";
import { createServiceClient } from "../src/service-client.ts";

const STATUS_QUERY = "{ systemStatus { ready services { name ready } } }";

/** A real HTTP server in place of the bed service. */
async function startService(t: TestContext, handler: RequestListener): Promise<string> {
  const server = createServer(handler).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

function gatewayFor(url: string, { isDevelopment = false, timeoutMs = 1000 } = {}) {
  return createGateway({
    services: [createServiceClient("bed-service", url, timeoutMs)],
    isDevelopment,
  });
}

function post(gateway: ReturnType<typeof createGateway>, query: string, headers = {}) {
  return gateway.fetch("http://gateway/api/graphql", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ query }),
  });
}

async function statusOf(gateway: ReturnType<typeof createGateway>) {
  const response = await post(gateway, STATUS_QUERY);
  return ((await response.json()) as { data: { systemStatus: unknown } }).data.systemStatus;
}

for (const { status, ready } of [
  { status: 200, ready: true },
  { status: 503, ready: false },
]) {
  test(`ready is ${ready} when the service answers ${status}`, async (t) => {
    const paths: (string | undefined)[] = [];
    const url = await startService(t, (request, response) => {
      paths.push(request.url);
      response.writeHead(status).end();
    });

    assert.deepEqual(await statusOf(gatewayFor(url)), {
      ready,
      services: [{ name: "bed-service", ready }],
    });
    assert.deepEqual(paths, ["/health/ready"]);
  });
}

test("a service that is down makes the system not ready", async (t) => {
  t.mock.method(console, "warn", () => {});

  assert.deepEqual(await statusOf(gatewayFor("http://127.0.0.1:1")), {
    ready: false,
    services: [{ name: "bed-service", ready: false }],
  });
});

test("a service that never answers stops at the timeout", { timeout: 3000 }, async (t) => {
  t.mock.method(console, "warn", () => {});
  const url = await startService(t, () => {});

  assert.deepEqual(await statusOf(gatewayFor(url, { timeoutMs: 50 })), {
    ready: false,
    services: [{ name: "bed-service", ready: false }],
  });
});

test("repeating the field in one query calls the service once", async (t) => {
  let calls = 0;
  const url = await startService(t, (_request, response) => {
    calls++;
    response.end();
  });
  const gateway = gatewayFor(url);
  const repeated = Array.from({ length: 50 }, (_, i) => `s${i}: systemStatus { ready }`).join(" ");

  const body = await (await post(gateway, `{ ${repeated} }`)).text();
  assert.match(body, /"s49":\{"ready":true\}/);
  assert.equal(calls, 1);

  await statusOf(gateway);
  assert.equal(calls, 2, "a new request asks again");
});

test("the log does not show the address of the service", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});

  await statusOf(gatewayFor("http://user:hidden@127.0.0.1:1"));

  const line = String(warn.mock.calls[0]?.arguments[0]);
  assert.match(line, /bed-service/);
  assert.doesNotMatch(line, /hidden|127\.0\.0\.1/);
});

test("the request id is created by the gateway and sent to the service", async (t) => {
  let received: string | string[] | undefined;
  const url = await startService(t, (request, response) => {
    received = request.headers["x-request-id"];
    response.end();
  });

  const response = await post(gatewayFor(url), STATUS_QUERY, { "x-request-id": "from-browser" });

  assert.match(String(received), /^[0-9a-f-]{36}$/);
  assert.equal(response.headers.get("x-request-id"), received);
});

test("unexpected errors do not reach the browser", async () => {
  const gateway = createGateway({
    services: [
      {
        name: "bed-service",
        isReady: () => Promise.reject(new Error("password=secret")),
      },
    ],
    isDevelopment: false,
  });

  const body = await (await post(gateway, STATUS_QUERY)).text();

  assert.match(body, /Unexpected error/);
  assert.doesNotMatch(body, /secret/);
});

test("other sites do not get permission to read answers", async (t) => {
  const url = await startService(t, (_request, response) => response.end());

  const response = await post(gatewayFor(url), STATUS_QUERY, { origin: "https://other.example" });

  assert.equal(response.headers.get("access-control-allow-origin"), null);
});

test("the gateway is live without calling any service", async () => {
  const response = await gatewayFor("http://127.0.0.1:1").fetch("http://gateway/health/live");

  assert.equal(response.status, 200);
});

for (const isDevelopment of [true, false]) {
  test(`the query editor is ${isDevelopment ? "open" : "closed"} when isDevelopment is ${isDevelopment}`, async () => {
    const response = await gatewayFor("http://127.0.0.1:1", { isDevelopment }).fetch(
      "http://gateway/api/graphql",
      { headers: { accept: "text/html" } },
    );

    assert.equal((await response.text()).includes("<!doctype html>"), isDevelopment);
  });
}
