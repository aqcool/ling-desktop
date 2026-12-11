export const conversationMaterializationModule = {
  id: "cli-conversation-materialization",
  requires: ["shared", "workspace-runtime"],
  provides: ["cli-conversation-materialization"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
