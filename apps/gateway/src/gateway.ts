import { randomUUID } from "node:crypto";

import { createYoga, type Plugin } from "graphql-yoga";

import { type GatewayContext, schema } from "./schema.ts";
import type { ServiceClient } from "./service-client.ts";

interface Options {
  services: GatewayContext["services"];
  isDevelopment: boolean;
}

export function createGateway({ services, isDevelopment }: Options) {
  const requestIds = new WeakMap<Request, string>();

  return createYoga<object, GatewayContext>({
    schema,
    graphqlEndpoint: "/api/graphql",
    healthCheckEndpoint: "/health/live",
    landingPage: false,
    graphiql: isDevelopment,
    // The web app is served from the same origin, so no other site needs access.
    cors: false,
    plugins: [onlyJson],
    requestId: {
      // Created here, never taken from the browser. Also used in the logs and in the answer.
      trustHeader: false,
      generateRequestId: ({ request }) => {
        const id = randomUUID();
        requestIds.set(request, id);
        return id;
      },
    },
    context: ({ request }) => ({
      requestId: requestIds.get(request) ?? randomUUID(),
      services: { bedService: askOncePerRequest(services.bedService) },
    }),
  });
}

/**
 * A form on any other site can post to this address without asking the browser for permission.
 * It cannot send JSON, so nothing else is accepted.
 */
const onlyJson: Plugin = {
  onRequest({ request, endResponse, fetchAPI }) {
    const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    if (request.method === "POST" && type !== "application/json") {
      endResponse(new fetchAPI.Response("Only application/json is accepted", { status: 415 }));
    }
  },
};

/** Repeating a field with aliases in one query must not repeat the call to the service. */
function askOncePerRequest(service: ServiceClient): ServiceClient {
  let ready: Promise<boolean> | undefined;
  const answers = new Map<string, Promise<unknown>>();
  return {
    name: service.name,
    isReady: (requestId) => (ready ??= service.isReady(requestId)),
    get(path, requestId) {
      const answer = answers.get(path) ?? service.get(path, requestId);
      answers.set(path, answer);
      return answer;
    },
    post: (path, body, requestId) => service.post(path, body, requestId),
  };
}
