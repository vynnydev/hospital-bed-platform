import { defineConfig, devices } from "@playwright/test";

const address = "http://127.0.0.1:4173";

export default defineConfig({
  testDir: "e2e",
  // Vitest takes *.test.ts, so each tool only sees its own files.
  testMatch: "**/*.e2e.ts",
  // One test at a time: small machines, and a failure that is easy to read.
  workers: 1,
  // A test that only passes the second time is a problem to fix, not to hide.
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: { baseURL: address, locale: "pt-BR" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 860 } } },
  ],
  // The final build of the shell and of each app, as they will be published.
  webServer: {
    command: "npm --prefix ../.. run build && npm run preview",
    url: address,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
