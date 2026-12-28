import { createSchema } from "graphql-yoga";

import type { ServiceClient } from "./service-client.ts";

export interface GatewayContext {
  requestId: string;
  services: { bedService: ServiceClient };
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const schema = createSchema<GatewayContext>({
  typeDefs: /* GraphQL */ `
    type Query {
      "Whether the platform can be used now."
      systemStatus: SystemStatus!
      "Every hospital, by name."
      hospitals: [Hospital!]!
      "A complete floor, in the order of the map. Null when it does not exist."
      floor(id: ID!): Floor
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

    type Hospital {
      id: ID!
      name: String!
      floors: [FloorSummary!]!
    }

    "A floor in the list of a hospital. What is inside it comes from the floor query."
    type FloorSummary {
      id: ID!
      name: String!
      "0 is the ground floor."
      level: Int!
    }

    type Floor {
      id: ID!
      name: String!
      "0 is the ground floor."
      level: Int!
      departments: [Department!]!
    }

    type Department {
      id: ID!
      name: String!
      rooms: [Room!]!
    }

    type Room {
      id: ID!
      name: String!
      corridorSide: CorridorSide!
      beds: [Bed!]!
    }

    type Bed {
      id: ID!
      name: String!
      kind: BedKind!
      state: BedState!
    }

    enum CorridorSide {
      left
      right
    }

    enum BedKind {
      inpatient
      observation
      extra
    }

    enum BedState {
      available
      reserved
      occupied
      awaiting_cleaning
      cleaning
      awaiting_release
      blocked
    }
  `,
  resolvers: {
    Query: {
      async systemStatus(_parent, _args, { requestId, services }) {
        const statuses = await Promise.all(
          Object.values(services).map(async (service) => ({
            name: service.name,
            ready: await service.isReady(requestId),
          })),
        );
        return { ready: statuses.every((status) => status.ready), services: statuses };
      },
      hospitals: (_parent, _args, { requestId, services }) =>
        services.bedService.get("/hospitals", requestId),
      floor(_parent, { id }: { id: string }, { requestId, services }) {
        // The id becomes part of an address, so nothing but an id may pass.
        if (!UUID.test(id)) return null;
        return services.bedService.get(`/floors/${id.toLowerCase()}`, requestId);
      },
    },
    Room: {
      corridorSide: (room: { corridor_side: string }) => room.corridor_side,
    },
  },
});
