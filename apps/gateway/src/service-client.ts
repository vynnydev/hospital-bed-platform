export const TIMEOUT_MS = 5000;

export interface ServiceClient {
  readonly name: string;
  isReady(requestId: string): Promise<boolean>;
}

/** REST client of one service. Redirects are refused: a service never moves by itself. */
export function createServiceClient(
  name: string,
  baseUrl: string,
  timeoutMs = TIMEOUT_MS,
): ServiceClient {
  return {
    name,
    async isReady(requestId) {
      try {
        const response = await fetch(`${baseUrl}/health/ready`, {
          headers: { "x-request-id": requestId },
          redirect: "error",
          signal: AbortSignal.timeout(timeoutMs),
        });
        await response.body?.cancel();
        return response.ok;
      } catch (error) {
        console.warn(JSON.stringify({ requestId, service: name, error: describe(error) }));
        return false;
      }
    },
  };
}

/** Only the kind of failure. Messages can carry the address of the service. */
function describe(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const code = (error.cause as { code?: unknown } | undefined)?.code;
  return typeof code === "string" ? code : error.name;
}
