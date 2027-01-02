import { federation } from "@module-federation/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

/** The shell brings React, and an import map in its page links the apps to it: the same list in all of them. */
const shared = { react: {}, "react/jsx-runtime": {}, "react-dom": {}, "react-dom/client": {} };

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, "");
  return {
    plugins: [
      federation({
        name: "shell",
        // The contract with each app: its public address and what it offers. Nothing of it is needed here.
        remotes: { beds: "./beds.manifest.json", housekeeping: "./housekeeping.manifest.json" },
        shared,
        dts: false,
        // Experimental, so the version of the plugin is exact.
        experiments: { hostProvidesAllShared: true },
      }),
      react(),
      tailwindcss(),
    ],
    // One page for each address. Another address is an error, never the first page.
    appType: "mpa",
    build: { target: "esnext", rolldownOptions: { input: ["index.html", "limpeza.html"] } },
    server: {
      port: 5173,
      strictPort: true,
      // One address for everything, as it will be published. "preview" uses the same list.
      proxy: {
        "/api": env.GATEWAY_URL ?? "http://127.0.0.1:8000",
        "/beds/": env.BEDS_URL ?? "http://127.0.0.1:4174",
        "/housekeeping/": env.HOUSEKEEPING_URL ?? "http://127.0.0.1:4175",
      },
    },
    preview: { host: "127.0.0.1", port: 4173, strictPort: true },
  };
});
