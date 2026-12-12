export type { SessionContext } from "./session-coordinator.js";
import type { ToolSearchMcpState } from "@ling/contracts";
import type { McpServerClass } from "../mcp/runtime/session.js";

/**
 * 状态事实：pending / needsAuth / failed 写入公告 metadata；sources 与 deniedTools 只在内存中
 * 用于计算撤销原因，不持久化。
 */
export type McpServerStatusFacts = ToolSearchMcpState & {
  needsAuth: string[];
  sources: Record<string, McpServerClass>;
  deniedTools?: string[];
};
