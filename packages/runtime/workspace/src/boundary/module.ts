export const runtimeModule = {
  id: "runtime-workspace-views",
  requires: [
    "mcp-apps-protocol",
    "workspace-runtime",
    "shared",
    "workspace-plugin-trust",
    "plugin-host-queries",
    "context-composition",
    "remote-input-prediction",
    "mcp-ui",
    "cli-session-data",
    "cli-subagent-config",
  ],
  provides: ["runtime-workspace-views"],
  publicEntrypoints: ["contract.ts"],
} as const;
