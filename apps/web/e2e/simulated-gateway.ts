import { type Page, test as base } from "@playwright/test";

import { createGateway } from "../../gateway/src/gateway.ts";
import { answerOf } from "./bed-service.ts";

interface SimulatedGateway {
  /** What the browser gets instead of an answer. Null puts the gateway back to work. */
  failWith: (failure: "no connection" | "HTTP 502" | "service down" | null) => void;
}

/**
 * The real gateway code, inside the test, with a simulated bed service behind it.
 * Its schema checks each query of the web app and each simulated answer.
 */
async function simulateGateway(page: Page): Promise<SimulatedGateway> {
  let failure: Parameters<SimulatedGateway["failWith"]>[0] = null;
  const gateway = createGateway({
    isDevelopment: false,
    services: {
      bedService: {
        name: "bed-service",
        isReady: () => Promise.resolve(true),
        get: async (path) => {
          if (failure === "service down") throw new Error("down");
          return answerOf(path);
        },
        post: () => Promise.reject(new Error("The map only reads")),
      },
    },
  });

  // The log of each request would hide the results of the tests.
  gateway.log.setLevel(false);

  await page.route("**/api/graphql", async (route) => {
    if (failure === "no connection") return route.abort();
    if (failure === "HTTP 502") return route.fulfill({ status: 502, body: "Bad gateway" });
    const request = route.request();
    const answer = await gateway.fetch(request.url(), {
      method: request.method(),
      headers: await request.allHeaders(),
      body: request.postData(),
    });
    await route.fulfill({
      status: answer.status,
      headers: Object.fromEntries(answer.headers),
      body: await answer.text(),
    });
  });
  return { failWith: (next) => (failure = next) };
}

export const test = base.extend<{ gateway: SimulatedGateway; problems: string[] }>({
  gateway: [async ({ page }, use) => use(await simulateGateway(page)), { auto: true }],
  /** What the browser complained about. */
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("console", (message) => {
        if (["error", "warning"].includes(message.type())) problems.push(message.text());
      });
      await use(problems);
    },
    { auto: true },
  ],
});
