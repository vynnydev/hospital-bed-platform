import { useEffect, useState } from "react";

import type { SystemStatus } from "./system-status";

const messages = {
  checking: { icon: "…", text: "Verificando o sistema" },
  ready: { icon: "✓", text: "Sistema disponível" },
  unavailable: { icon: "!", text: "Sistema indisponível: verifique os serviços e o banco" },
} as const;

export function SystemStatusCard({ systemStatus }: { systemStatus: SystemStatus }) {
  const [state, setState] = useState<keyof typeof messages>("checking");

  useEffect(() => {
    let active = true;
    void systemStatus.isReady().then((ready) => {
      if (active) setState(ready ? "ready" : "unavailable");
    });
    return () => {
      active = false;
    };
  }, [systemStatus]);

  const { icon, text } = messages[state];
  return (
    <p role="status" className="rounded-card bg-surface p-6 shadow-lg">
      <span aria-hidden="true" className="mr-2 font-bold">
        {icon}
      </span>
      {text}
    </p>
  );
}
