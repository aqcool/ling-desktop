/** 用户消息正文组合的展示层归属；不拥有消息或队列状态。 */
export const conversationUserInputPresentationModule = {
  id: "conversation-user-input-presentation",
  requires: ["ui", "shared", "image-preview-editor", "kokonut-ui"],
  provides: ["conversation-user-input-presentation"],
  publicEntrypoints: [
    "../conversation/BotGroupSourceLabel.tsx",
    "contract.ts",
    "../conversation/ConversationUserInputBubble.tsx",
  ],
} as const;
