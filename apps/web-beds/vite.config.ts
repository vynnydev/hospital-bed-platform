import { federation } from "@module-federation/vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import { federationMode } from "../../federation.ts";

export default defineConfig({
  base: "/beds/",
  plugins: [
    federation({ ...federationMode, name: "beds", exposes: { "./BedMap": "./src/BedMap.tsx" } }),
    react(),
    tailwindcss(),
  ],
  build: { target: "esnext" },
  server: {
    port: 5174,
    strictPort: true,
    // Same origin in development, so the API does not need CORS.
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
});
