import { randomUUID } from "node:crypto";

import { createYoga } from "graphql-yoga";

import { type GatewayContext, schema } from "./schema.ts";
import type { ServiceClient } from "./service-client.ts";

interface Options {
  services: readonly ServiceClient[];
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
    requestId: {
      // Created here, never taken from the browser. Also used in the logs and in the answer.
      trustHeader: false,
      generateRequestId: ({ request }) => {
        const id = randomUUID();
        requestIds.set(request, id);
        return id;
      },
    },
    context: ({ request }) => ({ requestId: requestIds.get(request) ?? randomUUID(), services }),
  });
}
