import { GraphQLError } from "graphql";

export const TIMEOUT_MS = 5000;

export interface ServiceClient {
  readonly name: string;
  isReady(requestId: string): Promise<boolean>;
  /** The JSON of one resource, or null when it does not exist. Any other answer is a failure. */
  get(path: string, requestId: string): Promise<unknown>;
  /** Changes something. Sent once and never repeated: a second try could change it twice. */
  post(path: string, body: unknown, requestId: string): Promise<PostAnswer>;
}

/** 404 and 409 are answers, not failures: the service understood and said no. */
export interface PostAnswer {
  status: "done" | "refused" | "not_found";
  body: unknown;
}

const POST_STATUS: Partial<Record<number, PostAnswer["status"]>> = {
  200: "done",
  201: "done",
  404: "not_found",
  409: "refused",
};

// The connection was never opened, so the service received nothing.
const NEVER_SENT = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT"]);

/** REST client of one service. Redirects are refused: a service never moves by itself. */
export function createServiceClient(
  name: string,
  baseUrl: string,
  timeoutMs = TIMEOUT_MS,
): ServiceClient {
  const request = (path: string, requestId: string, body?: unknown) =>
    fetch(`${baseUrl}${path}`, {
      ...(body !== undefined && { method: "POST", body: JSON.stringify(body) }),
      headers: {
        "x-request-id": requestId,
        ...(body !== undefined && { "content-type": "application/json" }),
      },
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
    async post(path, body, requestId) {
      try {
        const response = await request(path, requestId, body);
        const status = POST_STATUS[response.status];
        if (status) return { status, body: (await response.json()) as unknown };
        await response.body?.cancel();
        warn(requestId, `HTTP ${response.status}`);
        if (response.status === 422) throw invalidInput();
      } catch (error) {
        if (error instanceof GraphQLError) throw error;
        const reason = describe(error);
        warn(requestId, reason);
        if (NEVER_SENT.has(reason)) throw unavailable();
      }
      throw unknownResult();
    },
  };
}

/** What the browser may know about a failure. The reason stays in the log. */
function unavailable() {
  return new GraphQLError("Service unavailable", { extensions: { code: "SERVICE_UNAVAILABLE" } });
}

function invalidInput() {
  return new GraphQLError("Invalid input", { extensions: { code: "BAD_USER_INPUT" } });
}

/** The change may have been saved. Whoever asked has to look before trying again. */
function unknownResult() {
  return new GraphQLError("Result unknown", { extensions: { code: "RESULT_UNKNOWN" } });
}

/** Only the kind of failure. Messages can carry the address of the service. */
function describe(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const code = (error.cause as { code?: unknown } | undefined)?.code;
  return typeof code === "string" ? code : error.name;
}
