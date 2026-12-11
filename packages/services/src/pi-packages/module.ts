export const piPackagesModule = {
  id: "pi-packages-service",
  requires: ["shared", "services"],
  provides: ["pi-packages-service"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
