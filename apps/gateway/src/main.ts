import { createServer } from "node:http";

import { createGateway } from "./gateway.ts";
import { createServiceClient } from "./service-client.ts";
import { readSettings } from "./settings.ts";

const settings = readSettings(process.env);
const gateway = createGateway({
  services: { bedService: createServiceClient("bed-service", settings.services.bedService) },
  isDevelopment: settings.isDevelopment,
});

const server = createServer(gateway);
server.listen(settings.port, settings.host, () => {
  console.info(`Gateway on http://${settings.host}:${settings.port}/api/graphql`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close();
    server.closeIdleConnections();
  });
}
