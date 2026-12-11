export const pluginDiscoveryModule = {
  id: "plugin-discovery",
  requires: ["workspace-runtime", "shared"],
  provides: ["plugin-discovery"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
