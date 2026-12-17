// ============================================================
// Agent exports
// ============================================================

import type { ModelToolCall, ModelCallWrapper } from "@ling/contracts";

// Re-export ToolCall for consumers of this module
export interface ToolCall extends ModelToolCall {
  modelCallWrapper?: ModelCallWrapper;
}

export interface TurnAttachment {
  type: "file" | "image" | "video" | "pdf" | "url";
  path?: string;
  content?: string;
  /** clipboard-text 是 UI 长粘贴落盘生成的临时附件，模型请求中只保留路径引用。 */
  sourceKind?: "clipboard-text" | "topic-history";
  messageCount?: number;
  // 展示元信息（协议边界保真透传，TurnStarted 事件/v4 投影展示用；
  // 缺省时由 basename/扩展名推断兜底）。不参与内容解析。
  filename?: string;
  mimeType?: string;
  sizeBytes?: number;
}
export {
  INTERRUPT_MARKER_SOURCE,
  MessageHistoryImpl,
  createMessageHistory,
} from "./message-history.js";
export {
  activeSessionMessages,
  hydrateMessageHistoryFromSession,
} from "./session-history-hydrator.js";
export type {
  MessageHistory,
  ModelInputMessage,
  ToolCallInput,
  CacheStats,
} from "./message-history.js";
export type { SessionHistoryHydrationResult } from "./session-history-hydrator.js";
