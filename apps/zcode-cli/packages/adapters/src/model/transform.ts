import {
  isBlockIndex,
  type ModelInputMessage,
  type ModelMessageContentBlock,
} from "@zcode/contracts";
type ModelInputToolCall = NonNullable<ModelInputMessage["toolCalls"]>[number];

/** 有序条目里的一个块：内容块或工具调用，带它的 blockIndex。 */
export type OrderedAssistantItem =
  | { kind: "content"; block: ModelMessageContentBlock; blockIndex: number }
  | { kind: "tool"; call: ModelInputToolCall; blockIndex: number };

/**
 * 有序条目（docs/design/v2/model/assistant-block-order.md）：内容块与工具调用的 blockIndex 都合法时，
 * 返回按 blockIndex 稳定排序的块，序号相同时内容块在前；否则返回 undefined。
 * 请求排列和 Anthropic 规则（reasoning-history-normalization.ts）都用它，两边的判定和顺序因此一致。
 */
export function orderedAssistantItems(
  content: readonly ModelMessageContentBlock[],
  toolCalls: ModelInputMessage["toolCalls"],
): OrderedAssistantItem[] | undefined {
  const items: OrderedAssistantItem[] = [];
  for (const block of content) {
    const blockIndex = "blockIndex" in block ? block.blockIndex : undefined;
    if (!isBlockIndex(blockIndex)) return undefined;
    items.push({ kind: "content", block, blockIndex });
  }
  for (const call of toolCalls ?? []) {
    if (!isBlockIndex(call.blockIndex)) return undefined;
    items.push({ kind: "tool", call, blockIndex: call.blockIndex });
  }
  return items.sort((left, right) => left.blockIndex - right.blockIndex);
}

export function hasOpenAiEncryptedReasoning(block: { providerOptions?: unknown }): boolean {
  const encrypted = objectRecord(
    objectRecord(block.providerOptions).openai,
  ).reasoningEncryptedContent;
  return typeof encrypted === "string" && encrypted.length > 0;
}

function objectRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
