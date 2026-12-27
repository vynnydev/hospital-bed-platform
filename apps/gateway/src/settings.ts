export interface Settings {
  host: string;
  port: number;
  isDevelopment: boolean;
  /** Address of each service. A new service is one more entry here. */
  services: { bedService: string };
}

export function readSettings(env: NodeJS.ProcessEnv): Settings {
  return {
    host: env.GATEWAY_HOST ?? "127.0.0.1",
    port: readPort(env.GATEWAY_PORT ?? "8000"),
    isDevelopment: env.NODE_ENV !== "production",
    services: { bedService: readUrl(env, "BED_SERVICE_URL") },
  };
}

function readUrl(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value || !URL.canParse(value)) throw new Error(`${name} must be a URL. See .env.example`);
  return value.replace(/\/+$/, "");
}

function readPort(value: string): number {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("GATEWAY_PORT must be a number between 1 and 65535");
  }
  return port;
}
