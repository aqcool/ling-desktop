import type { ModelSelection, LingAutomationScheduleRule } from "@ling/shared";
import type { McpAppsAppToolCallResult, McpAppsAppToolDescriptor } from "@ling/shared/mcp-apps";

export interface LingAgentWorkspaceTarget {
  workspacePath: string;
  workspaceIdentity?: string;
  /** 远程 workspace 的运行时会话身份；只用于隔离/路由，不能替代 workspacePath。 */
  remoteSessionId?: string;
}

export interface LingAgentSkillReferenceCatalogParams extends LingAgentWorkspaceTarget {
  sessionId?: string;
}

/** 插件 UI：UI 发起的 `ui://` 资源读取。 */
export interface LingAgentReadMcpResourceParams extends LingAgentWorkspaceTarget {
  instance: import("@ling/shared/mcp-apps").McpAppInstance;
  sessionId: string;
  pluginId: string;
  serverName: string;
  uri: string;
}

/** 插件 UI 页面发起的 `resources/read`；参数与 readMcpResource 同形，结果受 8 MiB 与 mimeType 白名单约束。 */
export type LingAgentReadMcpResourceForUiParams = LingAgentReadMcpResourceParams;

/** 插件 UI：UI 回调本插件工具；不进审批流，归属由 agent 侧 catalog fail closed。 */
export interface LingAgentCallMcpToolForUiParams extends LingAgentWorkspaceTarget {
  instance: import("@ling/shared/mcp-apps").McpAppInstance;
  sessionId: string;
  pluginId: string;
  serverName: string;
  toolName: string;
  arguments?: Record<string, unknown>;
  /** 宿主生成的调用 id，配合 cancelMcpToolCallForUi。 */
  callId: string;
}
/** 插件 UI 页面发起的 resources/list、resources/templates/list、subscribe、unsubscribe。 */
export interface LingAgentListMcpResourcesForUiParams extends LingAgentWorkspaceTarget {
  instance: import("@ling/shared/mcp-apps").McpAppInstance;
  sessionId: string;
  pluginId: string;
  serverName: string;
  cursor?: string;
}
/** App-Provided Tools：实例身份 = 会话 + 沙箱作用域 + 代际。 */
export interface LingAgentAppToolInstanceForUiParams extends LingAgentWorkspaceTarget {
  instance: import("@ling/shared/mcp-apps").McpAppInstance;
  sessionId: string;
  pluginId: string;
  serverName: string;
  scopeId: string;
  generation: number;
}
export interface LingAgentRegisterAppToolsForUiParams extends LingAgentAppToolInstanceForUiParams {
  tools: McpAppsAppToolDescriptor[];
}
export interface LingAgentAppToolCallForUiParams extends LingAgentAppToolInstanceForUiParams {
  callId: string;
}
export interface LingAgentResolveAppToolCallForUiParams extends LingAgentAppToolCallForUiParams {
  result?: McpAppsAppToolCallResult;
  error?: { message: string };
}
export interface LingAgentMcpResourceSubscriptionForUiParams extends LingAgentWorkspaceTarget {
  instance: import("@ling/shared/mcp-apps").McpAppInstance;
  sessionId: string;
  pluginId: string;
  serverName: string;
  scopeId: string;
  generation: number;
  uri: string;
}
export interface LingAgentCancelMcpToolCallForUiParams extends LingAgentWorkspaceTarget {
  instance: import("@ling/shared/mcp-apps").McpAppInstance;
  sessionId: string;
  pluginId: string;
  serverName: string;
  callId: string;
}
export interface LingAgentCreateAutomationParams extends LingAgentWorkspaceTarget {
  projectId?: string | null;
  title: string;
  cronExpr: string;
  relativeDelayMinutes?: number;
  prompt: string;
  modelSelection?: ModelSelection;
  mode?: string;
  recurring?: boolean;
  maxRuns?: number;
  endAt?: number;
  scheduleRule?: LingAutomationScheduleRule;
}

export interface LingAgentUpdateAutomationParams extends LingAgentWorkspaceTarget {
  automationId: string;
  title?: string;
  cronExpr?: string;
  prompt?: string;
  modelSelection?: ModelSelection | null;
  mode?: string | null;
  recurring?: boolean;
  maxRuns?: number | null;
  endAt?: number | null;
  scheduleRule?: LingAutomationScheduleRule | null;
  scheduleEditedByUser?: boolean;
}

export interface LingAgentAutomationIdParams extends LingAgentWorkspaceTarget {
  automationId: string;
}

export interface LingAgentSetAutomationEnabledParams extends LingAgentWorkspaceTarget {
  automationId: string;
  enabled: boolean;
}

export interface LingAgentDeleteAutomationRunParams extends LingAgentWorkspaceTarget {
  runId: string;
}
