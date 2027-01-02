import { GatewayError } from "./gateway-client";

/** With these, the gateway is sure that nothing was saved. */
const NEVER_SAVED = new Set(["SERVICE_UNAVAILABLE", "BAD_USER_INPUT"]);

/** What is known when a change fails. Any doubt is "unknown", also when the network fails. */
export function afterFailure(error: unknown): { status: "not_sent" | "unknown" } {
  const code = error instanceof GatewayError ? error.code : undefined;
  return { status: code && NEVER_SAVED.has(code) ? "not_sent" : "unknown" };
}
