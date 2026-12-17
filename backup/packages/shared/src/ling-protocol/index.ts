// 帧传输由统一协议包校验，业务 schema 继续由桌面协议定义。
export { topicWireFrameCandidateSchema } from "@ling/protocol";
import { lingProtocolTraceSchema } from "./trace.js";
import { appControlProtocol, appControlCancelMethod } from "../app-control/contract.js";
import {
  databaseMigrationFactsSchema,
  databaseStartupErrorCodeSchema,
  databaseStartupErrorDetailsSchema,
} from "../database-startup.js";
import {
  MCP_APPS_APP_TOOLS_MAX_PER_INSTANCE,
  MCP_APPS_APP_TOOL_CALL_ID_MAX_CHARS,
  MCP_APPS_APP_TOOL_ERROR_MESSAGE_MAX_CHARS,
  mcpAppsAppToolCallResultSchema,
  mcpAppsAppToolDescriptorSchema,
} from "../mcp-apps/appTools.js";
import { mcpAppsSamplingParamsSchema, mcpAppsSamplingResultSchema } from "../mcp-apps/sampling.js";
import { mcpAppInstanceSchema } from "../mcp-apps/instance.js";
export * from "../app-control/contract.js";
// Bot 反向回复的名字解析/待澄清结果与 App、CLI 使用同一严格 schema。
export { channelReplyRequestSchema, channelReplyResultSchema } from "../channel-mention.js";
export { lingProtocolTraceSchema, type LingProtocolTrace } from "./trace.js";
export { conversationQuoteSchema, conversationQuotesSchema } from "../conversationSelection.js";
/* oxlint-disable eslint(max-lines) -- Ling Protocol schema 需要单文件导出，方便 app 与 agent 共享同一份协议契约。 */
// ── 旧协议删除边界──────────────────────
// 剩余 ~257 个导出：旧 Ling Protocol 方法契约、请求/响应/事件 schema、
// session/workspace state snapshot 投影等（承重类型已迁 ling-protocol-legacy-types.ts）。
// 已连根删除的死词（词表+schema+两侧实现）：session/steer、session/rewind、
// session/rewindCascade、session/previewFileRewind、session/applyFileRewind、
// prompt/enhance 全簇（含 promptEnhanceResult 通知）、plugins/marketplace/list；
// session/fork 客户端链已删（op+schema 留存 = v4 forkSessionAtMessage 钩子消费）。
// 消费者：services 旧栈（lingProtocolClient/lingAgent/lingAgentService/lingSession*）、
// CLI bootstrap 旧协议 server（ling-protocol/server-operations、session-mapper 等）、
// UI 旧投影（lingSessionProjection 等读路径）。
// 上述旧协议 client/server 组删除时，本文件整体删除。
// 注：外部零消费 schema 多为存活 schema 联合的内部依赖，随宿主文件一起处理，勿单删。
import { z } from "zod";
import { bashOutputDisplaySchema } from "../bash-output-display.js";
import { lingAutomationBotDeliveryTargetSchema } from "../bots.js";
import { executionOutputPreviewSchema } from "../execution-output-preview.js";
import { completeModelPropertiesDataSchema } from "../model-config.js";
import { modelExecutionSchema } from "../model-execution.js";
import { modelSelectionSchema } from "../model-selection.js";
import { APP_USAGE_RANGES, appUsageSnapshotSchema } from "../usage-stats.js";

import { errorAttributionSchema } from "../ling-protocol-v4/snapshot.js";
import { PROTOCOL_V4_LIMITS } from "../ling-protocol-v4/core.js";

// 后台详情共享精简的只读响应 schema，不携带命令或计时元数据。
export * from "../background-bash-output.js";
export * from "../process-diagnostic.js";
export { attachmentSourceKindSchema, type AttachmentSourceKind } from "../attachment-source.js";

export const lingTopicResourceReadParamsSchema = z
  .object({
    requestId: z.string().min(1).max(256),
    taskId: z.string().min(1).max(256),
    inputId: z.string().min(1).max(256),
    authorizationId: z.string().min(1).max(256),
    messageId: z.string().min(1).max(256),
    resourceIndex: z.number().int().nonnegative(),
  })
  .strict();
export const lingTopicResourceReadResultSchema = z
  .object({
    ref: z.string().min(1),
    fileName: z.string().min(1).max(1024),
    mime: z.string().min(1).max(256),
    bytes: z.number().int().min(0).max(PROTOCOL_V4_LIMITS.attachmentMaxBytes),
  })
  .strict();
export const lingTopicResourceCancelParamsSchema = z
  .object({ requestId: z.string().min(1).max(256), taskId: z.string().min(1).max(256) })
  .strict();
export const lingTopicResourceCancelResultSchema = z.object({ cancelled: z.boolean() }).strict();
export type LingTopicResourceReadParams = z.infer<typeof lingTopicResourceReadParamsSchema>;
export type LingTopicResourceReadResult = z.infer<typeof lingTopicResourceReadResultSchema>;
export { planInputSourceSchema } from "../ling-protocol-v4/input-intent.js";
export { activeWorkSummarySchema, type ActiveWorkSummary } from "../ling-protocol-v4/snapshot.js";
// browser-use 命令/结果契约单一来源：agent 构造、协议校验和 main executor 共用同一 schema。
import {
  browserBackendListResultSchema,
  browserSessionContextKindSchema,
} from "../browser-use/backend.js";
import { browserClientModeSchema, browserCommandSchema } from "../browser-use/commands.js";
import { browserCommandResultSchema } from "../browser-use/result.js";
import { appToolSearchModeSchema, piWebSearchConfigSchema } from "../app-runtime-preferences.js";
import {
  integratedTerminalShellSelectionSchema,
  replyLanguageSchema,
} from "../validationAppSettings.js";
import { lingTaskModeSchema } from "../ling-task-mode-schema.js";
import {
  lingSyntheticUserMessageSourceSchema as legacyLingSyntheticUserMessageSourceSchema,
  lingDeliveryKindSchema,
  lingInteractionRequestOriginSchema,
  lingMessagePartSchema,
  lingMessageVisibilitySchema,
  lingMessageWithPartsSchema,
  lingPermissionDecisionSchema,
  lingPermissionResponseSchema,
  lingPermissionUpdateSchema,
  lingSessionApiRetryStatusSchema,
  lingSessionContextUsageSchema,
  lingSessionGoalSchema,
  lingSessionGoalVerificationSchema,
  lingSessionGoalVerificationTimelineSchema,
  lingSessionInfoSchema,
  lingSessionKindSchema,
  lingSessionModeSchema,
  lingSessionRuntimeStateSchema,
  lingSessionStatusSchema,
  lingToolStateSchema,
  lingWorkspaceRefSchema,
} from "../ling-protocol-legacy-types.js";

export {
  sessionsIndexReconcileParamsSchema,
  sessionsIndexReconcileResultSchema,
  type SessionsIndexReconcileParams,
  type SessionsIndexReconcileResult,
} from "../ling-protocol-v4/sessions-index.js";

export const LING_PROTOCOL_NAME = "Ling Protocol" as const;
export const LING_PROTOCOL_VERSION = 1 as const;
// V4 wire 与 legacy 主协议并存；禁止为了 V4 physical framing 改写 legacy 版本。
export const LING_PROTOCOL_V4_WIRE_VERSION = 3 as const;
export const lingRuntimeCapabilitiesSchema = z.object({
  sessionLifecycleWorkspace: z.boolean().optional(),
  sessionDirectorySource: z.boolean().optional(),
  sessionWorkspaceRouting: z.boolean().optional(),
  genUiContext: z.boolean().optional(),
  historyFirst: z.boolean().optional(),
  independentPlanState: z.boolean().optional(),
  /** CLI 认识 rowsRange 的 residency 参数；旧 CLI 会剥掉它并冷恢复，Host 据此拒绝转发。 */
  residentRowsRange: z.boolean().optional(),
  /**
   * CLI 支持"会话 cwd 与 workspace 不同"：createSession.cwd / worktreeCreation、
   * forkAssistant.targetCwd、按 Host 请求的 workspace key 冷恢复（docs/git/worktree.md §9.3）。
   * 旧 CLI 会静默丢弃这些字段，Host 据此决定是否开放 worktree 入口。
   */
  worktreeCwd: z.boolean().optional(),
  /**
   * CLI 认识 `{kind:"extension"}` 输入来源（sendText.source、createSession.firstInput.source）。
   * 旧 CLI 对 sendText 整条拒绝、对 firstInput 静默剥掉来源，Host 据此决定能否代扩展发消息
   */
  extensionInputSource: z.boolean().optional(),
  /**
   * CLI 认识对话引用上的 comment / agent 字段（选区批注）。旧 CLI 的 quote schema 非 strict，
   * 会静默剥掉这两个字段：用户看到批注而模型收不到，所以 App 据此决定是否提供“批注”入口。
   */
  conversationQuoteComment: z.boolean().optional(),
});
export const lingRuntimeCapabilitiesParamsSchema = z
  .object({
    hostCapabilities: z
      .object({
        sessionDirectorySource: z.boolean().optional(),
        sessionWorkspaceRouting: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export const lingProtocolErrorCodes = {
  sessionUnavailable: -32004,
} as const;

const nonEmptyString = z.string().trim().min(1);
const jsonObjectSchema = z.record(z.string(), z.unknown());
const timestampMsSchema = z.number().int().nonnegative();
const protocolInstantSchema = z.union([timestampMsSchema, nonEmptyString, z.date()]);

// Tool result display 不受模型文本 budget 约束；Node REPL 图片必须在 Agent/App 协议边界
// 做严格限长，避免截图把 continuous 或 replayable 消息扩成无界载荷。
export const lingNodeReplImageToolResultDisplaySchema = z
  .object({
    kind: z.literal("node_repl_images"),
    images: z
      .array(
        z
          .object({
            base64: z
              .string()
              .min(1)
              .max(200 * 1024),
            mimeType: z.string().regex(/^image\/[a-z0-9.+-]+$/iu),
          })
          .strict(),
      )
      .min(1)
      .max(2),
    truncated: z.boolean().optional(),
    source: z.literal("browser_turn_end").optional(),
  })
  .strict();

// 一条边 = runs after；step 边与阶段边同形，`back` 只标循环回边。

const lingToolResultObjectSchema = jsonObjectSchema.superRefine((result, context) => {
  const display = result.display;
  if (typeof display !== "object" || display === null || Array.isArray(display)) {
    return;
  }
  const kind = (display as Record<string, unknown>).kind;
  const schemaByKind: Record<string, z.ZodTypeAny> = {
    node_repl_images: lingNodeReplImageToolResultDisplaySchema,

    bash_output: bashOutputDisplaySchema,
  };
  const schema = typeof kind === "string" ? schemaByKind[kind] : undefined;
  if (!schema) return;
  const parsed = schema.safeParse(display);
  if (parsed.success) return;
  for (const issue of parsed.error.issues) {
    context.addIssue({ ...issue, path: ["display", ...issue.path] });
  }
});

export const lingProtocolRequestIdSchema = z.union([z.string(), z.number().int()]);
export type LingProtocolRequestId = z.infer<typeof lingProtocolRequestIdSchema>;

// 远程历史附件仅通过现有连接的私有反向频道传输，单块保持在 RPC 帧预算内。
export const TOPIC_RESOURCE_RELAY_CHUNK_BYTES = 384 * 1024;
export const TOPIC_RESOURCE_RELAY_CHANNEL = "host-topic-resource";
export const lingTopicResourceRelayRequestSchema = lingTopicResourceReadParamsSchema
  .extend({
    workspacePath: z.string().min(1).max(4096),
    workspaceIdentity: z.string().min(1).max(4096),
    remoteSessionId: z.string().min(1).max(256),
    trace: lingProtocolTraceSchema.optional(),
  })
  .strict();
export type LingTopicResourceRelayRequest = z.infer<typeof lingTopicResourceRelayRequestSchema>;
export const lingTopicResourceRelayKeySchema = lingTopicResourceCancelParamsSchema;
export const lingTopicResourceRelayChunkRequestSchema = lingTopicResourceRelayKeySchema
  .extend({
    index: z.number().int().nonnegative(),
  })
  .strict();
export const lingTopicResourceRelayMetadataSchema = z
  .object({
    fileName: z.string().min(1).max(1024),
    mime: z.string().min(1).max(256),
    bytes: z.number().int().min(0).max(PROTOCOL_V4_LIMITS.attachmentMaxBytes),
    totalChunks: z
      .number()
      .int()
      .min(0)
      .max(Math.ceil(PROTOCOL_V4_LIMITS.attachmentMaxBytes / TOPIC_RESOURCE_RELAY_CHUNK_BYTES)),
    checksum: z.string().regex(/^sha256:[a-f0-9]{64}$/),
  })
  .strict();
export const lingTopicResourceRelayChunkSchema = z
  .object({
    dataBase64: z.string().max((TOPIC_RESOURCE_RELAY_CHUNK_BYTES / 3) * 4),
  })
  .strict();

export const lingProtocolRequestSchema = z
  .object({
    id: lingProtocolRequestIdSchema,
    method: nonEmptyString,
    params: z.unknown().optional(),
    trace: lingProtocolTraceSchema.optional(),
  })
  .strict();
export type LingProtocolRequest = z.infer<typeof lingProtocolRequestSchema>;

export const lingProtocolNotificationSchema = z
  .object({
    method: nonEmptyString,
    params: z.unknown().optional(),
    trace: lingProtocolTraceSchema.optional(),
  })
  .strict();
export type LingProtocolNotification = z.infer<typeof lingProtocolNotificationSchema>;

export const lingProtocolResponseSchema = z
  .object({
    id: lingProtocolRequestIdSchema,
    result: z.unknown(),
  })
  .strict();
export type LingProtocolResponse = z.infer<typeof lingProtocolResponseSchema>;

export const lingProtocolErrorSchema = z
  .object({
    id: lingProtocolRequestIdSchema,
    error: z
      .object({
        code: z.number().int(),
        message: nonEmptyString,
        data: z.unknown().optional(),
      })
      .strict(),
  })
  .strict();
export type LingProtocolError = z.infer<typeof lingProtocolErrorSchema>;

export const lingProtocolMessageSchema = z.union([
  lingProtocolRequestSchema,
  lingProtocolNotificationSchema,
  lingProtocolResponseSchema,
  lingProtocolErrorSchema,
]);
export type LingProtocolMessage = z.infer<typeof lingProtocolMessageSchema>;

export const lingProtocolNotifications = {
  storageStartup: "startup/storageState",
  providerRuntimeHeadersCancelled: "interaction/providerRuntimeHeadersCancelled",
  processNetworkRequests: "process/networkRequests",
  modelStreamEvent: "interaction/modelStreamEvent",
  modelStreamAbort: "interaction/modelStreamAbort",
} as const;

/** 启动控制面独立于 task stream；数据库身份不可携带路径/凭据。 */
export const lingStorageStartupStateSchema = z
  .object({
    schemaVersion: z.literal(1),
    attemptId: z.string().min(1).max(128),
    sequence: z.number().int().positive(),
    databaseId: z.string().min(1).max(128),
    databaseKind: z.enum(["session", "tasks-index"]),
    phase: z.enum(["checking", "waiting_for_lock", "migrating", "committing", "ready", "failed"]),
    // 包含锁内、版本 SQL 之前的可选 lastAppliedMigrationId；旧通知仍可解析。
    migration: databaseMigrationFactsSchema.optional(),
    elapsedMs: z.number().nonnegative().finite(),
    completed: z.number().int().nonnegative().optional(),
    total: z.number().int().nonnegative().optional(),
    errorCode: databaseStartupErrorCodeSchema.optional(),
    ...databaseStartupErrorDetailsSchema.shape,
  })
  .strict()
  .superRefine((state, context) => {
    if (state.phase === "failed" && !state.errorCode)
      context.addIssue({ code: "custom", message: "failed requires errorCode" });
  });
export type LingStorageStartupState = z.infer<typeof lingStorageStartupStateSchema>;

export type LingDeliveryKind = z.infer<typeof lingDeliveryKindSchema>;
// TurnStarted 与持久 message 必须共用同一来源词表；否则 live event 能通过而 cold
// message 在 app/agent 边界被拒绝，造成 continuous/replayable 语义分叉。
// 持久消息与输入沿用同一 source schema；agent_listing_delta 只作 provider context，不触发新 turn。
const lingTurnInputSourceSchema = legacyLingSyntheticUserMessageSourceSchema;
export const lingSessionPersistenceSchema = z.enum(["immediate", "deferred"]);
export type LingSessionPersistence = z.infer<typeof lingSessionPersistenceSchema>;
export type LingWorkspaceRef = z.infer<typeof lingWorkspaceRefSchema>;
export const lingPermissionOptionSchema = z
  .object({
    optionId: nonEmptyString,
    kind: nonEmptyString,
    name: nonEmptyString,
    description: z.string().optional(),
    response: lingPermissionResponseSchema,
  })
  .strict();

// 插件 UI：UI 发起的 MCP 资源读取与工具调用，
// 按 pluginId 限定 server 归属，agent 侧 fail closed。
export const lingMcpUiOpenInstanceParamsSchema = z
  .object({
    accountContext: z.string().max(256).optional(),
    workspace: lingWorkspaceRefSchema,
    sessionId: nonEmptyString,
    pluginId: nonEmptyString,
    serverName: nonEmptyString,
    scopeId: nonEmptyString.max(4096),
    resourceUri: nonEmptyString.max(2048),
    ownerWebContentsId: z.number().int().positive(),
  })
  .strict();
export const lingMcpUiOpenInstanceResultSchema = mcpAppInstanceSchema;
export type LingMcpUiOpenInstanceParams = z.infer<typeof lingMcpUiOpenInstanceParamsSchema>;
const lingMcpUiPluginScopeShape = {
  instance: mcpAppInstanceSchema,

  workspace: lingWorkspaceRefSchema,
  sessionId: nonEmptyString,
  pluginId: nonEmptyString,
  serverName: nonEmptyString,
};
export const lingMcpUiCloseInstanceParamsSchema = z
  .object({ ...lingMcpUiPluginScopeShape, onlyIfIdle: z.boolean().optional() })
  .strict();
export const lingMcpUiCloseInstanceResultSchema = z.object({ closed: z.boolean() }).strict();
export const lingMcpReadResourceParamsSchema = z
  .object({ ...lingMcpUiPluginScopeShape, uri: nonEmptyString.max(2048) })
  .strict();
export type LingMcpReadResourceParams = z.infer<typeof lingMcpReadResourceParamsSchema>;
export const lingMcpResourceContentSchema = z
  .object({
    uri: z.string(),
    mimeType: z.string().optional(),
    text: z.string().optional(),
    blob: z.string().optional(),
    _meta: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export const lingMcpReadResourceResultSchema = z
  .object({ contents: z.array(lingMcpResourceContentSchema) })
  .strict();
export type LingMcpReadResourceResult = z.infer<typeof lingMcpReadResourceResultSchema>;

/**
 * 插件页面发起的 `resources/read` 代理。
 * 与 `mcp/readResource`（宿主取 ui:// HTML）参数同形，但结果去掉 `_meta`、受 8 MiB 与 mimeType 白名单约束。
 */
export const lingMcpUiReadResourceParamsSchema = lingMcpReadResourceParamsSchema;
export type LingMcpUiReadResourceParams = z.infer<typeof lingMcpUiReadResourceParamsSchema>;
export const lingMcpUiResourceContentSchema = z
  .object({
    uri: z.string(),
    mimeType: z.string().optional(),
    text: z.string().optional(),
    blob: z.string().optional(),
  })
  .strict();
export const lingMcpUiReadResourceResultSchema = z
  .object({ contents: z.array(lingMcpUiResourceContentSchema) })
  .strict();
export type LingMcpUiReadResourceResult = z.infer<typeof lingMcpUiReadResourceResultSchema>;

export const lingMcpUiSamplingParamsSchema = z
  .object({
    ...lingMcpUiPluginScopeShape,
    operationId: nonEmptyString.max(128),
    request: mcpAppsSamplingParamsSchema,
  })
  .strict();
export const lingMcpUiCancelSamplingParamsSchema = z
  .object({ ...lingMcpUiPluginScopeShape, operationId: nonEmptyString.max(128) })
  .strict();
export const lingMcpUiSamplingResultSchema = mcpAppsSamplingResultSchema;
export type LingMcpUiSamplingParams = z.infer<typeof lingMcpUiSamplingParamsSchema>;
export type LingMcpUiCancelSamplingParams = z.infer<typeof lingMcpUiCancelSamplingParamsSchema>;

export const lingMcpUiCallToolParamsSchema = z
  .object({
    ...lingMcpUiPluginScopeShape,
    toolName: nonEmptyString,
    arguments: z.record(z.string(), z.unknown()).optional(),
    /** 宿主生成的调用 id，配合 `mcp/uiCancelCall` 取消进行中的调用。 */
    callId: nonEmptyString.max(128),
  })
  .strict();
export type LingMcpUiCallToolParams = z.infer<typeof lingMcpUiCallToolParamsSchema>;
/** 取消页面发起的工具调用（卡片卸载、会话切换）；agent 侧 abort 到 MCP client。 */
export const lingMcpUiCancelCallParamsSchema = z
  .object({ ...lingMcpUiPluginScopeShape, callId: nonEmptyString.max(128) })
  .strict();
export type LingMcpUiCancelCallParams = z.infer<typeof lingMcpUiCancelCallParamsSchema>;
export const lingMcpUiCancelCallResultSchema = z.object({ cancelled: z.boolean() }).strict();
export type LingMcpUiCancelCallResult = z.infer<typeof lingMcpUiCancelCallResultSchema>;
/** 页面发起的 resources/list、resources/templates/list、subscribe、unsubscribe 代理。 */
export const lingMcpUiListResourcesParamsSchema = z
  .object({ ...lingMcpUiPluginScopeShape, cursor: nonEmptyString.max(2048).optional() })
  .strict();
export type LingMcpUiListResourcesParams = z.infer<typeof lingMcpUiListResourcesParamsSchema>;
const lingMcpUiResourceDescriptorSchema = z
  .object({
    uri: z.string(),
    name: z.string().optional(),
    title: z.string().optional(),
    description: z.string().optional(),
    mimeType: z.string().optional(),
    // MCP Resource 的标准字段；规范把资源级 csp / prefersBorder 放在这里，宿主读 HTML 项缺 _meta 时回退用。
    _meta: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export const lingMcpUiListResourcesResultSchema = z
  .object({
    resources: z.array(lingMcpUiResourceDescriptorSchema),
    nextCursor: z.string().optional(),
  })
  .strict();
export type LingMcpUiListResourcesResult = z.infer<typeof lingMcpUiListResourcesResultSchema>;
export const lingMcpUiListResourceTemplatesResultSchema = z
  .object({
    resourceTemplates: z.array(
      z
        .object({
          uriTemplate: z.string(),
          name: z.string().optional(),
          title: z.string().optional(),
          description: z.string().optional(),
          mimeType: z.string().optional(),
        })
        .strict(),
    ),
    nextCursor: z.string().optional(),
  })
  .strict();
export type LingMcpUiListResourceTemplatesResult = z.infer<
  typeof lingMcpUiListResourceTemplatesResultSchema
>;
/** 订阅者身份 = 会话 + 沙箱作用域 + 实例代际（initId）；dispose 只退订本代际，新实例不受影响。 */
export const lingMcpUiResourceSubscriptionParamsSchema = z
  .object({
    ...lingMcpUiPluginScopeShape,
    scopeId: nonEmptyString.max(256),
    generation: z.number().int().nonnegative(),
    uri: nonEmptyString.max(2048),
  })
  .strict();
export type LingMcpUiResourceSubscriptionParams = z.infer<
  typeof lingMcpUiResourceSubscriptionParamsSchema
>;
export const lingMcpUiResourceSubscriptionResultSchema = z.object({}).strict();
/**
 * App-Provided Tools：实例身份 = 会话 + 沙箱作用域 + 代际（与资源订阅同一三元组）。
 * 登记按实例整体替换；调用认领 / 回传按 callId 幂等。
 */
const lingMcpUiAppToolInstanceShape = {
  ...lingMcpUiPluginScopeShape,
  scopeId: nonEmptyString.max(256),
  generation: z.number().int().nonnegative(),
};
export const lingMcpUiRegisterAppToolsParamsSchema = z
  .object({
    ...lingMcpUiAppToolInstanceShape,
    tools: z.array(mcpAppsAppToolDescriptorSchema).max(MCP_APPS_APP_TOOLS_MAX_PER_INSTANCE),
  })
  .strict();
export type LingMcpUiRegisterAppToolsParams = z.infer<typeof lingMcpUiRegisterAppToolsParamsSchema>;
export const lingMcpUiRegisterAppToolsResultSchema = z
  .object({ tools: z.array(z.object({ name: z.string(), modelName: z.string() }).strict()) })
  .strict();
export type LingMcpUiRegisterAppToolsResult = z.infer<typeof lingMcpUiRegisterAppToolsResultSchema>;
export const lingMcpUiUnregisterAppToolsParamsSchema = z
  .object(lingMcpUiAppToolInstanceShape)
  .strict();
export type LingMcpUiUnregisterAppToolsParams = z.infer<
  typeof lingMcpUiUnregisterAppToolsParamsSchema
>;
export const lingMcpUiUnregisterAppToolsResultSchema = z
  .object({ removed: z.number().int().nonnegative() })
  .strict();
export type LingMcpUiUnregisterAppToolsResult = z.infer<
  typeof lingMcpUiUnregisterAppToolsResultSchema
>;
export const lingMcpUiClaimAppToolCallParamsSchema = z
  .object({
    ...lingMcpUiAppToolInstanceShape,
    callId: nonEmptyString.max(MCP_APPS_APP_TOOL_CALL_ID_MAX_CHARS),
  })
  .strict();
export type LingMcpUiClaimAppToolCallParams = z.infer<typeof lingMcpUiClaimAppToolCallParamsSchema>;
export const lingMcpUiAppToolAcceptedResultSchema = z.object({ accepted: z.boolean() }).strict();
export type LingMcpUiAppToolAcceptedResult = z.infer<typeof lingMcpUiAppToolAcceptedResultSchema>;
export const lingMcpUiResolveAppToolCallParamsSchema = z
  .object({
    ...lingMcpUiAppToolInstanceShape,
    callId: nonEmptyString.max(MCP_APPS_APP_TOOL_CALL_ID_MAX_CHARS),
    result: mcpAppsAppToolCallResultSchema.optional(),
    error: z
      .object({ message: z.string().max(MCP_APPS_APP_TOOL_ERROR_MESSAGE_MAX_CHARS) })
      .strict()
      .optional(),
  })
  .strict()
  .refine((value) => (value.result === undefined) !== (value.error === undefined), {
    message: "exactly one of result or error is required",
  });
export type LingMcpUiResolveAppToolCallParams = z.infer<
  typeof lingMcpUiResolveAppToolCallParamsSchema
>;
export const lingMcpUiCallToolResultSchema = z
  .object({
    content: z.array(z.record(z.string(), z.unknown())),
    structuredContent: z.unknown().optional(),
    isError: z.boolean().optional(),
    _meta: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export type LingMcpUiCallToolResult = z.infer<typeof lingMcpUiCallToolResultSchema>;

export const lingSessionImportMessageSchema = z
  .object({
    role: z.enum(["user", "assistant"]),
    content: z.string(),
    timestamp: timestampMsSchema.optional(),
  })
  .strict();
export type LingSessionImportMessage = z.infer<typeof lingSessionImportMessageSchema>;

export const lingSessionImportHistorySchema = z.discriminatedUnion("source", [
  z
    .object({
      source: z.literal("claudeCode"),
      title: z.string().optional(),
      createdAt: timestampMsSchema.optional(),
      updatedAt: timestampMsSchema.optional(),
      messages: z.array(lingSessionImportMessageSchema).min(1),
    })
    .strict(),
  z
    .object({
      source: z.literal("sharedContext"),
      title: z.string().trim().min(1),
      createdAt: timestampMsSchema.optional(),
      markdown: z.string().min(1),
      provenance: z
        .object({
          shareId: z.string().trim().min(1),
          contextId: z.string().trim().min(1).optional(),
          shareUrl: z.string().url().optional(),
          status: z.enum(["pending", "reserved", "attached", "discarded"]).optional(),
          projectionSha256: z.string().regex(/^[0-9a-f]{64}$/u),
          artifactSetSha256: z.string().regex(/^[0-9a-f]{64}$/u),
          formatterVersion: z.literal(1),
          markdownSha256: z.string().regex(/^[0-9a-f]{64}$/u),
          installedArtifacts: z.array(
            z
              .object({
                artifactId: z.string().trim().min(1),
                workspaceRelativePath: z.string().trim().min(1),
              })
              .strict(),
          ),
        })
        .strict(),
    })
    .strict(),
]);
export type LingSessionImportHistory = z.infer<typeof lingSessionImportHistorySchema>;

export const lingThoughtLevelOptionSchema = z
  .object({
    value: nonEmptyString,
    label: nonEmptyString,
    description: z.string().optional(),
  })
  .strict();
export const lingModelReasoningOptionsSchema = z
  .object({
    levels: z.array(lingThoughtLevelOptionSchema),
    defaultLevel: nonEmptyString.optional(),
  })
  .strict();
export type LingModelReasoningOptions = z.infer<typeof lingModelReasoningOptionsSchema>;

export const lingModelFormatPropertiesSchema = completeModelPropertiesDataSchema.pick({
  inputFormat: true,
  outputFormat: true,
});
export type LingModelFormatProperties = z.infer<typeof lingModelFormatPropertiesSchema>;

export const lingModelOptionSchema = z
  .object({
    ref: modelSelectionSchema,
    label: nonEmptyString,
    providerLabel: nonEmptyString.optional(),
    description: z.string().optional(),
    contextWindow: z.number().int().positive().optional(),
    maxOutputTokens: z.number().int().positive().optional(),
    reasoning: lingModelReasoningOptionsSchema.optional(),
    properties: lingModelFormatPropertiesSchema,
    disabledReason: z.string().optional(),
  })
  .strict();
export type LingModelOption = z.infer<typeof lingModelOptionSchema>;

export type LingSessionMode = z.infer<typeof lingSessionModeSchema>;
export type LingSessionKind = z.infer<typeof lingSessionKindSchema>;
export type LingSessionGoal = z.infer<typeof lingSessionGoalSchema>;

export const lingSessionTodoItemSchema = z
  .object({
    content: nonEmptyString,
    status: z.enum(["pending", "in_progress", "completed"]),
    priority: z.enum(["high", "medium", "low"]),
  })
  .strict();
export const lingSessionGoalStatsSchema = z
  .object({
    timeUsedSeconds: z.number().int().nonnegative(),
    tokensUsed: z.number().int().nonnegative(),
    tokenBudget: z.number().int().positive().nullable(),
    contextUsed: z.number().int().nonnegative(),
    contextWindow: z.number().int().nonnegative(),
    toolCallCount: z.number().int().nonnegative(),
    iterationCount: z.number().int().nonnegative(),
  })
  .strict();
export type LingSessionGoalStats = z.infer<typeof lingSessionGoalStatsSchema>;
export type LingSessionGoalVerification = z.infer<typeof lingSessionGoalVerificationSchema>;
export type LingSessionGoalVerificationTimeline = z.infer<
  typeof lingSessionGoalVerificationTimelineSchema
>;

export const lingSessionTodoGroupSchema = z
  .object({
    id: nonEmptyString,
    source: z.enum(["goal_iteration", "session"]),
    goalIteration: z.number().int().positive().optional(),
    targetId: nonEmptyString.optional(),
    startedAt: timestampMsSchema.optional(),
    updatedAt: timestampMsSchema.optional(),
    todos: z.array(lingSessionTodoItemSchema),
  })
  .strict();
export type LingSessionTodoGroup = z.infer<typeof lingSessionTodoGroupSchema>;

export const lingSessionSettingsStateSchema = z
  .object({
    model: z
      .object({
        // 未绑定是合法恢复状态；不能为满足协议而伪造模型或阻断历史读取。
        current: modelSelectionSchema.optional(),
        available: z.array(lingModelOptionSchema),
        lastUsed: modelSelectionSchema.optional(),
      })
      .strict(),
    thoughtLevel: z
      .object({
        enabled: z.boolean(),
        current: nonEmptyString.optional(),
        defaultLevel: nonEmptyString.optional(),
        available: z.array(lingThoughtLevelOptionSchema),
      })
      .strict(),
    mode: z
      .object({
        current: lingSessionModeSchema,
      })
      .strict(),
    permission: z
      .object({
        mode: lingSessionModeSchema.optional(),
        rulesRevision: z.number().int().nonnegative().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type LingSessionSettingsState = z.infer<typeof lingSessionSettingsStateSchema>;
export const lingPendingPermissionSchema = z
  .object({
    requestId: nonEmptyString,
    toolCallId: nonEmptyString,
    toolName: nonEmptyString,
    reason: z.string(),
    riskLevel: z.enum(["low", "medium", "high", "critical"]),
    input: z.unknown().optional(),
    origin: lingInteractionRequestOriginSchema.optional(),
    options: z.array(lingPermissionOptionSchema).min(1),
    requestedAt: timestampMsSchema,
  })
  .strict();
export type LingPendingPermission = z.infer<typeof lingPendingPermissionSchema>;

export const lingActiveToolCallSchema = z
  .object({
    toolCallId: nonEmptyString,
    toolName: nonEmptyString,
    status: z.enum(["pending", "running", "completed", "failed", "denied"]),
    startedAt: timestampMsSchema.optional(),
  })
  .strict();
export type LingActiveToolCall = z.infer<typeof lingActiveToolCallSchema>;

export const lingSessionProjectionSchema = z
  .object({
    sessionId: nonEmptyString,
    status: lingSessionStatusSchema,
    mode: lingSessionModeSchema,
    turnCount: z.number().int().nonnegative(),
    totalTokenCount: z.number().int().nonnegative(),
    contextUsed: z.number().int().nonnegative(),
    contextWindow: z.number().int().nonnegative(),
    currentTurnId: nonEmptyString.optional(),
    pendingPermissions: z.array(lingPendingPermissionSchema),
    activeToolCalls: z.array(lingActiveToolCallSchema),
    backgroundJobs: z.array(jsonObjectSchema),
    target: lingSessionGoalSchema.nullable().optional(),
    lastError: z
      .object({
        type: nonEmptyString,
        code: nonEmptyString.optional(),
        message: nonEmptyString,
        detail: z.string().optional(),
        attribution: errorAttributionSchema.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type LingSessionProjection = z.infer<typeof lingSessionProjectionSchema>;
export type LingToolState = z.infer<typeof lingToolStateSchema>;
export const lingSlashCommandSchema = z
  .object({
    name: nonEmptyString,
    description: z.string(),
    inputHint: z.string().optional(),
    source: z.enum(["builtin", "custom"]).optional(),
  })
  .strict();
export type LingSessionApiRetryStatus = z.infer<typeof lingSessionApiRetryStatusSchema>;
export type LingSessionContextUsage = z.infer<typeof lingSessionContextUsageSchema>;
export const lingModelStreamingKindSchema = z.enum([
  "start",
  "finish",
  "error",
  "text_start",
  "text_delta",
  "text_end",
  "reasoning_start",
  "reasoning_delta",
  "reasoning_end",
  "tool_input_start",
  "tool_input_delta",
  "tool_input_end",
  "tool_call",
]);
export const lingModelStreamingEventPayloadSchema = z
  .object({
    assistantMessageId: z.string().optional(),
    delta: z.string().optional(),
    done: z.boolean().optional(),
    input: z.unknown().optional(),
    kind: lingModelStreamingKindSchema,
    partId: z.string().optional(),
    providerExecuted: z.boolean().optional(),
    toolCallId: z.string().optional(),
    toolName: z.string().optional(),
  })
  .strict();
export const lingSessionStateSnapshotSchema = z
  .object({
    protocol: z
      .object({
        name: z.literal(LING_PROTOCOL_NAME),
        version: z.literal(LING_PROTOCOL_VERSION),
      })
      .strict(),
    session: lingSessionInfoSchema,
    settings: lingSessionSettingsStateSchema,
    projection: lingSessionProjectionSchema,
    runtime: lingSessionRuntimeStateSchema,
    messages: z.array(lingMessageWithPartsSchema),
    goalStats: lingSessionGoalStatsSchema.optional(),
    todos: z.array(lingSessionTodoItemSchema).optional(),
    todoGroups: z.array(lingSessionTodoGroupSchema).optional(),
    slashCommands: z.array(lingSlashCommandSchema).optional(),
  })
  .strict();
export type LingSessionStateSnapshot = z.infer<typeof lingSessionStateSnapshotSchema>;

export const lingEventEnvelopeSchema = z
  .object({
    eventId: nonEmptyString,
    sessionId: nonEmptyString,
    turnId: nonEmptyString.optional(),
    seq: z.number().int().nonnegative(),
    traceId: nonEmptyString.optional(),
    timestamp: timestampMsSchema,
    deliveryKind: lingDeliveryKindSchema.optional(),
  })
  .strict();

const lingComputerUseOperationEventBaseSchema = z
  .object({
    eventId: nonEmptyString,
    sequenceNumber: z.number().int().nonnegative(),
    sessionId: nonEmptyString,
    timestamp: timestampMsSchema,
  })
  .strict();

const lingComputerUseTurnStartedEventSchema = lingComputerUseOperationEventBaseSchema.extend({
  kind: z.literal("turn-started"),
  turnId: nonEmptyString,
});
const lingComputerUseTurnCompletedEventSchema = lingComputerUseOperationEventBaseSchema.extend({
  kind: z.literal("turn-completed"),
  turnId: nonEmptyString,
});
const lingComputerUseTurnFailedEventSchema = lingComputerUseOperationEventBaseSchema.extend({
  kind: z.literal("turn-failed"),
  turnId: nonEmptyString,
});
const lingComputerUseToolScheduledEventSchema = lingComputerUseOperationEventBaseSchema.extend({
  kind: z.literal("tool-scheduled"),
  turnId: nonEmptyString,
  toolCallId: nonEmptyString,
  toolName: nonEmptyString,
  // 这个 cell 是否在用 Computer Use。只表达布尔事实，不再携带动作名——旧的
  // operationAction 靠从模型源码里抽取动作名得到，SDK 面一变就整体失配（见
  // bootstrap/src/ling-protocol/computer-use-operation-event.ts 的 usesComputerUse）。
  // 只挂在 scheduled 上：ToolCallStartedPayload 没有 input，start 时已拿不到模型源码。
  computerUse: z.literal(true).optional(),
});
const lingComputerUseToolStartedEventSchema = lingComputerUseOperationEventBaseSchema.extend({
  kind: z.literal("tool-started"),
  turnId: nonEmptyString.optional(),
  toolCallId: nonEmptyString,
  toolName: nonEmptyString.optional(),
});
const lingComputerUseSessionClosedEventSchema = lingComputerUseOperationEventBaseSchema.extend({
  kind: z.literal("session-closed"),
});

export const lingComputerUseOperationEventSchema = z.discriminatedUnion("kind", [
  lingComputerUseTurnStartedEventSchema,
  lingComputerUseTurnCompletedEventSchema,
  lingComputerUseTurnFailedEventSchema,
  lingComputerUseToolScheduledEventSchema,
  lingComputerUseToolStartedEventSchema,
  lingComputerUseSessionClosedEventSchema,
]);
export type LingComputerUseOperationEvent = z.infer<typeof lingComputerUseOperationEventSchema>;

export const lingSessionEventTypeSchema = z.enum([
  "session.created",
  "session.resumed",
  "session.updated",
  "session.titleUpdated",
  "session.closed",
  "turn.started",
  "turn.steerQueued",
  "turn.steerDrained",
  "turn.completed",
  "turn.failed",
  "message.upserted",
  "message.removed",
  "part.started",
  "part.delta",
  "part.upserted",
  "part.removed",
  "model.streaming",
  "tool.updated",
  "permission.requested",
  "permission.resolved",
  "userInput.requested",
  "userInput.resolved",
  "checkpoint.created",
  "rewind.triggered",
  "streamRecovery.updated",
]);
export type LingSessionEventType = z.infer<typeof lingSessionEventTypeSchema>;

export const lingProtocolErrorDetailSchema = z
  .object({
    type: nonEmptyString,
    message: nonEmptyString,
    stack: z.string().optional(),
    code: z.string().optional(),
    detail: z.string().optional(),
    underlyingErrorMessage: z.string().optional(),
    underlyingErrorDetail: z.string().optional(),
    attribution: errorAttributionSchema.optional(),
    retryable: z.boolean().optional(),
    data: z.unknown().optional(),
  })
  .strict();
export const lingSessionCreatedEventPayloadSchema = z
  .object({
    mode: lingSessionModeSchema,
    contextWindow: z.number().int().nonnegative(),
  })
  .strict();
export const lingSessionResumedEventPayloadSchema = z
  .object({
    directory: nonEmptyString,
    interruptedToolCount: z.number().int().nonnegative(),
    messageCount: z.number().int().nonnegative(),
    partCount: z.number().int().nonnegative(),
    recoveredCompactTimelineCount: z.number().int().nonnegative().optional(),
    recoveredSteerInputCount: z.number().int().nonnegative().optional(),
    resumedTodoCount: z.number().int().nonnegative().optional(),
  })
  .strict();
export const lingSessionTitleUpdatedEventPayloadSchema = z
  .object({
    messageID: nonEmptyString.optional(),
    previousTitle: z.string(),
    source: z.enum(["default", "first_input", "generated", "custom"]),
    title: z.string(),
  })
  .strict();
export const lingTurnStartedEventPayloadSchema = z
  .object({
    // Bugfix（2026-11-17）：8172e49580~148827e6dc 之间的 CLI 会把首条归因原样发到旧 turn.started，
    // 漏声明时 strict 校验丢弃整条事件（Bot 串轮、运行中会话摘要读取 ZodError）。当前 CLI 已在
    // mapper 移除该字段；这里只为兼容旧发送方，App 不使用它（docs/ling-protocol.md「兼容回合开始事件」）。
    isFirstMessage: z.boolean().optional(),
    // CLI 的高精度执行时间可含小数；漏声明会使 strict 校验丢弃整条开始事件，Bot 因此无法清空上一轮回复。
    executionStartedAt: z.number().nonnegative().optional(),
    turnNumber: z.number().int().nonnegative(),
    input: z.string(),
    inputId: nonEmptyString.optional(),
    queryId: nonEmptyString.optional(),
    // Bugfix：CLI 会把 Host 准入的后台执行归因写入 turn.started。这里漏声明时，
    // strict 校验会丢弃整条开始事件，复用中的 Bot 私聊订阅就无法切换到新轮次。
    automationId: nonEmptyString.optional(),
    inputSource: lingTurnInputSourceSchema.optional(),
    // CLI 已在开始事件中携带输入来源；漏声明会使严格校验拒绝会话事件，导致运行中摘要读取失败。
    inputOrigin: z.enum(["desktop", "mobile"]).optional(),
    inputVisibility: lingMessageVisibilitySchema.optional(),
    executionKind: z.enum(["agent", "controlOnly"]).optional(),
    targetId: nonEmptyString.optional(),
    messageId: nonEmptyString.optional(),
    foregroundExecutionId: nonEmptyString.optional(),
    intent: jsonObjectSchema.optional(),
    originMeta: jsonObjectSchema.optional(),
    // runtime 会透传后台唤醒来源，strict schema 必须同步声明以免丢弃整条事件。
    backgroundSource: z.enum(["bash", "subagent"]).optional(),
    attachments: z.array(jsonObjectSchema).optional(),
  })
  .strict();
const lingTurnSteerSourceSchema = z.enum(["plan_approval_feedback"]);
const lingTurnSteerCommandKindSchema = z.enum(["sendText", "sendGoalCommand", "compact"]);
const lingTurnSteerDeliverySchema = z.enum(["queue", "guide"]);

export const lingTurnSteerQueuedEventPayloadSchema = z
  .object({
    pendingInputId: nonEmptyString,
    inputId: nonEmptyString.optional(),
    queryId: nonEmptyString.optional(),
    input: z.string(),
    inputPreview: z.string(),
    inputSize: z.number().int().nonnegative(),
    commandKind: lingTurnSteerCommandKindSchema.optional(),
    source: lingTurnSteerSourceSchema.optional(),
    // Bugfix：CLI TurnSteerQueuedPayload 的字段漏声明会让 strict 校验丢弃整条排队事件。
    // inputPresentation 的取值由 CLI contracts 定义且 v3 消费方不读取；这里不复制枚举，
    // 避免 CLI 新增取值时再次整条丢弃。
    inputPresentation: nonEmptyString.optional(),
    automationId: nonEmptyString.optional(),
    toolDisallowlist: z.array(nonEmptyString).optional(),
    delivery: lingTurnSteerDeliverySchema.optional(),
    targetTurnId: nonEmptyString,
    queueLength: z.number().int().nonnegative(),
    intent: jsonObjectSchema.optional(),
  })
  .strict();
export const lingTurnSteerDrainedEventPayloadSchema = z
  .object({
    pendingInputIds: z.array(nonEmptyString),
    queryIds: z.array(nonEmptyString).optional(),
    targetTurnId: nonEmptyString,
    injectedMessageIds: z.array(nonEmptyString),
    drainedInputs: z
      .array(
        z
          .object({
            pendingInputId: nonEmptyString,
            messageId: nonEmptyString,
            text: z.string(),
            delivery: lingTurnSteerDeliverySchema.optional(),
            intent: jsonObjectSchema.optional(),
            toolDisallowlist: z.array(nonEmptyString).optional(),
          })
          .strict(),
      )
      .optional(),
  })
  .strict();
export const lingTurnCompletedEventPayloadSchema = z
  .object({
    response: z.string(),
    tokenCount: z.number().int().nonnegative(),
    usage: z.unknown().optional(),
    toolCallCount: z.number().int().nonnegative(),
    historyRoundCount: z.number().int().nonnegative().optional(),
    duration: z.number().nonnegative(),
    // runtime turn.completed 会附带 cacheStats，协议 schema 之前漏掉该字段。
    // strict 校验失败会让桌面端丢掉终态事件，表现为消息已完成但 UI 一直没有回复。
    cacheStats: z
      .object({
        totalMessages: z.number().int().nonnegative(),
        cachedMessages: z.number().int().nonnegative(),
        lastCacheHit: z.boolean(),
        cacheReadTokens: z.number().int().nonnegative().optional(),
      })
      .strict()
      .optional(),
    inputId: nonEmptyString.optional(),
    resultType: z.enum([
      "success",
      // "cancelled": 用户主动中断属于正常结束，复用 turn.completed 上报，避免被映射成 turn.failed。
      "cancelled",
      "error_max_turns",
      "error_max_budget",
      "error_during_execution",
      "error_max_tool_calls",
    ]),
    backgroundSubagentResultConsumed: z.boolean().optional(),
  })
  .strict();
export const lingTurnFailedEventPayloadSchema = z
  .object({
    error: lingProtocolErrorDetailSchema,
    turnPhase: z.string(),
    inputId: nonEmptyString.optional(),
    backgroundSubagentResultConsumed: z.boolean().optional(),
  })
  .strict();
export const lingMessageUpsertedEventPayloadSchema = z
  .object({
    content: z.string(),
    attachments: z.array(z.unknown()).optional(),
    toolCalls: z.array(z.unknown()).optional(),
    type: z.string().optional(),
    compactBoundary: z.unknown().optional(),
  })
  .strict();
export const lingMessageRemovedEventPayloadSchema = z
  .object({
    messageId: nonEmptyString,
    reason: z.string().optional(),
  })
  .strict();
export const lingMessagePartDeltaEventPayloadSchema = z
  .object({
    messageId: nonEmptyString,
    partId: nonEmptyString,
    field: z.enum(["text", "reasoning", "input", "output"]).optional(),
    delta: z.string(),
  })
  .strict();
export const lingMessagePartUpsertedEventPayloadSchema = z
  .object({
    part: lingMessagePartSchema,
  })
  .strict();
export const lingMessagePartRemovedEventPayloadSchema = z
  .object({
    messageId: nonEmptyString,
    partId: nonEmptyString,
    reason: z.string().optional(),
  })
  .strict();
const lingToolCallBasePayloadSchema = z
  .object({
    toolCallId: nonEmptyString,
    toolName: z.string().optional(),
    parentToolCallId: nonEmptyString.optional(),
    source: z.enum(["subagent"]).optional(),
    agentId: nonEmptyString.optional(),
    agentType: nonEmptyString.optional(),
    // subagent mirror 会携带后台归因；strict schema 漏字段会让 session/event 整条被丢弃。
    background: z.boolean().optional(),
    childSessionId: nonEmptyString.optional(),
    childToolCallId: nonEmptyString.optional(),
    description: z.string().optional(),
  })
  .strict();

export const lingToolUpdatedEventPayloadSchema = z.discriminatedUnion("kind", [
  lingToolCallBasePayloadSchema
    .extend({
      kind: z.literal("scheduled"),
      // 修复：CLI 调度事件已携带所属消息 ID；漏声明会让严格校验丢弃整条事件。
      assistantMessageId: nonEmptyString.optional(),
      toolName: nonEmptyString,
      input: z.unknown().optional(),
      inputByteLength: z.number().int().nonnegative().optional(),
      inputOmitted: z.boolean().optional(),
      inputRef: z.literal("model_stream").optional(),
      dependencies: z.array(nonEmptyString).optional(),
      parallelGroupIndex: z.number().int().nonnegative().optional(),
      canRunParallel: z.boolean().optional(),
      schedule: jsonObjectSchema.optional(),
    })
    .strict(),
  lingToolCallBasePayloadSchema
    .extend({
      kind: z.literal("started"),
      startedAt: protocolInstantSchema,
    })
    .strict(),
  lingToolCallBasePayloadSchema
    .extend({
      kind: z.literal("progress"),
      elapsedMs: z.number().nonnegative().optional(),
      pid: z.number().int().optional(),
      stdoutBytes: z.number().int().nonnegative().optional(),
      stderrBytes: z.number().int().nonnegative().optional(),
      outputBytes: z.number().int().nonnegative().optional(),
      outputPreview: executionOutputPreviewSchema.optional(),
      stdoutTail: z.string().optional(),
      stderrTail: z.string().optional(),
    })
    .strict(),
  lingToolCallBasePayloadSchema
    .extend({
      kind: z.literal("result"),
      result: lingToolResultObjectSchema,
      duration: z.number().nonnegative(),
    })
    .strict(),
  lingToolCallBasePayloadSchema
    .extend({
      kind: z.literal("error"),
      error: lingProtocolErrorDetailSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("batch"),
      toolCallIds: z.array(nonEmptyString),
      successCount: z.number().int().nonnegative(),
      errorCount: z.number().int().nonnegative(),
    })
    .strict(),
  lingToolCallBasePayloadSchema
    .extend({
      kind: z.literal("raw"),
      payload: jsonObjectSchema,
    })
    .strict(),
]);
export const lingPermissionRequestedEventPayloadSchema = z
  .object({
    requestId: nonEmptyString.optional(),
    toolCallId: nonEmptyString,
    toolName: nonEmptyString,
    riskLevel: z.enum(["low", "medium", "high", "critical"]),
    reason: z.string(),
    input: z.unknown(),
    suggestedPermissionUpdates: z.array(lingPermissionUpdateSchema).optional(),
    approvalMode: z.literal("user-once").optional(),
    origin: lingInteractionRequestOriginSchema.optional(),
    options: z.array(lingPermissionOptionSchema).min(1),
    childSessionId: nonEmptyString.optional(),
    background: z.boolean().optional(),
  })
  .strict();
export const lingPermissionResolvedEventPayloadSchema = z
  .object({
    requestId: nonEmptyString.optional(),
    toolCallId: nonEmptyString,
    toolName: nonEmptyString.optional(),
    decision: lingPermissionDecisionSchema.optional(),
    reason: z.string().optional(),
    modifiedInput: z.unknown().optional(),
    inputSummary: z.unknown().optional(),
    childSessionId: nonEmptyString.optional(),
    background: z.boolean().optional(),
  })
  .strict();
export const lingUserInputRequestedEventPayloadSchema = z
  .object({
    requestId: nonEmptyString,
    prompt: z.string(),
    inputType: z.enum(["text", "choice", "confirm"]).optional(),
    choices: z.array(z.string()).optional(),
  })
  .strict();
export const lingUserInputResolvedEventPayloadSchema = z
  .object({
    requestId: nonEmptyString,
    value: z.unknown().optional(),
    cancelled: z.boolean().optional(),
  })
  .strict();
export const lingSessionClosedEventPayloadSchema = z
  .object({
    reason: z.string().optional(),
  })
  .strict();

function lingSessionEventEnvelopeFor<T extends LingSessionEventType>(
  type: T,
  payload: z.ZodTypeAny,
) {
  return lingEventEnvelopeSchema.extend({
    type: z.literal(type),
    payload: payload.optional(),
  });
}

export const lingSessionEventSchema = z.discriminatedUnion("type", [
  lingSessionEventEnvelopeFor("session.created", lingSessionCreatedEventPayloadSchema),
  lingSessionEventEnvelopeFor("session.resumed", lingSessionResumedEventPayloadSchema),
  lingSessionEventEnvelopeFor("session.updated", jsonObjectSchema),
  lingSessionEventEnvelopeFor("session.titleUpdated", lingSessionTitleUpdatedEventPayloadSchema),
  lingSessionEventEnvelopeFor("session.closed", lingSessionClosedEventPayloadSchema),
  lingSessionEventEnvelopeFor("turn.started", lingTurnStartedEventPayloadSchema),
  lingSessionEventEnvelopeFor("turn.steerQueued", lingTurnSteerQueuedEventPayloadSchema),
  lingSessionEventEnvelopeFor("turn.steerDrained", lingTurnSteerDrainedEventPayloadSchema),
  lingSessionEventEnvelopeFor("turn.completed", lingTurnCompletedEventPayloadSchema),
  lingSessionEventEnvelopeFor("turn.failed", lingTurnFailedEventPayloadSchema),
  lingSessionEventEnvelopeFor("message.upserted", lingMessageUpsertedEventPayloadSchema),
  lingSessionEventEnvelopeFor("message.removed", lingMessageRemovedEventPayloadSchema),
  lingSessionEventEnvelopeFor("part.started", lingMessagePartUpsertedEventPayloadSchema),
  lingSessionEventEnvelopeFor("part.delta", lingMessagePartDeltaEventPayloadSchema),
  lingSessionEventEnvelopeFor("part.upserted", lingMessagePartUpsertedEventPayloadSchema),
  lingSessionEventEnvelopeFor("part.removed", lingMessagePartRemovedEventPayloadSchema),
  lingSessionEventEnvelopeFor("model.streaming", lingModelStreamingEventPayloadSchema),
  lingSessionEventEnvelopeFor("tool.updated", lingToolUpdatedEventPayloadSchema),
  lingSessionEventEnvelopeFor("permission.requested", lingPermissionRequestedEventPayloadSchema),
  lingSessionEventEnvelopeFor("permission.resolved", lingPermissionResolvedEventPayloadSchema),
  lingSessionEventEnvelopeFor("userInput.requested", lingUserInputRequestedEventPayloadSchema),
  lingSessionEventEnvelopeFor("userInput.resolved", lingUserInputResolvedEventPayloadSchema),
  lingSessionEventEnvelopeFor("checkpoint.created", jsonObjectSchema),
  lingSessionEventEnvelopeFor("rewind.triggered", jsonObjectSchema),
  lingSessionEventEnvelopeFor("streamRecovery.updated", jsonObjectSchema),
]);
export type LingSessionEvent = z.infer<typeof lingSessionEventSchema>;

export const lingSessionEventsResultSchema = z
  .object({
    events: z.array(lingSessionEventSchema),
  })
  .strict();
export const lingSessionMessagesResultSchema = z
  .object({
    messages: z.array(lingMessageWithPartsSchema),
  })
  .strict();
export const lingStateUpdatedNotificationSchema = z
  .object({
    type: z.literal("state.updated"),
    scope: z.enum(["server", "workspace", "session"]),
    workspace: lingWorkspaceRefSchema.optional(),
    sessionId: nonEmptyString.optional(),
    revision: z.number().int().nonnegative(),
    reason: z.string().optional(),
    patch: z.unknown(),
  })
  .strict();
export type LingStateUpdatedNotification = z.infer<typeof lingStateUpdatedNotificationSchema>;

export const lingSessionSubscribeParamsSchema = z
  .object({
    sessionId: nonEmptyString,
    deliveryKind: lingDeliveryKindSchema,
    afterSeq: z.number().int().nonnegative().optional(),
    includeSnapshot: z.boolean().default(false),
  })
  .strict();
export type LingSessionSubscribeParams = z.infer<typeof lingSessionSubscribeParamsSchema>;

export const lingSessionSubscribeResultSchema = z
  .object({
    sessionId: nonEmptyString,
    eventSeq: z.number().int().nonnegative(),
    events: z.array(lingSessionEventSchema),
    snapshot: lingSessionStateSnapshotSchema.optional(),
  })
  .strict();
export const lingSessionListResultSchema = z
  .object({
    sessions: z.array(lingSessionInfoSchema),
  })
  .strict();

const lingSessionSubagentBaseSchema = z
  .object({
    childSessionId: nonEmptyString,
    agentId: nonEmptyString.optional(),
    toolCallId: nonEmptyString.optional(),
    subagentType: nonEmptyString,
    title: nonEmptyString,
    summary: z.string().optional(),
    startedAt: z.number().int().nonnegative().optional(),
    endedAt: z.number().int().nonnegative().optional(),
  })
  .strict();

export const lingSessionRunningSubagentSchema = lingSessionSubagentBaseSchema.extend({
  status: z.enum(["running", "waiting", "blocked"]),
});
export type LingSessionRunningSubagent = z.infer<typeof lingSessionRunningSubagentSchema>;

export const lingSessionEndedSubagentSchema = lingSessionSubagentBaseSchema.extend({
  status: z.enum(["success", "failed", "cancelled", "lost"]),
});
export type LingSessionEndedSubagent = z.infer<typeof lingSessionEndedSubagentSchema>;

export const lingSessionSubagentsResultSchema = z
  .object({
    revision: z.number().int().nonnegative(),
    childSessionIds: z.array(nonEmptyString),
    running: z.array(lingSessionRunningSubagentSchema),
    ended: z
      .object({
        total: z.number().int().nonnegative(),
        items: z.array(lingSessionEndedSubagentSchema),
        nextCursor: nonEmptyString.optional(),
      })
      .strict(),
  })
  .strict();
export type LingSessionSubagentsResult = z.infer<typeof lingSessionSubagentsResultSchema>;

export const lingSessionCreateParamsSchema = z
  .object({
    additionalDirectories: z.array(nonEmptyString).max(256).optional(),
    sessionId: nonEmptyString.optional(),
    workspace: lingWorkspaceRefSchema,
    parentSessionId: nonEmptyString.optional(),
    mode: lingSessionModeSchema.optional(),
    model: modelSelectionSchema.optional(),
    persistence: lingSessionPersistenceSchema.optional(),
    thoughtLevel: nonEmptyString.optional(),
    titleGenerationEnabled: z.boolean().optional(),
    toolAllowlist: z.array(nonEmptyString).optional(),
    toolDenylist: z.array(nonEmptyString).optional(),
    importedHistory: lingSessionImportHistorySchema.optional(),
  })
  .strict();
export type LingSessionCreateParams = z.infer<typeof lingSessionCreateParamsSchema>;

export const lingSessionResumeParamsSchema = z
  .object({
    additionalDirectories: z.array(nonEmptyString).max(256).optional(),
    sessionId: nonEmptyString,
    workspace: lingWorkspaceRefSchema.optional(),
    // 旧 session 尚无 runtime/model_selection entry 时，由同 task 的索引元数据提供迁移 hint。
    thoughtLevel: nonEmptyString.optional(),
    // 冷恢复重建 runtime 时必须沿用 create 的工具面约束（否则会绕过 allow/deny，尤其 CUA 会话）。
    toolAllowlist: z.array(nonEmptyString).optional(),
    toolDenylist: z.array(nonEmptyString).optional(),
  })
  .strict();
export type LingSessionResumeParams = z.infer<typeof lingSessionResumeParamsSchema>;

export const lingSessionListParamsSchema = z
  .object({
    workspace: lingWorkspaceRefSchema.optional(),
    sessionIds: z.array(nonEmptyString).min(1).max(64).optional(),
    limit: z.number().int().positive().optional(),
  })
  .strict();
export type LingSessionListParams = z.infer<typeof lingSessionListParamsSchema>;

export const lingSessionSubagentsParamsSchema = z
  .object({
    sessionId: nonEmptyString,
    endedCursor: nonEmptyString.optional(),
    endedLimit: z.number().int().positive().max(100).default(20),
  })
  .strict();
export type LingSessionSubagentsParams = z.infer<typeof lingSessionSubagentsParamsSchema>;

export const lingUsageStatsParamsSchema = z
  .object({
    range: z.enum(APP_USAGE_RANGES),
    timeZone: z.string().optional(),
  })
  .strict();
export const lingUsageStatsResultSchema = appUsageSnapshotSchema;
export const lingTaskTokenUsageParamsSchema = z
  .object({
    sessionId: nonEmptyString,
  })
  .strict();
export const lingTaskTokenUsageResultSchema = z
  .object({
    sessionId: nonEmptyString,
    totalTokens: z.number().int().nonnegative(),
    inputTokens: z.number().int().nonnegative(),
    outputTokens: z.number().int().nonnegative(),
    reasoningTokens: z.number().int().nonnegative(),
    cacheCreationTokens: z.number().int().nonnegative(),
    cacheReadTokens: z.number().int().nonnegative(),
    modelRequestCount: z.number().int().nonnegative(),
    modelErrorCount: z.number().int().nonnegative(),
    inputBaselineBySource: z.record(z.string(), z.number().int().nonnegative()),
  })
  .strict();
export type LingTaskTokenUsageResult = z.infer<typeof lingTaskTokenUsageResultSchema>;

export const lingSessionReadParamsSchema = z
  .object({
    sessionId: nonEmptyString,
    deliveryKind: lingDeliveryKindSchema.optional(),
    messageLimit: z.number().int().positive().optional(),
    afterSeq: z.number().int().nonnegative().optional(),
    // "index"：仅 task index resync 使用，返回剥离 tool/reasoning/data URL 大载荷的同结构 snapshot，
    // 结果禁止回写 UI 状态；缺省等同 "full"。
    contentProfile: z.enum(["full", "index"]).optional(),
  })
  .strict();
export type LingSessionReadParams = z.infer<typeof lingSessionReadParamsSchema>;

export const lingSessionMessagesParamsSchema = z
  .object({
    sessionId: nonEmptyString,
    afterMessageId: nonEmptyString.optional(),
    limit: z.number().int().positive().optional(),
    // latest 取可见消息的尾窗，允许工作树任务在不恢复会话的情况下读取结果。
    direction: z.enum(["forward", "backward", "latest"]).optional(),
  })
  .strict();
export type LingSessionMessagesParams = z.infer<typeof lingSessionMessagesParamsSchema>;

export const lingSessionEventsParamsSchema = z
  .object({
    sessionId: nonEmptyString,
    afterSeq: z.number().int().nonnegative().optional(),
    limit: z.number().int().positive().optional(),
  })
  .strict();
export type LingSessionEventsParams = z.infer<typeof lingSessionEventsParamsSchema>;

export const lingSessionRuntimePreferencesScopeSchema = z.enum([
  "runtime-materialization",
  "permissions",
  "memory",
  "user-execution",
]);
export type LingSessionRuntimePreferencesScope = z.infer<
  typeof lingSessionRuntimePreferencesScopeSchema
>;

// subagents/readRuntimeConfig 返回 Host 已解析的完整快照或显式内置回退，不再传 Markdown。
export {
  subagentRuntimeConfigSchema,
  type SubagentRuntimeConfig,
} from "../subagent-runtime-config.js";
export const lingSubagentsReadRuntimeConfigParamsSchema = z
  .object({ sessionId: nonEmptyString, workspace: lingWorkspaceRefSchema.optional() })
  .strict();

// session/readReplyLanguage：CLI 收集输入附件时读取 Agent 回复语言设置（docs/i18n/agent-reply-language.md）。
// Host 从内存同步应答；没有设置或不支持该设置的 Host（远端、Web）回答 null。值是 Host 级的，不带 workspace。
export const LING_REPLY_LANGUAGE_REQUEST_TIMEOUT_MS = 2_000;
export const lingSessionReadReplyLanguageParamsSchema = z
  .object({ sessionId: nonEmptyString })
  .strict();
export const lingSessionReadReplyLanguageResultSchema = z
  .object({ language: replyLanguageSchema.nullable() })
  .strict();

export const LING_SESSION_RUNTIME_PREFERENCES_REQUEST_TIMEOUT_MS = 15_000;

export const lingSessionRequestRuntimePreferencesParamsSchema = z
  .object({
    sessionId: nonEmptyString,
    scope: lingSessionRuntimePreferencesScopeSchema,
    workspace: lingWorkspaceRefSchema.optional(),
    // CLI 依据持久化父链给出目录来源；目标 sessionId 仍保留 child 身份。
    directorySessionId: nonEmptyString.optional(),
  })
  .strict();
export type LingSessionRequestRuntimePreferencesParams = z.infer<
  typeof lingSessionRequestRuntimePreferencesParamsSchema
>;

export const DEFAULT_LING_MODEL_CONTEXT_BUDGET_STRATEGY = "preflight-v1" as const;

// 3.12.2：legacy 仅为旧协议接收兼容；Runtime 一律归一为上面的共享默认策略。
export const lingModelContextBudgetStrategySchema = z.enum(["legacy", "preflight-v1"]);
export type LingModelContextBudgetStrategy = z.infer<typeof lingModelContextBudgetStrategySchema>;

export const lingSessionRuntimePreferencesResultSchema = z
  .object({
    additionalDirectories: z.array(nonEmptyString).max(256).optional(),
    nativeSearchEnhancementsEnabled: z.boolean(),
    toolSearchMode: appToolSearchModeSchema.default("off"),
    // 旧 Host 缺席即关闭；CLI 只在创建或冷恢复 runtime 时读取。
    totalTokensReminderEnabled: z.boolean().default(false),
    subagentRuntimeConfigEnabled: z.boolean().optional(),
    // 旧 Host 缺席即不注册 App 控制工具；只由 Host 装配能力声明。
    appControlEnabled: z.boolean().optional(),
    workspaceToolsEnabled: z.boolean().optional(),
    piSandbox: z.strictObject({ readOnly: z.boolean() }).optional(),
    piPermissionsEnabled: z.boolean().optional(),
    piWebSearchEnabled: z.boolean().optional(),
    piWebSearch: piWebSearchConfigSchema.optional(),
    memoryEnabled: z.boolean().default(false),
    askUserQuestionAutoResolutionEnabled: z.boolean().default(true),
    integratedTerminalShell: integratedTerminalShellSelectionSchema.optional(),
    // 兼容旧 Host：缺少字段时在协议解析边界使用当前默认策略。
    modelContextBudgetStrategy: lingModelContextBudgetStrategySchema.default(
      DEFAULT_LING_MODEL_CONTEXT_BUDGET_STRATEGY,
    ),
  })
  .strict();
export type LingSessionRuntimePreferencesResult = z.infer<
  typeof lingSessionRuntimePreferencesResultSchema
>;

/**
 * App 在提交 prompt 前只读采集的 IAB 可见状态。该字段只用于 provider-visible
 * ambient context，不进入用户可见 transcript；内容有界，禁止携带页面正文或凭据。
 */
export const lingBrowserAmbientContextSchema = z
  .object({
    tabCount: z.number().int().positive().max(100),
    currentUrl: z.string().trim().min(1).max(4096).optional(),
  })
  .strict();
export type LingBrowserAmbientContext = z.infer<typeof lingBrowserAmbientContextSchema>;

export const lingSessionSendParamsSchema = z
  .object({
    sessionId: nonEmptyString,
    modelSelection: modelSelectionSchema.optional(),
    modelSelectionBasis: modelSelectionSchema.optional(),
    modelExecution: modelExecutionSchema.optional(),
    inputId: nonEmptyString.optional(),
    queryId: nonEmptyString.optional(),
    content: z.string(),
    attachments: z.array(jsonObjectSchema).optional(),
    browserAmbientContext: lingBrowserAmbientContextSchema.optional(),
    expectedRevision: z.number().int().nonnegative().optional(),
    expectedProviderRevision: nonEmptyString.optional(),
    automationId: nonEmptyString.optional(),
    botDeliveryTarget: lingAutomationBotDeliveryTargetSchema.optional(),
    toolDenylist: z.array(nonEmptyString).optional(),
  })
  .strict()
  .superRefine((payload, context) => {
    if (payload.modelExecution && !payload.modelSelection) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "modelExecution requires modelSelection",
        path: ["modelExecution"],
      });
    }
  });
export const lingSessionSendResultSchema = z
  .object({
    sessionId: nonEmptyString,
    accepted: z.literal(true),
    stateRevision: z.number().int().nonnegative(),
  })
  .strict();
export type LingSessionSendResult = z.infer<typeof lingSessionSendResultSchema>;

export const lingSessionHistoryTargetSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("turn"),
      turnIndex: z.number().int().nonnegative(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("message"),
      messageId: nonEmptyString,
    })
    .strict(),
  z
    .object({
      kind: z.literal("checkpoint"),
      checkpointId: nonEmptyString,
    })
    .strict(),
  z
    .object({
      kind: z.literal("latestCheckpoint"),
    })
    .strict(),
]);
export type LingSessionHistoryTarget = z.infer<typeof lingSessionHistoryTargetSchema>;

export const lingSessionForkParamsSchema = z
  .object({
    sessionId: nonEmptyString,
    target: lingSessionHistoryTargetSchema.default({
      kind: "latestCheckpoint",
    }),
    expectedRevision: z.number().int().nonnegative().optional(),
  })
  .strict();
export type LingSessionForkParams = z.infer<typeof lingSessionForkParamsSchema>;

export const lingSessionForkResultSchema = z
  .object({
    forkedSessionId: nonEmptyString,
    parentSessionId: nonEmptyString.optional(),
    targetMessageId: nonEmptyString.optional(),
    targetCheckpointId: nonEmptyString.optional(),
    response: z.string(),
    snapshot: lingSessionStateSnapshotSchema,
  })
  .strict();
export type LingSessionForkResult = z.infer<typeof lingSessionForkResultSchema>;

export const lingSessionCompactParamsSchema = z
  .object({
    sessionId: nonEmptyString,
    inputId: nonEmptyString.optional(),
    instructions: z.string().optional(),
    expectedRevision: z.number().int().nonnegative().optional(),
  })
  .strict();
export type LingSessionCompactParams = z.infer<typeof lingSessionCompactParamsSchema>;

export const lingSessionCompactResultSchema = z
  .object({
    response: z.string(),
    snapshot: lingSessionStateSnapshotSchema,
    compact: z
      .object({
        state: z.enum(["accepted", "already_running"]),
        inputId: nonEmptyString.optional(),
        operationId: nonEmptyString.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type LingSessionCompactResult = z.infer<typeof lingSessionCompactResultSchema>;

export const lingSessionGoalActionSchema = z.enum([
  "show",
  "set",
  "replace",
  "pause",
  "resume",
  "clear",
]);
export type LingSessionGoalAction = z.infer<typeof lingSessionGoalActionSchema>;

export const lingSessionGoalParamsSchema = z
  .object({
    sessionId: nonEmptyString,
    inputId: nonEmptyString.optional(),
    action: lingSessionGoalActionSchema,
    objective: z.string().optional(),
    expectedRevision: z.number().int().nonnegative().optional(),
  })
  .strict();
export type LingSessionGoalParams = z.infer<typeof lingSessionGoalParamsSchema>;

export const lingSessionGoalResultSchema = z
  .object({
    response: z.string(),
    snapshot: lingSessionStateSnapshotSchema,
    startedTurn: z.boolean().optional(),
  })
  .strict();
export type LingSessionGoalResult = z.infer<typeof lingSessionGoalResultSchema>;

export const lingSessionStopParamsSchema = z
  .object({
    sessionId: nonEmptyString,
  })
  .strict();
const lingBackgroundTaskInfoStatusSchema = z.enum([
  "running",
  "completed",
  "failed",
  "timed_out",
  "cancelled",
  "spawn_error",
  "lost",
]);

export const lingBackgroundTaskInfoSchema = z
  .object({
    taskId: nonEmptyString,
    toolCallId: nonEmptyString.optional(),
    toolName: nonEmptyString.optional(),
    taskKind: z.enum(["bash", "subagent"]).optional(),
    blocked: z.boolean().optional(),
    blockedReason: z.string().optional(),
    cancellable: z.boolean().optional(),
    cancelRequestedAt: protocolInstantSchema.optional(),
    command: z.string().optional(),
    description: z.string().optional(),
    status: lingBackgroundTaskInfoStatusSchema,
    pid: z.number().int().positive().optional(),
    startedAt: protocolInstantSchema.optional(),
    completedAt: protocolInstantSchema.optional(),
    outputPath: z.string().optional(),
    stderrPersistedOutputPath: z.string().optional(),
    stdoutPersistedOutputPath: z.string().optional(),
    outputBytes: z.number().int().nonnegative().optional(),
    outputTruncated: z.boolean().optional(),
    outputTail: z.string().optional(),
    stderrBytes: z.number().int().nonnegative().optional(),
    stderrTail: z.string().optional(),
    stdoutBytes: z.number().int().nonnegative().optional(),
    stdoutTail: z.string().optional(),
    terminalId: nonEmptyString.optional(),
  })
  .strict();
export const lingSessionCancelBackgroundTaskParamsSchema = z
  .object({
    sessionId: nonEmptyString,
    taskId: nonEmptyString,
  })
  .strict();
export type LingSessionCancelBackgroundTaskParams = z.infer<
  typeof lingSessionCancelBackgroundTaskParamsSchema
>;

export const lingSessionCancelBackgroundTaskResultSchema = z
  .object({
    cancelled: z.boolean(),
    reason: z.string().optional(),
    snapshot: lingBackgroundTaskInfoSchema.optional(),
    status: lingBackgroundTaskInfoStatusSchema,
    taskId: nonEmptyString,
  })
  .strict();
export type LingSessionCancelBackgroundTaskResult = z.infer<
  typeof lingSessionCancelBackgroundTaskResultSchema
>;

export const lingSessionSetModelParamsSchema = z
  .object({
    sessionId: nonEmptyString,
    model: modelSelectionSchema,
    expectedRevision: z.number().int().nonnegative().optional(),
    persistAsWorkspaceLastUsed: z.boolean().default(true),
  })
  .strict();
export type LingSessionSetModelParams = z.infer<typeof lingSessionSetModelParamsSchema>;

export const lingSessionSetThoughtLevelParamsSchema = z
  .object({
    sessionId: nonEmptyString,
    thoughtLevel: nonEmptyString.optional(),
    expectedRevision: z.number().int().nonnegative().optional(),
    persistAsWorkspaceLastUsed: z.boolean().default(true),
  })
  .strict();
export type LingSessionSetThoughtLevelParams = z.infer<
  typeof lingSessionSetThoughtLevelParamsSchema
>;

export const lingSessionSetModeParamsSchema = z
  .object({
    sessionId: nonEmptyString,
    mode: lingSessionModeSchema,
    expectedRevision: z.number().int().nonnegative().optional(),
  })
  .strict();
export type LingSessionSetModeParams = z.infer<typeof lingSessionSetModeParamsSchema>;

export const lingSessionCloseParamsSchema = z
  .object({
    sessionId: nonEmptyString,
    expectedPersistence: lingSessionPersistenceSchema.optional(),
  })
  .strict();
export type LingSessionCloseParams = z.infer<typeof lingSessionCloseParamsSchema>;
export const lingSessionCloseResultSchema = z
  .object({
    closed: z.boolean(),
  })
  .strict();
export type LingSessionCloseResult = z.infer<typeof lingSessionCloseResultSchema>;
/**
 * 卸载 cwd 位于 directory 内的全部驻留会话；任一会话忙时全部不卸载（docs/git/worktree.md §8.3）。
 * 随 worktreeCwd 能力提供。
 */
export const lingSessionReleaseUnderDirectoryParamsSchema = z
  .object({ directory: nonEmptyString })
  .strict();
export type LingSessionReleaseUnderDirectoryParams = z.infer<
  typeof lingSessionReleaseUnderDirectoryParamsSchema
>;
export const lingSessionReleaseUnderDirectoryResultSchema = z
  .object({ released: z.array(nonEmptyString), busy: z.array(nonEmptyString) })
  .strict();
export type LingSessionReleaseUnderDirectoryResult = z.infer<
  typeof lingSessionReleaseUnderDirectoryResultSchema
>;
export const lingWorkspaceReadPresentationParamsSchema = z
  .object({ workspace: lingWorkspaceRefSchema })
  .strict();
export const lingWorkspacePresentationSchema = z
  .object({
    workspace: lingWorkspaceRefSchema,
    mode: lingSessionModeSchema,
    slashCommands: z.array(lingSlashCommandSchema),
  })
  .strict();
export type LingWorkspacePresentation = z.infer<typeof lingWorkspacePresentationSchema>;
const lingWorkspaceModelToolCallSchema = z
  .object({
    id: nonEmptyString,
    name: nonEmptyString,
    input: z.unknown(),
  })
  .strict();
const lingWorkspaceModelMessageSchema = z.discriminatedUnion("role", [
  z.object({ role: z.literal("system"), content: z.string() }).strict(),
  z.object({ role: z.literal("user"), content: z.string() }).strict(),
  z
    .object({
      role: z.literal("assistant"),
      content: z.string(),
      toolCalls: z.array(lingWorkspaceModelToolCallSchema).optional(),
    })
    .strict(),
  z
    .object({
      role: z.literal("tool"),
      content: z.string(),
      toolCallId: nonEmptyString,
      toolName: nonEmptyString,
      isError: z.boolean().optional(),
    })
    .strict(),
]);
const lingWorkspaceModelToolSchema = z
  .object({
    name: nonEmptyString,
    description: z.string().optional(),
    inputSchema: z.record(z.string(), z.unknown()),
  })
  .strict();

export const lingWorkspaceGenerateTextParamsSchema = z
  .object({
    workspace: lingWorkspaceRefSchema,
    selection: modelSelectionSchema,
    prompt: nonEmptyString.optional(),
    messages: z.array(lingWorkspaceModelMessageSchema).min(1).optional(),
    tools: z.array(lingWorkspaceModelToolSchema).optional(),
    querySource: nonEmptyString,
    maxOutputTokens: z.number().int().positive().optional(),
    operationId: nonEmptyString.optional(),
  })
  .strict()
  .refine((value) => value.prompt !== undefined || value.messages !== undefined, {
    message: "prompt 或 messages 至少需要提供一个",
  });
export const lingWorkspaceGenerateTextResultSchema = z
  .object({
    text: z.string(),
    selection: modelSelectionSchema,
    toolCalls: z.array(lingWorkspaceModelToolCallSchema).optional(),
    // 可选以兼容仍在运行的旧 app-server；新 CLI 始终返回结构化结束原因。
    finishReason: z.string().optional(),
    usage: z
      .object({
        inputTokens: z.number().nonnegative().optional(),
        outputTokens: z.number().nonnegative().optional(),
        totalTokens: z.number().nonnegative().optional(),
        cacheReadTokens: z.number().nonnegative().optional(),
        cacheWriteTokens: z.number().nonnegative().optional(),
        reasoningTokens: z.number().nonnegative().optional(),
        serverToolUse: z
          .object({
            webSearchRequests: z.number().nonnegative().optional(),
            webFetchRequests: z.number().nonnegative().optional(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type LingWorkspaceGenerateTextParams = z.infer<typeof lingWorkspaceGenerateTextParamsSchema>;
export type LingWorkspaceModelMessage = z.infer<typeof lingWorkspaceModelMessageSchema>;
export type LingWorkspaceModelTool = z.infer<typeof lingWorkspaceModelToolSchema>;
export type LingWorkspaceGenerateTextResult = z.infer<typeof lingWorkspaceGenerateTextResultSchema>;
export const lingWorkspaceCancelGenerateTextParamsSchema = z
  .object({ operationId: nonEmptyString })
  .strict();
export const lingWorkspaceCancelGenerateTextResultSchema = z
  .object({ operationId: nonEmptyString, cancelled: z.boolean() })
  .strict();

export const lingProviderTestModelConnectivityParamsSchema = z
  .object({
    workspace: lingWorkspaceRefSchema,
    selection: modelSelectionSchema,
  })
  .strict();
export const lingProviderTestModelConnectivityResultSchema = z
  .object({ success: z.literal(true) })
  .strict();
export type LingProviderTestModelConnectivityParams = z.infer<
  typeof lingProviderTestModelConnectivityParamsSchema
>;
export type LingProviderTestModelConnectivityResult = z.infer<
  typeof lingProviderTestModelConnectivityResultSchema
>;

/**
 * Worker 从所属 Environment 的正式 Config Store 重建进程内 Provider Registry。
 * subscriptionAuthorizedProviderIds 只是已登录订阅供应商的 id。缺席表示沿用进程内上一份名单；
 * 空数组表示当前没有已登录订阅。令牌不走这条协议。
 */
export const lingProviderRefreshRegistryParamsSchema = z
  .object({
    reason: nonEmptyString,
    subscriptionAuthorizedProviderIds: z.array(nonEmptyString).max(128).optional(),
  })
  .strict();
export const lingProviderRefreshRegistryResultSchema = z
  .object({
    refreshed: z.literal(true),
  })
  .strict();
export type LingProviderRefreshRegistryParams = z.infer<
  typeof lingProviderRefreshRegistryParamsSchema
>;
export type LingProviderRefreshRegistryResult = z.infer<
  typeof lingProviderRefreshRegistryResultSchema
>;
export const lingInteractionPreferencesSchema = z
  .object({
    askUserQuestionAutoResolutionEnabled: z.boolean(),
  })
  .strict();
export type LingInteractionPreferences = z.infer<typeof lingInteractionPreferencesSchema>;

export const lingWorkspaceUpdateInteractionPreferencesParamsSchema = z
  .object({
    workspace: lingWorkspaceRefSchema,
    preferences: lingInteractionPreferencesSchema,
  })
  .strict();
export type LingWorkspaceUpdateInteractionPreferencesParams = z.infer<
  typeof lingWorkspaceUpdateInteractionPreferencesParamsSchema
>;

export const lingWorkspaceUpdateInteractionPreferencesResultSchema = z
  .object({
    workspace: lingWorkspaceRefSchema,
    askUserQuestionAutoResolutionEnabled: z.boolean(),
    snoozedInteractionCount: z.number().int().nonnegative(),
  })
  .strict();
export type LingWorkspaceUpdateInteractionPreferencesResult = z.infer<
  typeof lingWorkspaceUpdateInteractionPreferencesResultSchema
>;

export const lingModelIoPreferencesSchema = z
  .object({
    fullRetentionEnabled: z.boolean(),
  })
  .strict();
export type LingModelIoPreferences = z.infer<typeof lingModelIoPreferencesSchema>;

export const lingWorkspaceUpdateModelIoPreferencesParamsSchema = z
  .object({
    workspace: lingWorkspaceRefSchema,
    preferences: lingModelIoPreferencesSchema,
  })
  .strict();
export type LingWorkspaceUpdateModelIoPreferencesParams = z.infer<
  typeof lingWorkspaceUpdateModelIoPreferencesParamsSchema
>;

export const lingWorkspaceUpdateModelIoPreferencesResultSchema = z
  .object({
    workspace: lingWorkspaceRefSchema,
    fullRetentionEnabled: z.boolean(),
    updatedSessionCount: z.number().int().nonnegative(),
  })
  .strict();
export type LingWorkspaceUpdateModelIoPreferencesResult = z.infer<
  typeof lingWorkspaceUpdateModelIoPreferencesResultSchema
>;

export const lingPermissionRequestParamsSchema = z
  .object({
    requestId: nonEmptyString,
    sessionId: nonEmptyString,
    turnId: nonEmptyString.optional(),
    toolCallId: nonEmptyString,
    toolName: nonEmptyString,
    reason: z.string(),
    riskLevel: z.enum(["low", "medium", "high", "critical"]),
    input: z.unknown(),
    origin: lingInteractionRequestOriginSchema.optional(),
    options: z.array(lingPermissionOptionSchema).min(1),
  })
  .strict();
export type LingPermissionRequestParams = z.infer<typeof lingPermissionRequestParamsSchema>;

/** Agent 请求 app 枚举当前 workspace/session 可达且已完成握手的 browser backend。 */
export const lingBrowserListParamsSchema = z
  .object({
    requestId: nonEmptyString,
    sessionId: nonEmptyString,
    turnId: nonEmptyString.optional(),
    workspaceKey: nonEmptyString,
    workspacePath: nonEmptyString,
    workspaceIdentity: nonEmptyString.optional(),
    remoteSessionId: nonEmptyString.optional(),
    clientMode: browserClientModeSchema,
    sessionContext: browserSessionContextKindSchema,
  })
  .strict();
export type LingBrowserListParams = z.infer<typeof lingBrowserListParamsSchema>;

export const lingBrowserListResultSchema = browserBackendListResultSchema;
export type LingBrowserListResult = z.infer<typeof lingBrowserListResultSchema>;

/** Agent 把一条 browser-use 命令发送给 app 执行。 */
export const lingBrowserExecuteParamsSchema = z
  .object({
    controlScopeId: nonEmptyString.optional(),
    requestId: nonEmptyString,
    sessionId: nonEmptyString,
    turnId: nonEmptyString.optional(),
    browserId: nonEmptyString.optional(),
    browserGeneration: z.number().int().nonnegative().optional(),
    workspaceKey: nonEmptyString.optional(),
    workspacePath: nonEmptyString.optional(),
    workspaceIdentity: nonEmptyString.optional(),
    remoteSessionId: nonEmptyString.optional(),
    clientMode: browserClientModeSchema.optional(),
    sessionContext: browserSessionContextKindSchema.optional(),
    command: browserCommandSchema,
  })
  .strict();
export type LingBrowserExecuteParams = z.infer<typeof lingBrowserExecuteParamsSchema>;

// browser command result 是 app/agent 的同源协议结果；其中 duplicate_request_id 用于在真正维护
// pending/running 生命周期的边界拒绝 correlation key 冲突，不能依赖上游 UUID 概率保证。
export const lingBrowserExecuteResultSchema = browserCommandResultSchema;
export type LingBrowserExecuteResult = z.infer<typeof lingBrowserExecuteResultSchema>;

export const lingUserInputOptionSchema = z
  .object({
    value: nonEmptyString,
    label: nonEmptyString,
    description: z.string().optional(),
    preview: z.string().optional(),
  })
  .strict();
export const lingUserInputQuestionSchema = z
  .object({
    question: nonEmptyString,
    header: nonEmptyString,
    options: z.array(lingUserInputOptionSchema).min(1),
    multiSelect: z.boolean().optional(),
  })
  .strict();
export type LingUserInputQuestion = z.infer<typeof lingUserInputQuestionSchema>;

export const lingUserInputRequestParamsSchema = z
  .object({
    requestId: nonEmptyString,
    sessionId: nonEmptyString,
    turnId: nonEmptyString.optional(),
    toolCallId: nonEmptyString.optional(),
    toolName: nonEmptyString.optional(),
    prompt: z.string().optional(),
    questions: z.array(lingUserInputQuestionSchema).min(1).optional(),
    input: z.unknown().optional(),
    origin: lingInteractionRequestOriginSchema.optional(),
    schema: z.unknown().optional(),
  })
  .strict();
export type LingUserInputRequestParams = z.infer<typeof lingUserInputRequestParamsSchema>;

export const lingUserInputResponseSchema = z
  .object({
    action: z.enum(["accept", "decline", "cancel"]),
    content: jsonObjectSchema.optional(),
    reason: z.string().optional(),
  })
  .strict();
export type LingUserInputResponse = z.infer<typeof lingUserInputResponseSchema>;

export const lingProviderRuntimeHeadersRequestParamsSchema = z
  .object({
    requestId: nonEmptyString,
    sessionId: nonEmptyString,
    turnId: nonEmptyString.optional(),
    workspace: lingWorkspaceRefSchema,
    modelSelection: modelSelectionSchema,
    providerId: nonEmptyString,
  })
  .strict();
export type LingProviderRuntimeHeadersRequestParams = z.infer<
  typeof lingProviderRuntimeHeadersRequestParamsSchema
>;

/** 请求取消只作用于同 workspace/session 的这一轮凭据刷新。 */
export const lingProviderRuntimeHeadersCancelledSchema = z
  .object({
    requestId: nonEmptyString,
    sessionId: nonEmptyString,
    workspace: lingWorkspaceRefSchema,
  })
  .strict();
export type LingProviderRuntimeHeadersCancelled = z.infer<
  typeof lingProviderRuntimeHeadersCancelledSchema
>;

export const lingProviderRuntimeHeadersResponseSchema = z.discriminatedUnion("headersApplied", [
  z
    .object({
      headersApplied: z.literal(true),
      // 合并重接：成功必须携带当前请求的鉴权材料，不依赖旧 Registry 已被写入。
      requestAuth: z
        .object({
          apiKey: nonEmptyString.optional(),
          headers: z.record(nonEmptyString, nonEmptyString).optional(),
        })
        .strict(),
      errorMessage: nonEmptyString.optional(),
    })
    .strict(),
  z
    .object({
      headersApplied: z.literal(false),
      errorMessage: nonEmptyString.optional(),
    })
    .strict(),
]);
export type LingProviderRuntimeHeadersResponse = z.infer<
  typeof lingProviderRuntimeHeadersResponseSchema
>;

export const lingPluginUiSurfaceSchema = z
  .object({
    pluginId: nonEmptyString,
    pluginName: nonEmptyString,
    id: nonEmptyString.max(128),
    title: z.union([nonEmptyString, z.record(z.string(), z.string())]),
    icon: z.string().optional(),
    // 运行时 namespaced server 名（plugin:<name>:<server>），可直接用于 mcp/uiReadResource。
    server: nonEmptyString,
    resourceUri: nonEmptyString.max(2048),
    availability: z.literal("session"),
    placement: z.literal("composer").optional(),
  })
  .strict();
export type LingPluginUiSurface = z.infer<typeof lingPluginUiSurfaceSchema>;
export const lingPluginReferenceCatalogEntrySchema = z
  .object({
    // 仅 referenceCatalogWithCategory 返回；旧入口保持原结构。
    category: nonEmptyString.optional(),
    pluginId: nonEmptyString,
    name: nonEmptyString,
    marketplace: nonEmptyString,
    icon: z.string().optional(),
    // 商店 listing 的 display-only 本地化显示名投影（沿 icon 先例）：让 Picker 能按
    // 中文显示名搜索/展示；locale 解析复用 shared 的 plugin-display-name helper。
    displayName: z.string().optional(),
    displayNameI18n: z.record(z.string(), z.string()).optional(),
    // 仅供 Picker 展示，不进入能力身份或 model-only reminder。
    description: z.string().optional(),
    descriptionI18n: z.record(z.string(), z.string()).optional(),
    enabled: z.boolean(),
    // 非空 = 与其他 enabled Plugin 共享 manifest name 的 V1 fail closed 冲突：
    // Picker 禁选并展示原因，runtime 解析按 ambiguous 跳过。
    conflictingPluginIds: z.array(nonEmptyString),
    skillQualifiedNames: z.array(nonEmptyString),
    mcpServerNames: z.array(nonEmptyString),
    // 旧 Host 不投影该字段时按空数组兼容；只有新 Agent 会把它用于 reminder live 交集。
    subagentNames: z.array(nonEmptyString).default([]),
  })
  .strict();
export type LingPluginReferenceCatalogEntry = z.infer<typeof lingPluginReferenceCatalogEntrySchema>;

// ── Skill 对话引用 catalog──
// 新草稿读取 workspace 当前目录；已有 Session 读取 AgentRuntime 首次 context
// 初始化时冻结的发现结果。该协议只承载 Composer 的只读引用投影，不替代 Settings
// 的 Skill 管理接口，也不持久化 runtime 快照。
export const lingSkillReferenceCatalogEntrySchema = z
  .object({
    id: nonEmptyString,
    name: nonEmptyString,
    description: z.string(),
    path: nonEmptyString,
    scope: z.enum(["workspace", "user", "plugin"]),
    enabled: z.literal(true),
    pluginName: nonEmptyString.optional(),
    ownerScope: z.enum(["user", "workspace"]).optional(),
  })
  .strict();
export type LingSkillReferenceCatalogEntry = z.infer<typeof lingSkillReferenceCatalogEntrySchema>;

export const lingSkillsReferenceCatalogParamsSchema = z
  .object({
    workspace: lingWorkspaceRefSchema,
    // 带 sessionId 时必须命中该进程内的 resident Session；未知 Session fail closed，
    // 禁止回退到 workspace 当前目录而把新 Skill 泄漏进旧对话。
    sessionId: nonEmptyString.optional(),
  })
  .strict();
export type LingSkillsReferenceCatalogParams = z.infer<
  typeof lingSkillsReferenceCatalogParamsSchema
>;
export const lingSkillsReferenceCatalogResultSchema = z
  .object({
    authority: z.enum(["session", "workspace"]),
    skills: z.array(lingSkillReferenceCatalogEntrySchema),
    extensions: z.array(
      z.strictObject({
        source: nonEmptyString,
        scope: z.enum(["user", "project"]),
        commands: z.array(z.strictObject({ name: nonEmptyString, description: z.string() })),
        hooks: z.array(
          z.strictObject({ event: nonEmptyString, count: z.number().int().positive() }),
        ),
      }),
    ),
  })
  .strict();
export type LingSkillsReferenceCatalogResult = z.infer<
  typeof lingSkillsReferenceCatalogResultSchema
>;
export const lingAutomationScheduleRuleSchema = z
  .object({
    unit: z.enum(["minute", "hourly", "daily", "weekly", "monthly", "yearly"]),
    interval: z.number().int().positive(),
    hour: z.number().int().min(0).max(23),
    minute: z.number().int().min(0).max(59),
    anchorAt: z.number().int(),
    weekdays: z.array(z.number().int().min(0).max(6)).optional(),
    monthDays: z.array(z.number().int().min(1).max(31)).optional(),
    /** yearly 用：1-12 人类月份。缺省回退 anchorAt 的月份（兼容未写该字段的旧记录）。 */
    months: z.array(z.number().int().min(1).max(12)).optional(),
    monthlyMode: z.enum(["date", "weekday"]).optional(),
  })
  .strict();
export type LingAutomationScheduleRuleProtocol = z.infer<typeof lingAutomationScheduleRuleSchema>;

/** 会话侧长间隔周期 carrier 的 unit 枚举（与 scheduleRule.unit 同集）。 */
export const lingAutomationIntervalUnitSchema = z.enum([
  "minute",
  "hourly",
  "daily",
  "weekly",
  "monthly",
  "yearly",
]);

export const lingAutomationProtocolSchema = z
  .object({
    automationId: nonEmptyString,
    title: z.string(),
    cronExpr: nonEmptyString,
    prompt: nonEmptyString,
    modelSelection: modelSelectionSchema.optional(),
    mode: lingTaskModeSchema.optional(),
    targetTaskId: nonEmptyString.optional(),
    enabled: z.boolean(),
    lifecycleStatus: z.enum(["active", "completed", "failed", "paused"]),
    nextRunAt: timestampMsSchema.optional(),
    lastRunAt: timestampMsSchema.optional(),
    runCount: z.number().int().nonnegative(),
    recurring: z.boolean(),
    maxRuns: z.number().int().positive().optional(),
    // 自定义重复规则；缺省时调度回退到解析 cronExpr。会话卡片必须读到本字段才能展示
    // cron 无法表达的真实间隔（如每50小时、每40天，兼容 cronExpr 只是 0 * * * *）。
    scheduleRule: lingAutomationScheduleRuleSchema.optional(),
  })
  .strict();
export type LingAutomationProtocol = z.infer<typeof lingAutomationProtocolSchema>;

export const lingAutomationCreateParamsSchema = z
  .object({
    workspace: lingWorkspaceRefSchema.optional(),
    title: z.string().optional(),
    cronExpr: nonEmptyString,
    relativeDelayMinutes: z.number().int().positive().max(525_600).optional(),
    prompt: nonEmptyString,
    modelSelection: modelSelectionSchema.optional(),
    mode: lingTaskModeSchema.optional(),
    targetTaskId: nonEmptyString.optional(),
    botDeliveryTarget: lingAutomationBotDeliveryTargetSchema.optional(),
    recurring: z.boolean().optional(),
    maxRuns: z.number().int().positive().optional(),
    // 会话侧自定义重复 carrier：每 N 分钟/小时/天/周/月/年均通过此字段归一化为权威 scheduleRule，
    // cronExpr 仅作合法兼容展示。
    intervalUnit: lingAutomationIntervalUnitSchema.optional(),
    interval: z.number().int().min(1).max(200).optional(),
  })
  .strict()
  // intervalUnit 与 interval 必须配对提交（只传一个无法确定真实间隔）。
  .refine((input) => (input.intervalUnit === undefined) === (input.interval === undefined), {
    message: "intervalUnit and interval must be set together",
    path: ["interval"],
  })
  // 周期 carrier 与一次性相对延迟语义冲突，禁止同传。
  .refine((input) => input.intervalUnit === undefined || input.relativeDelayMinutes === undefined, {
    message: "intervalUnit cannot combine with a relative delayMinutes",
    path: ["intervalUnit"],
  })
  .refine((input) => input.intervalUnit === undefined || input.recurring !== false, {
    message: "intervalUnit is a recurring carrier and cannot combine with recurring=false",
    path: ["recurring"],
  })
  .refine((input) => input.intervalUnit === undefined || input.maxRuns === undefined, {
    message: "intervalUnit is a recurring carrier and cannot combine with maxRuns",
    path: ["maxRuns"],
  });
export type LingAutomationCreateProtocolParams = z.infer<typeof lingAutomationCreateParamsSchema>;

export const lingAutomationCreateResultSchema = z
  .object({ automation: lingAutomationProtocolSchema })
  .strict();
export type LingAutomationCreateProtocolResult = z.infer<typeof lingAutomationCreateResultSchema>;

export const lingAutomationUpdateParamsSchema = z
  .object({
    workspace: lingWorkspaceRefSchema.optional(),
    automationId: nonEmptyString,
    title: nonEmptyString.optional(),
    cronExpr: nonEmptyString.optional(),
    prompt: nonEmptyString.optional(),
    recurring: z.boolean().optional(),
    maxRuns: z.number().int().positive().nullable().optional(),
    // 会话侧自定义重复 carrier（同 create 侧语义）。
    intervalUnit: lingAutomationIntervalUnitSchema.optional(),
    interval: z.number().int().min(1).max(200).optional(),
  })
  .strict()
  .refine(
    (input) =>
      input.title !== undefined ||
      input.cronExpr !== undefined ||
      input.prompt !== undefined ||
      input.recurring !== undefined ||
      input.maxRuns !== undefined ||
      input.intervalUnit !== undefined,
    { message: "automation update requires at least one field" },
  )
  .refine((input) => input.maxRuns !== null || input.recurring === true, {
    message: "clearing maxRuns requires recurring=true",
    path: ["maxRuns"],
  })
  .refine((input) => input.recurring !== true || typeof input.maxRuns !== "number", {
    message: "recurring=true cannot be combined with a numeric maxRuns",
    path: ["maxRuns"],
  })
  // intervalUnit 与 interval 必须配对提交（同 create 侧语义）。
  .refine((input) => (input.intervalUnit === undefined) === (input.interval === undefined), {
    message: "intervalUnit and interval must be set together",
    path: ["interval"],
  })
  .refine((input) => input.intervalUnit === undefined || input.recurring !== false, {
    message: "intervalUnit is a recurring carrier and cannot combine with recurring=false",
    path: ["recurring"],
  })
  .refine(
    (input) =>
      input.intervalUnit === undefined ||
      input.maxRuns === undefined ||
      (input.maxRuns === null && input.recurring === true),
    {
      message:
        "intervalUnit is a recurring carrier and only allows maxRuns=null with recurring=true",
      path: ["maxRuns"],
    },
  );
export type LingAutomationUpdateProtocolParams = z.infer<typeof lingAutomationUpdateParamsSchema>;
export const lingAutomationUpdateResultSchema = z
  .object({ automation: lingAutomationProtocolSchema })
  .strict();
export type LingAutomationUpdateProtocolResult = z.infer<typeof lingAutomationUpdateResultSchema>;

export const lingAutomationListParamsSchema = z
  .object({ workspace: lingWorkspaceRefSchema.optional() })
  .strict();
export type LingAutomationListProtocolParams = z.infer<typeof lingAutomationListParamsSchema>;
export const lingAutomationListResultSchema = z
  .object({ automations: z.array(lingAutomationProtocolSchema) })
  .strict();
export type LingAutomationListProtocolResult = z.infer<typeof lingAutomationListResultSchema>;

export const lingAutomationCheckTaskBindingParamsSchema = z
  .object({ workspace: lingWorkspaceRefSchema.optional(), targetTaskId: nonEmptyString })
  .strict();
export type LingAutomationCheckTaskBindingProtocolParams = z.infer<
  typeof lingAutomationCheckTaskBindingParamsSchema
>;
export const lingAutomationCheckTaskBindingResultSchema = z.object({ bound: z.boolean() }).strict();
export type LingAutomationCheckTaskBindingProtocolResult = z.infer<
  typeof lingAutomationCheckTaskBindingResultSchema
>;

export const lingAutomationDeleteParamsSchema = z
  .object({ workspace: lingWorkspaceRefSchema.optional(), automationId: nonEmptyString })
  .strict();
export type LingAutomationDeleteProtocolParams = z.infer<typeof lingAutomationDeleteParamsSchema>;
export const lingAutomationDeleteResultSchema = z.object({ deleted: z.boolean() }).strict();
export type LingAutomationDeleteProtocolResult = z.infer<typeof lingAutomationDeleteResultSchema>;

// 执行轮自暂停（CronPauseSelf）：automationId 来自 CLI loop state，Host 只在当前 workspace
// 内做条件暂停（active 且 enabled 才转 paused）并回报是否生效。
export const lingAutomationPauseParamsSchema = z
  .object({ workspace: lingWorkspaceRefSchema.optional(), automationId: nonEmptyString })
  .strict();
export type LingAutomationPauseProtocolParams = z.infer<typeof lingAutomationPauseParamsSchema>;
export const lingAutomationPauseResultSchema = z.object({ paused: z.boolean() }).strict();
export type LingAutomationPauseProtocolResult = z.infer<typeof lingAutomationPauseResultSchema>;

// Session 运行实例生命周期；不同于 session/stop（停止生成）。
export const sessionLifecycleParamsSchema = z.object({ sessionId: z.string().min(1) }).strict();
export const sessionLifecycleActivationParamsSchema = sessionLifecycleParamsSchema.extend({
  workspace: lingWorkspaceRefSchema.optional(),
});
export const sessionLifecycleStateSchema = z.enum([
  "unloaded",
  "starting",
  "ready",
  "stopping",
  "faulted",
]);
export const sessionLifecycleOperationSchema = z.enum(["ensureReady", "stop", "restart"]);
export const sessionLifecycleFailureSchema = z
  .object({
    operation: sessionLifecycleOperationSchema,
    code: z.string(),
    message: z.string(),
  })
  .strict();
export const sessionLifecycleSnapshotSchema = z
  .object({
    sessionId: z.string().min(1),
    state: sessionLifecycleStateSchema,
    generation: z.number().int().nonnegative().default(0),
    revision: z.number().int().nonnegative().default(0),
    lastError: sessionLifecycleFailureSchema.nullable(),
  })
  .strict();
export const sessionLifecycleResultSchema = z.object({ completed: z.literal(true) }).strict();
export type SessionLifecycleState = z.infer<typeof sessionLifecycleStateSchema>;
export type SessionLifecycleOperation = z.infer<typeof sessionLifecycleOperationSchema>;
export type SessionLifecycleFailure = z.infer<typeof sessionLifecycleFailureSchema>;
export type SessionLifecycleSnapshot = z.infer<typeof sessionLifecycleSnapshotSchema>;

export const lingProtocolMethods = {
  appControlStartWorkspace: appControlProtocol.startWorkspace.method,
  appControlWorkspaceStatus: appControlProtocol.workspaceStatus.method,
  appControlListProjects: appControlProtocol.listProjects.method,
  appControlListSessions: appControlProtocol.listSessions.method,
  appControlReadSession: appControlProtocol.readSession.method,
  appControlCreateSession: appControlProtocol.createSession.method,
  appControlForkSession: appControlProtocol.forkSession.method,
  appControlSendToSession: appControlProtocol.sendToSession.method,
  appControlWaitSessions: appControlProtocol.waitSessions.method,
  appControlInterruptSession: appControlProtocol.interruptSession.method,
  appControlRenameSession: appControlProtocol.renameSession.method,
  appControlOpenSession: appControlProtocol.openSession.method,
  appControlSetSessionArchived: appControlProtocol.setSessionArchived.method,
  appControlSetSessionPinned: appControlProtocol.setSessionPinned.method,
  appControlCancel: appControlCancelMethod,
  sessionLifecycleChanged: "session/lifecycle/changed",
  sessionLifecycleGetState: "session/lifecycle/getState",
  sessionLifecycleEnsureReady: "session/lifecycle/ensureReady",
  sessionLifecycleStop: "session/lifecycle/stop",
  sessionLifecycleRestart: "session/lifecycle/restart",
  runtimeCapabilities: "runtime/capabilities",
  computerUseOperationEvent: "computer-use/operation-event",
  sessionCreate: "session/create",
  sessionResume: "session/resume",
  sessionList: "session/list",
  sessionSubagents: "session/subagents",
  sessionRequestRuntimePreferences: "session/requestRuntimePreferences",
  subagentsReadRuntimeConfig: "subagents/readRuntimeConfig",
  sessionReadReplyLanguage: "session/readReplyLanguage",
  sessionRead: "session/read",
  sessionMessages: "session/messages",
  sessionEvents: "session/events",
  sessionDebug: "session/debug",
  sessionSubscribe: "session/subscribe",
  // @deprecated（部分）：send 主路径已收敛 v4 sendText；仅剩 adapter 附件
  // 回退分支消费（v4 attachmentRef 上传/寄存命令面未建模），待附件命令面落地后移除。
  sessionSend: "session/send",
  // @deprecated：host 客户端方法已删（stop 已收敛 v4 stop 命令）。
  // wire case 留兼容（transport bypass 名单仍引用），随旧词整体删除时一并移除。
  sessionStop: "session/stop",
  // @deprecated：host 客户端方法已删（已收敛 v4 cancelBackgroundWork 命令）。
  // wire case 留兼容，随旧词整体删除时一并移除。
  sessionCancelBackgroundTask: "session/cancelBackgroundTask",
  // @deprecated：host 客户端方法已删（v4 forkAssistant 原生 handler 经
  // forkSessionAtMessage 钩子直调 server-operations.forkSession op）。wire case 与
  // fork params/result schema 保留＝op 存活面；fork record 归 v4 原生重写。
  sessionFork: "session/fork",
  sessionCompact: "session/compact",
  sessionGoal: "session/goal",
  sessionClose: "session/close",
  sessionReleaseUnderDirectory: "session/releaseUnderDirectory",
  // setModel 仍被 lingSessionService 的 desktop 旧链路消费；replayable
  // switchModelConfig 已直接由目标 Environment Registry 解析 Selection。
  sessionSetModel: "session/setModel",
  // replayable facade 的思考深度/模式已收敛 v4 switchModelConfig/
  // switchCollaborationMode；剩余消费 = lingSessionService（desktop 旧链路，随
  // 桌面 v4 UI 收口清零）与 setMode 的 auto 值残留（v4 值域刻意排除 auto）。
  sessionSetThoughtLevel: "session/setThoughtLevel",
  sessionSetMode: "session/setMode",
  workspaceReadPresentation: "workspace/readPresentation",
  providerRefreshRegistry: "provider/refreshRegistry",
  workspaceUpdateInteractionPreferences: "workspace/updateInteractionPreferences",
  workspaceUpdateModelIoPreferences: "workspace/updateModelIoPreferences",
  // LLM 执行面在 CLI，直连不可行；消费仅 services 内部
  // （commit message），待 v4 workspace 查询/命令面覆盖后移除。
  workspaceGenerateText: "workspace/generateText",
  workspaceCancelGenerateText: "workspace/cancelGenerateText",
  providerTestModelConnectivity: "provider/testModelConnectivity",
  mcpReadResource: "mcp/readResource",
  mcpUiOpenInstance: "mcp/uiOpenInstance",
  mcpUiCloseInstance: "mcp/uiCloseInstance",
  mcpUiValidateInstance: "mcp/uiValidateInstance",
  mcpUiSampling: "mcp/uiSampling",
  mcpUiCancelSampling: "mcp/uiCancelSampling",
  mcpUiCallTool: "mcp/uiCallTool",
  mcpUiCancelCall: "mcp/uiCancelCall",
  mcpUiReadResource: "mcp/uiReadResource",
  mcpUiListResources: "mcp/uiListResources",
  mcpUiListResourceTemplates: "mcp/uiListResourceTemplates",
  mcpUiSubscribeResource: "mcp/uiSubscribeResource",
  mcpUiUnsubscribeResource: "mcp/uiUnsubscribeResource",
  // App-Provided Tools：页面工具登记 / 注销，与模型调用的认领 / 回传（信箱投递走 v4 live 增量）。
  mcpUiRegisterAppTools: "mcp/uiRegisterAppTools",
  mcpUiUnregisterAppTools: "mcp/uiUnregisterAppTools",
  mcpUiClaimAppToolCall: "mcp/uiClaimAppToolCall",
  mcpUiResolveAppToolCall: "mcp/uiResolveAppToolCall",
  skillsReferenceCatalog: "skills/referenceCatalog",
  automationCreate: "automation/create",
  topicResourceRead: "topic/resource/read",
  channelReply: "bot/channel/reply",
  topicResourceCancel: "topic/resource/cancel",
  automationUpdate: "automation/update",
  automationCheckTaskBinding: "automation/checkTaskBinding",
  automationList: "automation/list",
  automationDelete: "automation/delete",
  automationPause: "automation/pause",
  // @deprecated：host 消费已清零（lingAgentService 改走 v4/usage/stats）。
  // 仅剩 CLI server 的 wire 兼容 case；随旧词整体删除时一并移除。
  usageStats: "usage/stats",
  // Ling Protocol 对 agent 只暴露 session-first 方法；task 是 UI 投影概念，不能泄露进协议方法名。
  // @deprecated：host 已改走 v4/conversation/usage；后续与 usage/stats 一并移除。
  sessionUsage: "session/usage",
  processNetworkCapture: "process/networkCapture",
  interactionRequestPermission: "interaction/requestPermission",
  interactionRequestUserInput: "interaction/requestUserInput",
  interactionRequestProviderRuntimeHeaders: "interaction/requestProviderRuntimeHeaders",
  interactionRequestCredentialCipher: "interaction/requestCredentialCipher",
  // browser-use 反向请求由 agent 发起，host 转给 main 中的 CDP executor。
  interactionBrowserList: "interaction/browserList",
  interactionBrowserExecute: "interaction/browserExecute",
  // 客户端模型中继：远端 Pi 将模型推理反向交给已连接客户端执行，凭据不离开客户端。
  sessionSyncModelRelayCatalog: "session/syncModelRelayCatalog",
  interactionModelStreamStart: "interaction/modelStreamStart",
  interactionModelStreamEvent: "interaction/modelStreamEvent",
} as const;

export type LingProtocolMethod = (typeof lingProtocolMethods)[keyof typeof lingProtocolMethods];

export const lingProtocolEmptyResultSchema = z.object({}).strict();

// 最新 V4 主链已不再依赖旧版全量方法表；这里仅保留仍被兼容测试和 browser broker
// 消费的最小契约集合，避免重新引入已移除的 legacy 方法。
export const lingProtocolSessionMethodContracts = {
  [lingProtocolMethods.mcpUiOpenInstance]: {
    params: lingMcpUiOpenInstanceParamsSchema,
    result: lingMcpUiOpenInstanceResultSchema,
  },
  [lingProtocolMethods.mcpUiCloseInstance]: {
    params: lingMcpUiCloseInstanceParamsSchema,
    result: lingMcpUiCloseInstanceResultSchema,
  },
  [lingProtocolMethods.mcpUiValidateInstance]: {
    params: lingMcpUiCloseInstanceParamsSchema,
    result: lingMcpUiResourceSubscriptionResultSchema,
  },
  [lingProtocolMethods.mcpReadResource]: {
    params: lingMcpReadResourceParamsSchema,
    result: lingMcpReadResourceResultSchema,
  },
  [lingProtocolMethods.mcpUiSampling]: {
    params: lingMcpUiSamplingParamsSchema,
    result: lingMcpUiSamplingResultSchema,
  },
  [lingProtocolMethods.mcpUiCancelSampling]: {
    params: lingMcpUiCancelSamplingParamsSchema,
    result: lingMcpUiCancelCallResultSchema,
  },
  [lingProtocolMethods.mcpUiCallTool]: {
    params: lingMcpUiCallToolParamsSchema,
    result: lingMcpUiCallToolResultSchema,
  },
  [lingProtocolMethods.mcpUiCancelCall]: {
    params: lingMcpUiCancelCallParamsSchema,
    result: lingMcpUiCancelCallResultSchema,
  },
  [lingProtocolMethods.mcpUiReadResource]: {
    params: lingMcpUiReadResourceParamsSchema,
    result: lingMcpUiReadResourceResultSchema,
  },
  [lingProtocolMethods.mcpUiListResources]: {
    params: lingMcpUiListResourcesParamsSchema,
    result: lingMcpUiListResourcesResultSchema,
  },
  [lingProtocolMethods.mcpUiListResourceTemplates]: {
    params: lingMcpUiListResourcesParamsSchema,
    result: lingMcpUiListResourceTemplatesResultSchema,
  },
  [lingProtocolMethods.mcpUiSubscribeResource]: {
    params: lingMcpUiResourceSubscriptionParamsSchema,
    result: lingMcpUiResourceSubscriptionResultSchema,
  },
  [lingProtocolMethods.mcpUiUnsubscribeResource]: {
    params: lingMcpUiResourceSubscriptionParamsSchema,
    result: lingMcpUiResourceSubscriptionResultSchema,
  },
  [lingProtocolMethods.mcpUiRegisterAppTools]: {
    params: lingMcpUiRegisterAppToolsParamsSchema,
    result: lingMcpUiRegisterAppToolsResultSchema,
  },
  [lingProtocolMethods.mcpUiUnregisterAppTools]: {
    params: lingMcpUiUnregisterAppToolsParamsSchema,
    result: lingMcpUiUnregisterAppToolsResultSchema,
  },
  [lingProtocolMethods.mcpUiClaimAppToolCall]: {
    params: lingMcpUiClaimAppToolCallParamsSchema,
    result: lingMcpUiAppToolAcceptedResultSchema,
  },
  [lingProtocolMethods.mcpUiResolveAppToolCall]: {
    params: lingMcpUiResolveAppToolCallParamsSchema,
    result: lingMcpUiAppToolAcceptedResultSchema,
  },
  [lingProtocolMethods.interactionBrowserList]: {
    params: lingBrowserListParamsSchema,
    result: lingBrowserListResultSchema,
  },
  [lingProtocolMethods.interactionBrowserExecute]: {
    params: lingBrowserExecuteParamsSchema,
    result: lingBrowserExecuteResultSchema,
  },
} as const satisfies Partial<
  Record<LingProtocolMethod, { params: z.ZodTypeAny; result: z.ZodTypeAny }>
>;

export type LingProtocolSessionMethodContract =
  (typeof lingProtocolSessionMethodContracts)[keyof typeof lingProtocolSessionMethodContracts];

// 启动入口的独立存储命令与严格结果 schema，和 CLI 共用一份契约。
export {
  STORAGE_MIGRATION_COMMAND,
  storageMigrationReportSchema,
} from "../sqlite-migrations/contract.js";

/** 仅存储准备子进程的私有控制帧，原始路径不进入业务事件。 */
export const lingStoragePreparationFrameSchema = z.discriminatedUnion("method", [
  z
    .object({
      method: z.literal("startup/storagePath"),
      params: z.object({ path: z.string().min(1).max(32768) }).strict(),
    })
    .strict(),
  z
    .object({ method: z.literal("startup/storagePrepared"), params: z.object({}).strict() })
    .strict(),
  z
    .object({ method: z.literal("startup/storageState"), params: lingStorageStartupStateSchema })
    .strict(),
]);
export const lingStoragePathReadySchema = z
  .object({ method: z.literal("startup/storagePathReady"), reuse: z.boolean().optional() })
  .strict();

// 群来源由可信 Host 注入，V4 命令与持久化输入使用相同运行时校验。
export {
  botIdentitySchema,
  botTopicInputMessageSchema,
  botGroupInputSourceSchema,
  type BotGroupInputSource,
} from "../bots.js";
export {
  botTopicContextSchema,
  botTopicMessageSchema,
  type BotTopicHistoryBatch,
  type BotTopicMessage,
} from "../bots.js";
