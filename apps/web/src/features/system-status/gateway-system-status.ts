import { queryGateway } from "@/gateway-client";

import type { SystemStatus } from "./system-status";

export const gatewaySystemStatus: SystemStatus = {
  async isReady() {
    try {
      const { systemStatus } = await queryGateway<{ systemStatus: { ready: boolean } }>(
        "{ systemStatus { ready } }",
      );
      return systemStatus.ready;
    } catch {
      return false;
    }
  },
};
