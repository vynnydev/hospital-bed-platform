import { createSchema } from "graphql-yoga";

import type { ServiceClient } from "./service-client.ts";

export interface GatewayContext {
  requestId: string;
  services: readonly ServiceClient[];
}

export const schema = createSchema<GatewayContext>({
  typeDefs: /* GraphQL */ `
    type Query {
      "Whether the platform can be used now."
      systemStatus: SystemStatus!
    }

    type SystemStatus {
      "True only when every service is ready."
      ready: Boolean!
      services: [ServiceStatus!]!
    }

    type ServiceStatus {
      name: String!
      ready: Boolean!
    }
  `,
  resolvers: {
    Query: {
      async systemStatus(_parent, _args, { requestId, services }) {
        const statuses = await Promise.all(
          services.map(async (service) => ({
            name: service.name,
            ready: await service.isReady(requestId),
          })),
        );
        return { ready: statuses.every((status) => status.ready), services: statuses };
      },
    },
  },
});
