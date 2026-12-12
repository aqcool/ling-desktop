export const protocolModule = {
  id: "protocol",
  requires: [],
  provides: ["protocol"],
  publicEntrypoints: ["index.ts", "contract.ts", "wire-binary.ts"],
} as const;
