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
