import { fileURLToPath } from "node:url";

import { federation } from "@module-federation/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import sirv from "sirv";
import { defineConfig, type Plugin } from "vite";

import { federationMode } from "../../federation.ts";

const beds = fileURLToPath(new URL("../web-beds/dist", import.meta.url));

/** Serves the built apps in the address of the shell, as they will be published. */
const builtApps: Plugin = {
  name: "built-apps",
  configureServer: ({ middlewares }) => void middlewares.use("/beds", sirv(beds, { dev: true })),
  configurePreviewServer: ({ middlewares }) => void middlewares.use("/beds", sirv(beds)),
};

export default defineConfig({
  plugins: [
    // The manifest is read when the shell is built or starts, so web-beds is built before.
    federation({ ...federationMode, name: "shell", remotes: { beds: `${beds}/mf-manifest.json` } }),
    react(),
    tailwindcss(),
    builtApps,
  ],
  build: { target: "esnext" },
  server: {
    port: 5173,
    strictPort: true,
    // Same origin in development, so the API does not need CORS.
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
});
