import type { ModuleFederationOptions } from "@module-federation/vite";

/**
 * The shell brings React, and an import map in its page links the apps to it: see ADR 0012.
 * The mode is experimental, so the version of the plugin is exact.
 */
export const federationMode = {
  shared: { react: {}, "react/jsx-runtime": {}, "react-dom": {}, "react-dom/client": {} },
  dts: false,
  experiments: { hostProvidesAllShared: true },
} satisfies Partial<ModuleFederationOptions>;
