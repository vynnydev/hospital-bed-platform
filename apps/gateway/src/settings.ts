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
  const url = value ? URL.parse(value) : null;
  // The value stays out of the message: it could carry a password.
  if (!value || !url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error(`${name} must be an http(s) URL without user or password. See .env.example`);
  }
  return value.replace(/\/+$/, "");
}

function readPort(value: string): number {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("GATEWAY_PORT must be a number between 1 and 65535");
  }
  return port;
}
