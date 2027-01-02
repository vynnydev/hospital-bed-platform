import { federation } from "@module-federation/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

/** The shell brings React, and an import map in its page links the apps to it: the same list in all of them. */
const shared = { react: {}, "react/jsx-runtime": {}, "react-dom": {}, "react-dom/client": {} };

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, "");
  return {
    // The public address and the name below are the contract with the shell.
    base: "/housekeeping/",
    plugins: [
      federation({
        name: "housekeeping",
        exposes: { "./CleaningQueue": "./src/CleaningQueue.tsx" },
        shared,
        dts: false,
        // Experimental, so the version of the plugin is exact.
        experiments: { hostProvidesAllShared: true },
      }),
      react(),
      tailwindcss(),
    ],
    build: { target: "esnext" },
    server: {
      port: 5175,
      strictPort: true,
      // Same origin in development, so the API does not need CORS.
      proxy: { "/api": env.GATEWAY_URL ?? "http://127.0.0.1:8000" },
    },
    // Where the shell finds the built app on this machine.
    preview: { host: "127.0.0.1", port: 4175, strictPort: true },
  };
});
