import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["microfrontends/{shell,beds,shared}/src/**/*.test.{ts,tsx}"],
    environment: "jsdom",
    setupFiles: "./vitest.setup.ts",
  },
});
