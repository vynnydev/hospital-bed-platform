import { GraphQLError } from "graphql";

export const TIMEOUT_MS = 5000;

export interface ServiceClient {
  readonly name: string;
  isReady(requestId: string): Promise<boolean>;
  /** The JSON of one resource, or null when it does not exist. Any other answer is a failure. */
  get(path: string, requestId: string): Promise<unknown>;
}

/** REST client of one service. Redirects are refused: a service never moves by itself. */
export function createServiceClient(
  name: string,
  baseUrl: string,
  timeoutMs = TIMEOUT_MS,
): ServiceClient {
  const request = (path: string, requestId: string) =>
    fetch(`${baseUrl}${path}`, {
      headers: { "x-request-id": requestId },
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
  const warn = (requestId: string, error: string) =>
    console.warn(JSON.stringify({ requestId, service: name, error }));

  return {
    name,
    async isReady(requestId) {
      try {
        const response = await request("/health/ready", requestId);
        await response.body?.cancel();
        return response.ok;
      } catch (error) {
        warn(requestId, describe(error));
        return false;
      }
    },
    async get(path, requestId) {
      try {
        const response = await request(path, requestId);
        if (response.ok) return (await response.json()) as unknown;
        await response.body?.cancel();
        if (response.status === 404) return null;
        warn(requestId, `HTTP ${response.status}`);
      } catch (error) {
        warn(requestId, describe(error));
      }
      throw unavailable();
    },
  };
}

/** What the browser may know about a failure. The reason stays in the log. */
function unavailable() {
  return new GraphQLError("Service unavailable", { extensions: { code: "SERVICE_UNAVAILABLE" } });
}

/** Only the kind of failure. Messages can carry the address of the service. */
function describe(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const code = (error.cause as { code?: unknown } | undefined)?.code;
  return typeof code === "string" ? code : error.name;
}
