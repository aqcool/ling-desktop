export const mcpRuntimeModule = {
  id: "mcp-runtime",
  requires: [
    "mcp-apps-protocol",
    "workspace-runtime",
    "shared",
    "plugin-discovery",
    "live-config-watch",
    "plugin-host-queries",
  ],
  provides: ["mcp-runtime"],
  publicEntrypoints: ["contract.ts", "session.ts"],
} as const;
