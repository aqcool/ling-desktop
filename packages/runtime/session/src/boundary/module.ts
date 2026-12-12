export const runtimeModule = {
  id: "session-input",
  requires: ["workspace-runtime", "conversation-quote-context"],
  provides: ["session-input"],
  publicEntrypoints: ["contract.ts"],
} as const;
