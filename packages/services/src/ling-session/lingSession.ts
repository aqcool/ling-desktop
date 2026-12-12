import { ServiceChannels } from "@ling/shared";
import type {
  TraceId,
  LingAgentMcpServer,
  LingDeliveryKind,
  LingMessageWithParts,
  ModelSelection,
  LingPermissionRequestParams,
  LingProviderRuntimeHeadersRequestParams,
  LingUserInputRequestParams,
  LingUserInputResponse,
  LingSessionInfo,
  LingSessionImportHistory,
  LingSessionEvent,
  LingSessionMode,
  LingSessionPersistence,
  LingSessionStateSnapshot,
  LingStateUpdatedNotification,
  LingWorkspacePresentation,
} from "@ling/shared";
import { createServiceDescriptor } from "#src/descriptors.js";
import type { ProviderRuntimeHeadersUiResponse } from "#src/ling-agent/lingAgent.js";

export interface LingSessionWorkspaceTarget {
  workspacePath: string;
  workspaceIdentity?: string;
  remoteSessionId?: string;
}

export type LingSessionReadWorkspacePresentationParams = LingSessionWorkspaceTarget;

export interface LingTaskTarget extends LingSessionWorkspaceTarget {
  sessionId: string;
}

export interface LingSessionCreateParams extends LingSessionWorkspaceTarget {
  /** 仅导入事务使用的预分配 ID；普通新会话继续由 Agent 分配。 */
  sessionId?: string;
  sessionTraceId?: TraceId;
  parentSessionId?: string;
  mode?: LingSessionMode;
  model?: ModelSelection;
  persistence?: LingSessionPersistence;
  thoughtLevel?: string;
  mcpServers?: LingAgentMcpServer[];
  importedHistory?: LingSessionImportHistory;
}

export interface LingSessionResumeParams extends LingTaskTarget {
  model?: ModelSelection;
  thoughtLevel?: string;
  mcpServers?: LingAgentMcpServer[];
  /**
   * 默认广播 resume 得到的历史快照，并让 shadow 订阅请求初始 snapshot。
   * 续聊发送前的 runtime 预恢复会关闭它，避免旧终态快照覆盖本地已开始的新输入运行态。
   */
  broadcastSnapshot?: boolean;
}

export interface LingSessionListParams extends LingSessionWorkspaceTarget {
  limit?: number;
}

export interface LingSessionReadParams extends LingTaskTarget {
  deliveryKind?: LingDeliveryKind;
  messageLimit?: number;
  afterSeq?: number;
}

export interface LingSessionMessagesParams extends LingTaskTarget {
  afterMessageId?: string;
  limit?: number;
}

export interface LingSessionEventsParams extends LingTaskTarget {
  afterSeq?: number;
  limit?: number;
}

export interface LingSessionSetModelParams extends LingTaskTarget {
  model: ModelSelection;
  expectedRevision?: number;
  persistAsWorkspaceLastUsed?: boolean;
}

export interface LingSessionSetThoughtLevelParams extends LingTaskTarget {
  thoughtLevel?: string;
  expectedRevision?: number;
  persistAsWorkspaceLastUsed?: boolean;
}

export interface LingSessionSetModeParams extends LingTaskTarget {
  mode: LingSessionMode;
  expectedRevision?: number;
}

export interface LingSessionRespondProviderRuntimeHeadersParams extends LingTaskTarget {
  requestId: string;
  response: ProviderRuntimeHeadersUiResponse;
}

export interface LingSessionSubscribeParams extends LingTaskTarget {
  deliveryKind: LingDeliveryKind;
  afterSeq?: number;
  includeSnapshot?: boolean;
  eventCoalescing?: {
    mode: "background-summary";
    intervalMs?: number;
  };
}

export type LingSessionServiceEvent =
  | { type: "session.event"; event: LingSessionEvent }
  | { type: "state.updated"; notification: LingStateUpdatedNotification }
  | { type: "permission.request"; request: LingPermissionRequestParams }
  | { type: "userInput.request"; request: LingUserInputRequestParams }
  | {
      type: "userInput.response";
      requestId: string;
      response: LingUserInputResponse;
    }
  | { type: "providerRuntimeHeaders.request"; request: LingProviderRuntimeHeadersRequestParams }
  | { type: "snapshot"; snapshot: LingSessionStateSnapshot };

export interface LingSessionInitializeResult {
  available: boolean;
  workspaceKey: string;
  protocolName?: string;
  protocolVersion?: number;
  transportKind?: "stdio" | "websocket";
  reason?: string;
  reasonCode?: "provider_not_ready";
}

export interface LingSessionWorkspaceRuntimeIdentity {
  generation: number;
  identity: string;
  processId?: number;
  workspaceKey: string;
}

export interface ILingSessionService {
  initializeWorkspace(params: LingSessionWorkspaceTarget): Promise<LingSessionInitializeResult>;
  getWorkspaceRuntimeIdentity(
    params: LingSessionWorkspaceTarget,
  ): Promise<LingSessionWorkspaceRuntimeIdentity>;
  readWorkspacePresentation(
    params: LingSessionReadWorkspacePresentationParams,
  ): Promise<LingWorkspacePresentation>;
  createSession(params: LingSessionCreateParams): Promise<LingSessionStateSnapshot>;
  resumeSession(params: LingSessionResumeParams): Promise<LingSessionStateSnapshot>;
  listSessions(params: LingSessionListParams): Promise<LingSessionInfo[]>;
  readSession(params: LingSessionReadParams): Promise<LingSessionStateSnapshot>;
  readSessionMessages(params: LingSessionMessagesParams): Promise<LingMessageWithParts[]>;
  readSessionEvents(params: LingSessionEventsParams): Promise<LingSessionEvent[]>;
  promoteDeferredDraftSession(params: LingTaskTarget): Promise<void>;
  closeSession(params: LingTaskTarget): Promise<void>;
  closeDeferredDraftSession(params: LingTaskTarget): Promise<boolean>;
  setModel(params: LingSessionSetModelParams): Promise<LingSessionStateSnapshot>;
  setThoughtLevel(params: LingSessionSetThoughtLevelParams): Promise<LingSessionStateSnapshot>;
  setMode(params: LingSessionSetModeParams): Promise<LingSessionStateSnapshot>;
  respondProviderRuntimeHeaders(
    params: LingSessionRespondProviderRuntimeHeadersParams,
  ): Promise<void>;
  // M5 删波次 2：onDynamicSessionEvent（旧 session/subscribe 词表的 renderer 订阅面）
  // 已删除——v4 UI 走 agentService 的 conversation/sessions-index 帧通道，
  // 该方法在 renderer 侧已无任何调用者（grep packages/ui apps/desktop 为零）。
}

export const ILingSessionService = createServiceDescriptor<ILingSessionService>(
  ServiceChannels.LingSession,
);
