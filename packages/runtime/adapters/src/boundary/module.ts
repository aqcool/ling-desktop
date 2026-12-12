export const runtimeModule = {
  id: "runtime-node-adapters",
  requires: ["workspace-runtime", "shared", "sqlite-migrations"],
  provides: ["runtime-node-adapters"],
  publicEntrypoints: ["contract.ts"],
} as const;
