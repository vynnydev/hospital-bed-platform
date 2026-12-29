interface GraphQLAnswer<Data> {
  data?: Data | null;
  errors?: { message: string }[];
}

/** Sends one query to the gateway, the only address the web app knows. */
export async function queryGateway<Data>(
  query: string,
  variables: Record<string, string> = {},
): Promise<Data> {
  const response = await fetch("/api/graphql", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/graphql-response+json" },
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) throw new Error(`The gateway answered ${response.status}`);

  // GraphQL can answer 200 and still carry errors.
  const { data, errors } = (await response.json()) as GraphQLAnswer<Data>;
  if (errors?.length || !data) throw new Error(errors?.[0]?.message ?? "Empty answer");
  return data;
}
