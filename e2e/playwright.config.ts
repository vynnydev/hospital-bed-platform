import { defineConfig, devices } from "@playwright/test";

const address = "http://127.0.0.1:4173";
const built = { command: "npm run build && npm run preview", reuseExistingServer: false, timeout: 120_000 };

export default defineConfig({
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
  // The final build of each app and of the shell, one after the other.
  webServer: [
    { ...built, cwd: "../microfrontends/beds", url: "http://127.0.0.1:4174/beds/BedMap.js" },
    {
      ...built,
      cwd: "../microfrontends/housekeeping",
      url: "http://127.0.0.1:4175/housekeeping/CleaningQueue.js",
    },
    { ...built, cwd: "../microfrontends/shell", url: address },
  ],
});
