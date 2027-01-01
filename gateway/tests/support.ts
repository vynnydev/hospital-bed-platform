import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import type { TestContext } from "node:test";

import { createGateway } from "../src/gateway.ts";
import { createServiceClient } from "../src/service-client.ts";

/** A real HTTP server in place of the bed service. */
export async function startService(t: TestContext, handler: RequestListener): Promise<string> {
  const server = createServer(handler).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

export function gatewayFor(url: string, { isDevelopment = false, timeoutMs = 1000 } = {}) {
  return createGateway({
    services: { bedService: createServiceClient("bed-service", url, timeoutMs) },
    isDevelopment,
  });
}

export function post(gateway: ReturnType<typeof createGateway>, query: string, { headers = {}, variables = {} } = {}) {
  return gateway.fetch("http://gateway/api/graphql", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ query, variables }),
  });
}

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
export async function startRecording(t: TestContext, answer: RequestListener, timeoutMs = 5000) {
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

/** Answers every call the same way. */
export const json =
  (status: number, body: unknown): RequestListener =>
  (_request, response) =>
    response
      .writeHead(status, { "content-type": "application/json" })
      .end(JSON.stringify(body));

export async function ask(gateway: ReturnType<typeof gatewayFor>, query: string, variables = {}) {
  return (await (await post(gateway, query, { variables })).json()) as Answer;
}
