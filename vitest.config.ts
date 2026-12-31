import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["{apps/web,apps/web-beds,packages/web-shared}/src/**/*.test.{ts,tsx}"],
    environment: "jsdom",
    setupFiles: "./vitest.setup.ts",
  },
});
