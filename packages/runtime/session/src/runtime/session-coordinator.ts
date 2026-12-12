import type { PromptSnapshot } from "./helpers/prompt-snapshot.js";
import type { InstructionRefreshReason } from "../context/types.js";
import type { McpServerStatusFacts } from "./internal.js";
import type { CoordinatorApi } from "./coordinator-api.js";
import { executeTurn, executeTurnCommand } from "./methods/turn.js";
import { executeManualCompact } from "./methods/compact.js";
import {
  createBorrowedSubagentMcpAccess,
  isBorrowedMcpPort,
} from "../subagent/borrowed-mcp-port.js";
import { createMcpSession, type McpSession } from "../mcp/runtime/session.js";
import {
  createTurnAgentDefinitions,
  createAgentDefinitionsReader,
  type GetAgentDefinitions,
} from "../subagent/definitions.js";
import { DEFAULT_LING_MODEL_CONTEXT_BUDGET_STRATEGY, resolveExecutionState } from "@ling/shared";

import {
  createDenyPermissionBroker,
  createRootTraceContext,
  createToolRegistry,
  defaultPermissionConfig,
  EventReducer,
  MessageHistoryImpl,
  PermissionService,
  traceContextToLogContext,
} from "./deps.js";
import type {
  Logger,
  MessageId,
  ModelSelection,
  ModelToolContract,
  PermissionBrokerPort,
  SessionEventSink,
  SessionEventStorePort,
  SessionId,
  SessionStorePort,
  ContextSourcePort,
  ExecutionPort,
  FileSystemPort,
  ImageProcessorPort,
  PdfDocumentPort,
  SkillLoadOutcome,
  SkillPort,
  McpPort,
  ModelCatalogPort,
  SubagentPort,
  ToolArtifactStorePort,
  TraceContext,
  MessageHistory,
  ReadFileStateMap,
  ToolExecutor,
  ToolRegistry,
  ContextBuilder,
  ContextBuildResult,
  ContextSourceSnapshot,
  PendingInputEditLock,
  TurnId,
} from "./deps.js";
import { SessionActions } from "./methods/index.js";

import { createRuntimeCommandQueue } from "./command-queue.js";
import type { RuntimeCommandQueue } from "./command-queue.js";

import { initializeRuntimeTooling } from "./helpers/runtime-tools.js";
import {
  createTotalTokensBudgetState,
  type TotalTokensBudgetState,
} from "./helpers/total-tokens-budget.js";

import type {
  ActiveForegroundExecutionState,
  ActiveTurnStartReservation,
  ActiveTurnSteeringState,
  SessionConfig,
  SessionDependencies,
  ForegroundPromotionLeaseState,
  PendingModelChangeTimeline,
  MainTurnCacheHitAggregate,
  RuntimeTurnFileChangeMap,
  McpStartupPolicy,
} from "./types.js";
import { InMemoryRuntimeTaskRegistry, type RuntimeTaskRegistry } from "../runtime-task/registry.js";

import type { BackgroundSubagentStallClock } from "../subagent/background-stall.js";

import { createSubagentStallReminder } from "./methods/subagent-stall-reminder.js";
import { createMemoryRecallState } from "../memory/recall/index.js";
import type { MemoryRecallState } from "../memory/recall/index.js";

import type { ProjectMemoryRecallPrefetch } from "./helpers/project-memory-recall.js";
import type { ProjectMemoryExtractionScheduler } from "./helpers/project-memory-extraction.js";
import type { ProjectMemoryUpdate } from "./helpers/project-memory-dream.js";
import { projectPersistentAgentMemoryTools } from "../subagent/persistent-memory.js";
import type { WorkspaceHookRuntimeAdmissionPort } from "../hooks/workspace-hook-runtime-admission.js";
import { disposeNodeReplSession } from "../tool/handlers/node-repl.js";
import { cloneModelSelection } from "./model-selection.js";

/** session 启动时本 caller 等待 OAuth 授权的上限；授权事务本身继续存活。 */
const MCP_SESSION_OAUTH_WAIT_MS = 15_000;
/** child 创建时等待范围内仍在连接的 server 的上限。 */
const MCP_CHILD_SERVER_WAIT_MS = 30_000;

class Coordinator extends SessionActions implements CoordinatorApi {
  sessionStartGitPrefetch?: boolean;
  nonGitDirectories?: Set<string>;
  repositoryRecheckPending?: boolean;
  instructionRefreshReason?: InstructionRefreshReason;
  unreadableInstructionPaths?: ReadonlySet<string>;
  promptSnapshot?: PromptSnapshot | null;
  mcpServerStatusFacts?: McpServerStatusFacts;
  permissionFullAccessPending?: boolean;
  pendingInputDrains?: number;
  lastPermissionGrantId?: string;

  private binding?: ReturnType<SessionDependencies["createPiBinding"]>;
  get pi() {
    return (this.binding ??= this.createPiBinding(this.sessionId));
  }

  // 协调器只持有准入、收尾与桌面投影，执行能力由每个会话独占的 Pi 绑定提供。
  executeTurn(...args: Parameters<typeof executeTurn>) {
    return executeTurn.apply(this, args);
  }

  executeTurnCommand(...args: Parameters<typeof executeTurnCommand>) {
    return this.trackResidencyBlockingWork(executeTurnCommand.apply(this, args));
  }

  executeManualCompact(...args: Parameters<typeof executeManualCompact>) {
    return executeManualCompact.apply(this, args);
  }

  sessionId: SessionId;
  turnNumber: number;
  config: SessionConfig;
  appVersion: string;
  permissionService: PermissionService;
  permissionBroker: PermissionBrokerPort;
  eventReducer: EventReducer;
  eventStore: SessionEventStorePort;
  rootTraceContext: TraceContext;
  logger?: Logger;
  eventSinks = new Set<SessionEventSink>();
  now: () => Date;
  readonly createPiBinding: SessionDependencies["createPiBinding"];
  isRemoteWorkspace: () => boolean;
  registry: ToolRegistry;
  executor: ToolExecutor;
  workspaceHookAdmission?: WorkspaceHookRuntimeAdmissionPort;
  modelFactory: SessionDependencies["modelFactory"];
  modelIoDir?: string;
  providerRuntimeHeadersPort?: SessionDependencies["providerRuntimeHeadersPort"];
  readReplyLanguage?: SessionDependencies["readReplyLanguage"];
  browserControlPort?: SessionDependencies["browserControlPort"];
  /** 模型请求准入端口；随每次模型请求进调用上下文。 */
  modelRequestAdmission?: SessionDependencies["modelRequestAdmission"];
  sessionModelSelection: ModelSelection | undefined;
  messageHistory: MessageHistory;
  readFileState: ReadFileStateMap;
  cachedTools: ModelToolContract[] | null = null;
  sessionControlKind: "cli" | "app" | undefined;

  contextBuilder: ContextBuilder | null = null;
  contextInitialized = false;
  contextSourceSnapshot?: ContextSourceSnapshot;
  latestContextBuildResult?: ContextBuildResult;
  memoryRoot?: string;
  memoryIndexContent?: string;
  memoryRecallState: MemoryRecallState;
  memoryRecallPrefetch?: ProjectMemoryRecallPrefetch;
  memoryExtractionScheduler?: ProjectMemoryExtractionScheduler;
  memoryDreamLastScanAtMs = 0;
  pendingMemoryUpdate?: ProjectMemoryUpdate;
  contextSourcePort?: ContextSourcePort;
  skillPort?: SkillPort;
  mcpPort?: McpPort;
  mcpSession?: McpSession;
  mcpStartupPolicy: McpStartupPolicy;
  mcpTrustAdmissionRead = false;
  readonly residencyBlockingWork = new Set<Promise<unknown>>();
  private ownedWorkClose?: Promise<void>;
  private readonly shutdownController = new AbortController();
  private bindingClose?: Promise<void>;
  private resourceClose?: Promise<void>;
  private retirement?: Promise<void>;
  readonly workChanged = new Set<() => void>();
  registeredMcpToolNames?: string[];
  readonly offeredMcpTools = new Map<string, string>();
  mcpServerWaitDeclared = false;
  readonly mcpPendingToolWaitByResponse = new Map<string, number>();
  readonly mcpPendingToolWaitExhausted = new Map<string, string>();
  mcpToolsSignature?: string;
  subagentPort?: SubagentPort;
  readonly getAgentDefinitions: GetAgentDefinitions;
  readonly prepareAgentDefinitions: ReturnType<typeof createTurnAgentDefinitions>["prepare"];

  modelCatalogPort?: ModelCatalogPort;
  runtimeTaskRegistry: RuntimeTaskRegistry;
  // 「run 还欠着决定、主代理闲着」的提醒钟；由命令队列的忙 / 闲沿驱动，beginShutdown 停掉。

  subagentStallReminder?: BackgroundSubagentStallClock;
  branchGeneration = 0;
  artifactStore?: ToolArtifactStorePort;
  executionPort?: ExecutionPort;
  fileSystemPort?: FileSystemPort;
  imageProcessorPort?: ImageProcessorPort;
  pdfDocumentPort?: PdfDocumentPort;
  skillLoadOutcome?: SkillLoadOutcome;
  workingDirectory: string;
  workspaceRoot: string;
  sessionStore?: SessionStorePort;
  sessionPersisted = false;
  needsPlanModeExitReminder = false;
  pendingPreviousRuntimeAgentNotice?: string;
  transcriptAgentOutputFiles = new Map<string, string>();
  latestConversationMessageId?: MessageId;
  latestAssistantMessageId?: MessageId;
  latestAssistantTurnId?: TurnId;
  mainTurnCacheHitAggregate: MainTurnCacheHitAggregate = {
    requestCount: 0,
    totalInputTokens: 0,
    totalCacheReadTokens: 0,
    totalCacheWriteTokens: 0,
  };
  totalTokensBudget: TotalTokensBudgetState = createTotalTokensBudgetState();
  currentTurnFileChanges: RuntimeTurnFileChangeMap = new Map();
  lastAssistantCompletedAtMs?: number;
  runtimeCommandQueue: RuntimeCommandQueue;
  runtimeCommandDrainActive = false;
  activeForegroundExecution?: ActiveForegroundExecutionState;
  /** sendQueuedNow 的 Core 调度权；只活在当前进程，匹配 runtime command 出队即消费。 */
  foregroundPromotionLease?: ForegroundPromotionLeaseState;
  activeTurn?: ActiveTurnSteeringState;
  activeTurnStartReservation?: ActiveTurnStartReservation;
  pendingInputSequence = 0;
  /** sendQueuedNow reservation；只活在当前 CLI 进程，防 drain/多端重复提升。 */
  pendingInputReservations = new Map<string, string>();
  /** composer 编辑态冻结锁；只活在当前 CLI 进程，与 reservation 互斥。 */
  pendingInputEditLocks = new Map<string, PendingInputEditLock>();
  // v4 setAutoDrain：false 时排队输入不自动消费
  // （turn-stop 不续跑、roundtrip 间不 drain），保留成 held 供显式消费。
  queueAutoDrain = true;
  // 暂停队列恢复后由 CLI 按投影 FIFO 逐项提升。这个窗口内禁止 core 只看当前
  // activeTurn.pendingInputs 做行内 drain，否则新入队消息会越过仍留在投影中的旧暂停项。
  queueExternalDrainActive = false;
  shuttingDown = false;
  backgroundTaskNotificationsSealed = false;
  backgroundTaskNotificationSealReason?: "subagent_terminal" | "subagent_cancelled";
  pendingModelChangeTimeline?: PendingModelChangeTimeline;
  pendingWorktreeCreation?: import("@ling/contracts").WorktreeCreationFact;

  constructor(sessionId: SessionId, config: SessionConfig, deps: SessionDependencies) {
    super();
    this.sessionId = sessionId;
    this.turnNumber = 0;
    // 3.12.2：兼容旧 Host/内部调用传入 legacy，但本版本 Runtime、日志和子 Agent 只使用 preflight。
    this.config = {
      ...config,
      modelContextBudgetStrategy: DEFAULT_LING_MODEL_CONTEXT_BUDGET_STRATEGY,
    };
    Object.assign(this.config, resolveExecutionState(config));
    const definitions = createTurnAgentDefinitions(
      deps.getAgentDefinitions ??
        createAgentDefinitionsReader(this.config.subagents?.profiles ?? []),
      deps.loadAgentDefinitions,
    );
    // Host 每轮加载的快照会替代启动配置；在统一读取出口补齐 Memory 工具，
    // 避免子 Agent 有持久记忆提示却没有 Write/Edit，也不回写原始配置。
    this.getAgentDefinitions = () =>
      projectPersistentAgentMemoryTools(definitions.get(), this.config.memory);
    this.prepareAgentDefinitions = definitions.prepare;
    this.permissionService =
      deps.permissionService ?? new PermissionService(defaultPermissionConfig);
    this.permissionBroker = deps.permissionBroker ?? createDenyPermissionBroker();
    this.eventReducer = new EventReducer();
    this.eventStore = deps.eventStore;
    this.sessionStore = deps.sessionStore;
    this.rootTraceContext = deps.traceContext ?? createRootTraceContext({ sessionId });
    this.appVersion = deps.appVersion ?? "0.0.0";
    this.logger = deps.logger?.child({
      ...traceContextToLogContext(this.rootTraceContext),
      module: "core.runtime",
    });
    if (deps.eventSink) {
      this.eventSinks.add(deps.eventSink);
    }
    this.now = deps.now ?? (() => new Date());
    this.createPiBinding = deps.createPiBinding;
    this.isRemoteWorkspace = deps.isRemoteWorkspace ?? (() => false);
    this.modelFactory = deps.modelFactory;
    this.modelIoDir = deps.modelIoDir;
    this.providerRuntimeHeadersPort = deps.providerRuntimeHeadersPort;
    this.readReplyLanguage = deps.readReplyLanguage;
    this.browserControlPort = deps.browserControlPort;
    this.modelRequestAdmission = deps.modelRequestAdmission;
    // 旧会话的选择缺失不能阻断历史恢复；不在这里制造默认模型。
    this.sessionModelSelection =
      config.modelSelection && cloneModelSelection(config.modelSelection);
    // 条目时间与静默提醒的判定读同一个时钟（meta-user-context.md「Silent-turn reminder」）。
    this.messageHistory = new MessageHistoryImpl(() => this.now().getTime());
    this.readFileState = new Map();
    this.memoryRecallState = createMemoryRecallState();
    this.runtimeCommandQueue = createRuntimeCommandQueue();
    this.workingDirectory = config.workingDirectory ?? ".";
    this.contextSourcePort = deps.contextSourcePort;
    this.skillPort = deps.skillPort;
    this.mcpPort = deps.mcpPort;
    this.mcpStartupPolicy = deps.mcpStartupPolicy ?? "blocking";
    this.runtimeTaskRegistry = deps.runtimeTaskRegistry ?? new InMemoryRuntimeTaskRegistry();
    this.runtimeTaskRegistry.setActiveBranchGeneration?.(this.branchGeneration);

    this.subagentStallReminder = createSubagentStallReminder(this);
    this.artifactStore = deps.artifactStore;
    this.executionPort = deps.executionPort;
    this.fileSystemPort = deps.fileSystemPort;
    this.imageProcessorPort = deps.imageProcessorPort;
    this.pdfDocumentPort = deps.pdfDocumentPort;
    this.subagentPort = deps.subagentPort;

    // GUI「配置」解析子代理模型用的目录（与工具上下文拿的是同一个端口）。
    this.modelCatalogPort = deps.modelCatalogPort;
    this.registry = deps.toolRegistry ?? createToolRegistry();
    this.workspaceRoot = this.workingDirectory;

    const tooling = initializeRuntimeTooling(this, deps);
    this.workspaceHookAdmission = deps.workspaceHookAdmission;
    this.executor = tooling.executor;

    this.contextBuilder = deps.contextBuilder ?? null;
    if (this.contextBuilder) {
      this.initializeMessageHistoryFromContext(this.contextBuilder, this.rootTraceContext);
      this.contextInitialized = true;
    }
    if (deps.mcpPort)
      this.mcpSession = createMcpSession({
        port: deps.mcpPort,
        borrowed: isBorrowedMcpPort(deps.mcpPort),
        configuration: config.mcp,
        source: deps.mcpConfigurationSource,
        catalog: this.isRemoteWorkspace() ? undefined : deps.mcpToolCatalogPort,
        connectOptions: {
          // 会话关闭只取消本会话的 MCP 等待与调用，共享连接仍由 pool 与其余 lease 持有。
          signal: this.shutdownSignal,
          oauthAuthorizationTimeoutMs: MCP_SESSION_OAUTH_WAIT_MS,
          trace: this.rootTraceContext,
          workingDirectory: this.workingDirectory,
          workspaceIdentity: config.workspaceIdentity?.toString(),
          ...(config.workspaceKey ? { workspaceKey: config.workspaceKey } : {}),
        },
        logger: this.logger,
        trackStartup: (promise) => this.trackResidencyBlockingWork(promise),
      });
    this.startMcpStartup(this.rootTraceContext);
  }

  get shutdownSignal(): AbortSignal {
    return this.shutdownController.signal;
  }

  /** 观察原有后台所有者的完成事件；是否空闲仍只由 hasResidencyBlockingWork 判定。 */
  onResidencyWorkChanged(notify: () => void): () => void {
    this.workChanged.add(notify);
    const removeTaskListener = this.runtimeTaskRegistry.subscribe?.(notify);
    const removeEventListener = this.subscribeEvents({ onSessionEvent: notify });
    return () => {
      this.workChanged.delete(notify);
      removeTaskListener?.();
      removeEventListener();
    };
  }

  /** child 不再接收执行，但既有后台工作可以自然结束；释放完成后 owner 才能移除引用。 */
  retire(): Promise<void> {
    this.beginShutdown();
    this.retirement ??= (async () => {
      await this.drainMemoryExtractions(null);
      while (this.residencyBlockingWork.size > 0 || this.hasRunningBackgroundTasks()) {
        // 先订阅再检查/等待，避免 ledger 或 task 恰好归零时丢掉唯一一次通知。
        const changed = Promise.withResolvers<void>();
        const notify = () => changed.resolve();
        const unsubscribe = this.runtimeTaskRegistry.subscribe?.(notify);
        this.workChanged.add(notify);
        try {
          if (this.residencyBlockingWork.size > 0 || this.hasRunningBackgroundTasks())
            await changed.promise;
        } finally {
          unsubscribe?.();
          this.workChanged.delete(notify);
        }
      }
      try {
        await this.closeBinding();
      } finally {
        await this.releaseRuntimeResources();
      }
    })();
    return this.retirement;
  }

  /** 强制停止所属工作；与自然释放共用资源关闭 flight，失败只重试仍未释放的资源。 */
  async close(): Promise<void> {
    const work = await Promise.allSettled([this.closeOwnedWork()]);
    const resources = await Promise.allSettled([this.releaseRuntimeResources()]);
    const errors = [...work, ...resources].flatMap((result) =>
      result.status === "rejected" ? [result.reason] : [],
    );
    if (errors.length) throw new AggregateError(errors, "Runtime cleanup failed");
  }

  private closeBinding() {
    if (!this.binding) return;
    this.bindingClose ??= this.binding.close().catch((error) => {
      this.bindingClose = undefined;
      throw error;
    });
    return this.bindingClose;
  }

  private releaseRuntimeResources(): Promise<void> {
    this.resourceClose ??= this.closeBrowserSession().catch((error) => {
      this.resourceClose = undefined;
      throw error;
    });
    return this.resourceClose;
  }

  closeOwnedWork(): Promise<void> {
    this.beginShutdown();
    this.stopActiveForegroundExecution({ reason: "session_closed" });
    this.ownedWorkClose ??= (async () => {
      const results = await Promise.allSettled([
        this.subagentPort?.close?.(),
        this.cancelRunningRuntimeBackgroundTasks({ reason: "session_closed" }),
        this.drainMemoryExtractions(null),
      ]);
      // 既有 ledger 还包含 title、MCP startup、工具 part 和 turn 收尾；关闭不能只观察计数。
      while (this.residencyBlockingWork.size > 0) {
        await Promise.allSettled(this.residencyBlockingWork);
      }
      // SDK 退出钩子可能写入会话条目，必须在工作收口后、宿主关闭存储前完成。
      try {
        await this.closeBinding();
      } catch (reason) {
        results.push({ status: "rejected", reason });
      }
      const errors = results.flatMap((result) =>
        result.status === "rejected" ? [result.reason] : [],
      );
      if (errors.length) throw new AggregateError(errors, "Session owned work cleanup failed");
    })().catch((error) => {
      // 子 owner 保留失败句柄；重试必须重新进入它，而不是永久返回旧 rejection。
      this.ownedWorkClose = undefined;
      throw error;
    });
    return this.ownedWorkClose;
  }

  async closeBrowserSession(): Promise<void> {
    this.beginShutdown();
    disposeNodeReplSession(this.sessionId);
    try {
      await this.browserControlPort?.closeSession?.({
        sessionId: this.sessionId,
        traceContext: this.rootTraceContext,
      });
    } catch (error) {
      // 上层并行关闭各资源；这里必须传播失败，防止生命周期把未释放的浏览器视为安全。
      this.logger?.warn("Browser session cleanup failed", {
        error: error instanceof Error ? error.message : String(error),
        event: "browser.session_cleanup.failed",
      });
      throw error;
    }
  }

  async createChildMcpAccess(
    scopedServerNames?: readonly string[],
    deniedServerNames?: ReadonlySet<string>,
    options: { waitFor?: readonly string[] } = {},
  ) {
    const port = this.mcpPort;
    const waitFor = options.waitFor ?? scopedServerNames;
    if (port && waitFor?.length) {
      const snapshot = port.getToolSnapshot();
      await Promise.all(
        waitFor
          .filter((name) => snapshot[name]?.status.status === "connecting")
          .map((name) => port.waitForServer?.(name, { timeoutMs: MCP_CHILD_SERVER_WAIT_MS })),
      );
    }
    const view = this.mcpSession?.read();
    if (!this.mcpPort || !view || view.configuration.enabled === false)
      return {
        config: { enabled: false },
        deps: { mcpPort: undefined },
        snapshot: undefined,
        parentSnapshot: undefined,
      };
    const parentSnapshot = {
      statuses: Object.fromEntries(
        Object.entries(view.servers).map(([name, row]) => [name, row.status]),
      ),
      tools: view.tools.filter((tool) => !tool.catalogOnly),
    };
    const borrowed = createBorrowedSubagentMcpAccess(
      this.mcpPort,
      parentSnapshot,
      scopedServerNames,
      deniedServerNames,
    );
    return {
      config: {
        ...view.configuration,
        // 未提供配置表示借用外部端口；转成空 map 会误撤销其已有目录。
        servers:
          view.configuration.servers === undefined
            ? undefined
            : Object.fromEntries(
                Object.entries(view.configuration.servers).filter(
                  ([name]) => borrowed.snapshot.statuses[name]?.status === "connected",
                ),
              ),
      },
      // 借用端口自带标记，child runtime 据此跳过配置订阅与连接生命周期。
      deps: { mcpPort: borrowed.port },
      snapshot: borrowed.snapshot,
      parentSnapshot,
    };
  }

  beginShutdown(): void {
    // ExecutionPort.close() 会把后台 Bash 收口为 cancelled；若允许
    // teardown terminal event 再唤醒模型，并与随后关闭的 session store 竞态。
    this.shuttingDown = true;
    this.shutdownController.abort(new Error("Session runtime closed"));
    this.mcpSession?.close();
    // 同一条理由：会话在关，提醒钟不能再到点唤起一轮。

    this.subagentStallReminder?.dispose();
    // 关闭单个 session 后进程仍存活，
    // 因此必须先终止该 runtime 的 Extraction，不能只在超时后放弃等待。
    this.memoryExtractionScheduler?.shutdown();
    this.memoryRecallPrefetch?.abortController.abort();
  }
}

// 对外只公开桌面协议及生命周期。操作上下文从真实实例推导，无需维护第二份可变状态声明。
export type SessionContext = Pick<Coordinator, keyof Coordinator>;
export type SessionCoordinator = CoordinatorApi &
  Pick<
    Coordinator,
    | "executeTurn"
    | "executeTurnCommand"
    | "executeManualCompact"
    | "shutdownSignal"
    | "onResidencyWorkChanged"
    | "retire"
    | "close"
    | "closeOwnedWork"
    | "closeBrowserSession"
    | "createPiBinding"
    | "createChildMcpAccess"
    | "beginShutdown"
  >;
export const SessionCoordinator: new (
  sessionId: SessionId,
  config: SessionConfig,
  deps: SessionDependencies,
) => SessionCoordinator = Coordinator;
