import type {
  ModelSelection,
  LingAgentMcpServer,
  LingAutomationScheduleRule,
  LingMcpListMode,
} from "@ling/shared";
import type { McpAppsAppToolCallResult, McpAppsAppToolDescriptor } from "@ling/shared/mcp-apps";

export interface LingAgentWorkspaceTarget {
  workspacePath: string;
  workspaceIdentity?: string;
  /** 远程 workspace 的运行时会话身份；只用于隔离/路由，不能替代 workspacePath。 */
  remoteSessionId?: string;
}

export interface LingAgentPluginMutationTarget extends LingAgentWorkspaceTarget {
  /** 仅 Host 观测使用；不会传给 CLI。 */
  telemetry?: {
    entry?:
      | "store_list"
      | "store_detail"
      | "side_pane_market"
      | "recommended_prompt"
      | "recommended_ui"
      | "component_settings";
    client_kind?: "desktop" | "mobile";
    trigger?: "user" | "automatic" | "dependency" | "restore" | "sync";
  };
}

export interface LingAgentPluginViewParams extends LingAgentWorkspaceTarget {
  configScope?: "user" | "workspace";
}

export interface LingAgentListMcpServerStatusesParams extends LingAgentWorkspaceTarget {
  mcpServers?: LingAgentMcpServer[];
  mode?: LingMcpListMode;
}

export interface LingAgentAddPluginMarketplaceParams extends LingAgentPluginMutationTarget {
  dryRun?: boolean;
  operationId?: string;
  source: string;
}

export interface LingAgentRemovePluginMarketplaceParams extends LingAgentPluginMutationTarget {
  marketplace: string;
}

export interface LingAgentUpdatePluginMarketplaceParams extends LingAgentPluginMutationTarget {
  marketplace?: string;
  operationId?: string;
}

export interface LingAgentInstallPluginParams extends LingAgentPluginMutationTarget {
  dryRun?: boolean;
  marketplace: string;
  operationId?: string;
  pluginName: string;
  scope?: "user" | "workspace";
}

export interface LingAgentCancelPluginOperationParams {
  operationId: string;
}

export interface LingAgentUninstallPluginParams extends LingAgentPluginMutationTarget {
  marketplace?: string;
  pluginId?: string;
  pluginName?: string;
  removeCache?: boolean;
}

export interface LingAgentUpdatePluginParams extends LingAgentPluginMutationTarget {
  pluginId?: string;
  marketplace?: string;
}

export interface LingAgentRestoreBuiltinPluginParams extends LingAgentPluginMutationTarget {
  pluginId: string;
}

export interface LingAgentConfigurePluginParams extends LingAgentPluginMutationTarget {
  clearOptionKeys?: string[];
  dryRun?: boolean;
  options: Record<string, unknown>;
  pluginId: string;
  scope?: "user" | "workspace";
}

export interface LingAgentResetPluginConfigParams extends LingAgentPluginMutationTarget {
  pluginId: string;
  scope?: "user" | "workspace";
}

export interface LingAgentValidatePluginParams extends LingAgentWorkspaceTarget {
  marketplace?: string;
  pluginName?: string;
  source?: string;
}

export interface LingAgentDescribePluginParams extends LingAgentWorkspaceTarget {
  marketplace: string;
  pluginName: string;
}

export interface LingAgentSetPluginEnabledParams extends LingAgentPluginMutationTarget {
  enabled: boolean;
  operationId?: string;
  pluginId: string;
  scope?: "user" | "workspace";
}

/** 信任或撤销项目 `plugins.dirs` 声明的目录插件（docs/plugins/workspace-plugin-dir-trust.md）。 */
export interface LingAgentSetWorkspacePluginTrustParams extends LingAgentWorkspaceTarget {
  pluginRoot: string;
  declarationDigest: string;
  trusted: boolean;
}

// Plugin 对话引用 catalog：
// 带 sessionId → session-owned 冻结 catalog（必须路由到持有该 session 的 workspace client）；
// 不带 → workspace 当前 catalog（新建草稿 Picker）。
export interface LingAgentPluginReferenceCatalogParams extends LingAgentWorkspaceTarget {
  sessionId?: string;
}

// Composer Skill catalog：与 Plugin 引用相同，以 sessionId 区分 workspace 当前目录和
// resident Session runtime 快照；不参与 Settings 管理目录。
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
export interface LingAgentResolveSuggestedPluginReferenceParams extends LingAgentWorkspaceTarget {
  stableId: string;
  operationId: string;
  clientMode: "desktop-continuous" | "web-remote-replayable";
  deliveryKind: "desktop-continuous" | "web-remote-replayable";
}

// ---- 定时任务(automation)管理参数 ----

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
