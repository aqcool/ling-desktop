import {
  sessionLifecycleActivationParamsSchema,
  sessionLifecycleParamsSchema,
  sessionLifecycleSnapshotSchema,
} from "@ling/shared";
import { querySessionDebug } from "./session-debug.js";
import { getConversationContextComposition } from "./context-composition/index.js";
import {
  lingProtocolMethods,
  lingRuntimeCapabilitiesParamsSchema,
  lingWorkspaceCancelGenerateTextParamsSchema,
  modelRelaySyncCatalogParamsSchema,
} from "@ling/shared";
import {
  V4_METHODS,
  V4_NOTIFICATIONS,
  parseSessionsIndexTopic,
  parseWorkspaceConfigTopic,
} from "@ling/shared/ling-protocol-v4";
import type {
  LingProtocolNotification,
  LingProtocolRequest,
  LingProtocolRequestId,
} from "@ling/shared";
import {
  cancelBackgroundTask,
  closeSession,
  releaseSessionsUnderDirectory,
  compactSession,
  createSession,
  forkSession,
  generateWorkspaceText,
  goalSession,
  getTaskTokenUsage,
  getUsageStats,
  listSessions,
  listSessionSubagents,
  readEvents,
  readMessages,
  readSession,
  resumeSession,
  sendPrompt,
  setMode,
  setModel,
  setThoughtLevel,
  stopSession,
  subscribeSession,
} from "./server-operations.js";
import { ConversationInputPredictionHandler } from "./input-prediction-handler.js";
import {
  readWorkspacePresentation,
  testProviderModelConnectivity,
} from "./workspace-model-runtime.js";
import { getSkillReferenceCatalog } from "./skill-reference-catalog.js";
import { updateInteractionPreferences } from "./interaction-preferences.js";
import { refreshProviderRegistry } from "./provider-registry.js";
import { updateModelIoPreferences } from "./model-io-preferences.js";

import { getSessionLifecycle } from "./session-residency.js";
import {
  measureSessionData,
  purgeSessionData,
  previewSessionDeletion,
  previewSessionDeletions,
  executeSessionDeletion,
} from "./session-data/index.js";
import {
  ProtocolRequestError,
  parseParams,
  type LingProtocolAgentServerContext,
} from "./server-types.js";

export type LingProtocolOutboundMessage = LingProtocolNotification | LingProtocolRequest;

function getOperationId(params: unknown): string | undefined {
  if (!params || typeof params !== "object") return undefined;
  const operationId = (params as { operationId?: unknown }).operationId;
  return typeof operationId === "string" && operationId.trim().length > 0
    ? operationId.trim()
    : undefined;
}

export interface LingProtocolPostResponseBatch {
  readonly messages: readonly LingProtocolOutboundMessage[];
  commit(): boolean;
}

export class RequestDispatcher {
  constructor(
    private readonly context: LingProtocolAgentServerContext,
    private readonly inputPrediction: ConversationInputPredictionHandler,
    private readonly postResponseOutbox: Map<LingProtocolRequestId, LingProtocolPostResponseBatch>,
    private readonly workspaceGenerateTextControllers: Map<string, AbortController>,
  ) {}
  async dispatchRequest(request: LingProtocolRequest) {
    switch (request.method) {
      // ── v4 conversation 通道（竖切，与旧 session/* 并存）──
      case V4_METHODS.connectionFlow: {
        this.requireV4Gateway().setConnectionFlowState(request.params);
        return {};
      }
      case V4_METHODS.conversationSubscribe: {
        // 同一 subscribe 方法按 topic 前缀分派：
        // sessions-index/* → 列表订阅；workspace-config/* → 配置目录订阅；否则 conversation。
        const gateway = this.requireV4Gateway();
        const topic = (request.params as { topic?: unknown } | null)?.topic;
        let dispatch;
        if (typeof topic === "string" && parseSessionsIndexTopic(topic) !== null) {
          dispatch = await gateway.subscribeSessionsIndexReserved(request.params);
        } else if (typeof topic === "string" && parseWorkspaceConfigTopic(topic) !== null) {
          dispatch = await gateway.subscribeWorkspaceConfigReserved(request.params);
        } else {
          dispatch = await gateway.subscribeReserved(request.params);
        }
        if (dispatch.initialWires.length > 0) {
          this.postResponseOutbox.set(request.id, {
            messages: dispatch.initialWires.map((wire) => ({
              method: V4_NOTIFICATIONS.conversationFrame,
              params: wire,
            })),
            commit: dispatch.commit,
          });
        }
        return { ack: dispatch.ack };
      }
      case V4_METHODS.conversationResync: {
        // same-sub recovery 与 subscribe 共用确定性 post-response outbox；公共
        // response 仍 strict ACK-only，physical recovery 只能在 ACK line 后发送。
        const dispatch = this.requireV4Gateway().resyncReserved(request.params);
        if (dispatch.initialWires.length > 0) {
          this.postResponseOutbox.set(request.id, {
            messages: dispatch.initialWires.map((wire) => ({
              method: V4_NOTIFICATIONS.conversationFrame,
              params: wire,
            })),
            commit: dispatch.commit,
          });
        }
        return { ack: dispatch.ack };
      }
      case V4_METHODS.conversationUnsubscribe: {
        // topic + subscriptionId + connectionId 精确命中唯一 publisher；禁止按裸
        // subId 对 conversation/sessions-index/workspace-config 广撒网。
        this.requireV4Gateway().unsubscribe(request.params);
        return {};
      }
      // ── 行分页 query（独立分支，便于与帧分派改动合并）──
      case V4_METHODS.conversationRowsRange:
        return await this.requireV4Gateway().rowsRange(request.params);
      // 手机输入预测：只读、无状态；同会话新请求替代旧请求。
      case V4_METHODS.conversationInputPrediction:
        return await this.inputPrediction.handle(request.params);
      case V4_METHODS.conversationPlans:
        return await this.requireV4Gateway().plans(request.params);
      case V4_METHODS.backgroundBashOutput:
        return await this.requireV4Gateway().backgroundBashOutput(request.params);
      case V4_METHODS.conversationFileChanges:
        return await this.requireV4Gateway().fileChanges(request.params);
      case V4_METHODS.conversationFileRewindPreview:
        return await this.requireV4Gateway().fileRewindPreview(request.params);

      // 附件只能走小 RPC transaction，禁止 full-data attachment/put 单行。
      case V4_METHODS.attachmentBegin:
        return await this.requireV4Gateway().attachmentBegin(request.params);
      case V4_METHODS.attachmentChunk:
        return await this.requireV4Gateway().attachmentChunk(request.params);
      case V4_METHODS.attachmentCommit:
        return await this.requireV4Gateway().attachmentCommit(request.params);
      case V4_METHODS.attachmentAbort:
        await this.requireV4Gateway().attachmentAbort(request.params);
        return {};
      case V4_METHODS.attachmentRead:
        return await this.requireV4Gateway().attachmentRead(request.params);
      case V4_METHODS.conversationAttachmentRead:
        return await this.requireV4Gateway().conversationAttachmentRead(request.params);
      case V4_METHODS.conversationAttachmentStat:
        return await this.requireV4Gateway().conversationAttachmentStat(request.params);
      case V4_METHODS.attachmentPreviewSource:
        return await this.requireV4Gateway().attachmentPreviewSource(request.params);
      // ── usage query（additive）：与旧 usage/stats、session/usage 同一数据访问
      // 层（usage store 聚合），仅换 v4 名字空间——不经 v4Gateway（无会话投影依赖），
      // 也不经旧 op 分派（无桥）。旧 case 保留到旧词删除（老 host 版本兼容）。──
      case V4_METHODS.usageStats:
        return await getUsageStats(this.context, request.params);
      case V4_METHODS.conversationUsage:
        return await getTaskTokenUsage(this.context, request.params);
      case V4_METHODS.conversationContextComposition:
        return await getConversationContextComposition(this.context, request.params);
      // 项目数据彻底删除：不经 v4Gateway 会话投影，直接操作本进程的 store 与会话注册表。
      case V4_METHODS.sessionDeletionPreview:
        return previewSessionDeletion(this.context, request.params);
      case V4_METHODS.sessionDeletionPreviewBatch:
        return previewSessionDeletions(this.context, request.params);
      case V4_METHODS.sessionDeletionExecute:
        return executeSessionDeletion(this.context, request.params);
      case V4_METHODS.sessionDataMeasure:
        return await measureSessionData(this.context, request.params);
      case V4_METHODS.sessionDataPurge:
        return await purgeSessionData(this.context, request.params);
      case V4_METHODS.command:
        return this.requireV4Gateway().handleCommand(request.params);
      case V4_METHODS.commandsQuery:
        return this.requireV4Gateway().queryCommands(request.params);
      case V4_METHODS.sessionsIndexReconcile:
        return this.requireV4Gateway().reconcileSessions(request.params);
      case lingProtocolMethods.sessionCreate:
        return await createSession(this.context, request.params, request.trace);
      case lingProtocolMethods.sessionSyncModelRelayCatalog: {
        const { catalog } = parseParams(modelRelaySyncCatalogParamsSchema, request.params);
        await this.context.deps.setModelRelayCatalog?.(catalog);
        return { synced: true as const };
      }
      case lingProtocolMethods.sessionLifecycleGetState: {
        const { sessionId } = parseParams(sessionLifecycleParamsSchema, request.params);
        return sessionLifecycleSnapshotSchema.parse(
          await getSessionLifecycle(this.context).getState(sessionId),
        );
      }
      case lingProtocolMethods.sessionLifecycleStop: {
        const { sessionId } = parseParams(sessionLifecycleParamsSchema, request.params);
        await getSessionLifecycle(this.context).stop(sessionId);
        return { completed: true as const };
      }
      case lingProtocolMethods.sessionLifecycleEnsureReady:
      case lingProtocolMethods.sessionLifecycleRestart: {
        const { sessionId, workspace } = parseParams(
          sessionLifecycleActivationParamsSchema,
          request.params,
        );
        const lifecycle = getSessionLifecycle(this.context);
        if (request.method === lingProtocolMethods.sessionLifecycleEnsureReady)
          await lifecycle.ensureReady(sessionId, workspace);
        else await lifecycle.restart(sessionId, workspace);
        return { completed: true as const };
      }
      case lingProtocolMethods.sessionResume:
        return await resumeSession(this.context, request.params);
      case lingProtocolMethods.sessionList:
        return await listSessions(this.context, request.params);
      case lingProtocolMethods.sessionSubagents:
        return await listSessionSubagents(this.context, request.params);
      case lingProtocolMethods.sessionRead:
        return await readSession(this.context, request.params);
      case lingProtocolMethods.sessionMessages:
        return await readMessages(this.context, request.params);
      case lingProtocolMethods.sessionEvents:
        return await readEvents(this.context, request.params);
      case lingProtocolMethods.sessionSubscribe:
        return await subscribeSession(this.context, request.params);
      case lingProtocolMethods.sessionSend:
        return await sendPrompt(this.context, request.params);
      case lingProtocolMethods.sessionStop:
        return await stopSession(this.context, request.params);
      case lingProtocolMethods.sessionCancelBackgroundTask:
        return await cancelBackgroundTask(this.context, request.params);
      case lingProtocolMethods.sessionFork:
        return await forkSession(this.context, request.params);
      case lingProtocolMethods.sessionCompact:
        return await compactSession(this.context, request.params);
      case lingProtocolMethods.sessionGoal:
        return await goalSession(this.context, request.params);
      case lingProtocolMethods.sessionSetModel:
        return await setModel(this.context, request.params);
      case lingProtocolMethods.sessionSetThoughtLevel:
        return await setThoughtLevel(this.context, request.params);
      case lingProtocolMethods.sessionSetMode:
        return await setMode(this.context, request.params);
      case lingProtocolMethods.sessionClose:
        return await closeSession(this.context, request.params);
      case lingProtocolMethods.sessionReleaseUnderDirectory:
        return await releaseSessionsUnderDirectory(this.context, request.params);
      case lingProtocolMethods.workspaceReadPresentation:
        return await readWorkspacePresentation(this.context, request.params);
      case lingProtocolMethods.providerRefreshRegistry:
        return await refreshProviderRegistry(this.context, request.params);
      case lingProtocolMethods.workspaceUpdateInteractionPreferences:
        return await updateInteractionPreferences(this.context, request.params);
      case lingProtocolMethods.workspaceUpdateModelIoPreferences:
        return await updateModelIoPreferences(this.context, request.params);

      case lingProtocolMethods.workspaceGenerateText:
        return await this.withWorkspaceGenerateTextSignal(request, (signal) =>
          generateWorkspaceText(this.context, request.params, signal),
        );
      case lingProtocolMethods.workspaceCancelGenerateText:
        return this.cancelWorkspaceGenerateText(request.params);
      case lingProtocolMethods.providerTestModelConnectivity:
        return await testProviderModelConnectivity(this.context, request.params);
      case lingProtocolMethods.skillsReferenceCatalog:
        return await getSkillReferenceCatalog(this.context, request.params);

      case lingProtocolMethods.runtimeCapabilities: {
        const params = lingRuntimeCapabilitiesParamsSchema.parse(request.params ?? {});
        // 旧 Host 的严格 schema 不接收新增字段；先协商，再发布目录来源。
        this.context.sessionDirectorySourceEnabled ||=
          params.hostCapabilities?.sessionDirectorySource === true;
        this.context.sessionWorkspaceRoutingEnabled ||=
          params.hostCapabilities?.sessionWorkspaceRouting === true;
        return {
          sessionLifecycleWorkspace: true,
          sessionWorkspaceRouting: true,
          independentPlanState: true,
          historyFirst: true,
          sessionDirectorySource: true,
          residentRowsRange: true,
          genUiContext: true,
          // 会话 cwd 可与 workspace 不同（受管 worktree）：createSession.cwd / worktreeCreation、
          // forkAssistant.targetCwd、按 Host workspace key 冷恢复。旧 Host 的结果 schema 非 strict。
          worktreeCwd: true,
          // 认识 {kind:"extension"} 输入来源（sendText / createSession.firstInput）。旧 CLI 会拒绝或
          // 静默剥掉它，Host 据此决定能否代扩展发消息（docs/design/v2/conversation-input-source.md §7）。
          extensionInputSource: true,
          // 对话引用的 comment / agent 字段会进入模型输入（选区批注）；旧 CLI 会静默剥掉。
          conversationQuoteComment: true,
        };
      }
      case lingProtocolMethods.usageStats:
        return await getUsageStats(this.context, request.params);
      case lingProtocolMethods.sessionDebug:
        return querySessionDebug(this.context, request.params);
      case lingProtocolMethods.sessionUsage:
        return await getTaskTokenUsage(this.context, request.params);
      default:
        throw new ProtocolRequestError(-32601, `Method not found: ${request.method}`);
    }
  }

  private requireV4Gateway() {
    if (!this.context.v4Gateway) {
      throw new ProtocolRequestError(-32603, "v4 gateway is not initialized");
    }
    return this.context.v4Gateway;
  }

  private async withWorkspaceGenerateTextSignal<T>(
    request: LingProtocolRequest,
    run: (signal?: AbortSignal) => Promise<T>,
  ): Promise<T> {
    const operationId = getOperationId(request.params);
    if (!operationId) return await run();

    if (this.workspaceGenerateTextControllers.has(operationId)) {
      // 重复 operationId 会覆盖首个请求的 AbortController，导致首个请求失去取消能力。
      // 活跃 operationId 必须保持唯一；请求结束后 finally 会释放，之后才允许复用。
      throw new ProtocolRequestError(
        -32600,
        `Workspace generate operation is already active: ${operationId}`,
      );
    }

    const controller = new AbortController();
    this.workspaceGenerateTextControllers.set(operationId, controller);
    try {
      return await run(controller.signal);
    } finally {
      if (this.workspaceGenerateTextControllers.get(operationId) === controller) {
        this.workspaceGenerateTextControllers.delete(operationId);
      }
    }
  }

  private cancelWorkspaceGenerateText(rawParams: unknown) {
    const params = parseParams(lingWorkspaceCancelGenerateTextParamsSchema, rawParams);
    const controller = this.workspaceGenerateTextControllers.get(params.operationId);
    if (!controller) return { operationId: params.operationId, cancelled: false };
    controller.abort(new DOMException("Workspace model request cancelled", "AbortError"));
    this.workspaceGenerateTextControllers.delete(params.operationId);
    return { operationId: params.operationId, cancelled: true };
  }
}
