export const activeTranscriptModule = {
  id: "cli-active-transcript",
  requires: ["shared", "workspace-runtime"],
  provides: ["cli-active-transcript"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
