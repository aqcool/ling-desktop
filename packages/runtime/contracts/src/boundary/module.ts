export const runtimeModule = {
  id: "runtime-records",
  requires: ["workspace-runtime", "shared"],
  provides: ["runtime-records"],
  publicEntrypoints: ["contract.ts"],
} as const;
