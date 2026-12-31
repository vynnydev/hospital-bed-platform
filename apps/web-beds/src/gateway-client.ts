interface GraphQLAnswer<Data> {
  data?: Data | null;
  errors?: { message: string; extensions?: { code?: string } }[];
}

/** Longer than the gateway waits for a service, so its answer usually comes first. */
const TIMEOUT_MS = 15_000;

/** The gateway answered with an error. The code says what is known about it. */
export class GatewayError extends Error {
  readonly code: string | undefined;

  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

/** Sends one query or mutation to the gateway, the only address the web app knows. */
export async function queryGateway<Data>(
  query: string,
  variables: Record<string, string> = {},
): Promise<Data> {
  const response = await fetch("/api/graphql", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/graphql-response+json" },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`The gateway answered ${response.status}`);

  // GraphQL can answer 200 and still carry errors.
  const { data, errors } = (await response.json()) as GraphQLAnswer<Data>;
  if (errors?.length || !data) {
    throw new GatewayError(errors?.[0]?.message ?? "Empty answer", errors?.[0]?.extensions?.code);
  }
  return data;
}
