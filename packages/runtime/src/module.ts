export const piRuntimeModule = {
  id: "pi-runtime",
  requires: ["workspace-runtime", "pi-provider-auth"],
  provides: ["pi-runtime"],
  publicEntrypoints: [
    "index.ts",
    "contract.ts",
    "../adapters/src/model/pi-messages.ts",
    "../adapters/src/model/pi-model-runtime.ts",
  ],
} as const;
