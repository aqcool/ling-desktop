import type { MessageWithParts } from "@ling/contracts";
import type { LingWorkspaceRef } from "@ling/shared";
import type { ConversationRowTarget } from "@ling/shared/ling-protocol-v4";
import { PROTOCOL_V4_LIMITS } from "@ling/shared/ling-protocol-v4";
import { AttachmentUploadRegistry } from "./attachment-upload-registry.js";
import { ColdSessionResumeCoordinator } from "./cold-session-resume.js";
import { CommandInbox } from "./command-inbox.js";
import { ConversationTopicPublisher } from "./conversation-topic-publisher.js";
import { SessionsIndexFanoutThrottle } from "./sessions-index-fanout-throttle.js";
import { SessionsIndexPublisherRegistry } from "./sessions-index-publisher-registry.js";
import { WorkspaceConfigPublisher } from "./workspace-config-publisher.js";
import {
  ConversationTelemetryFactNormalizer,
  PluginDiscoveryFactNormalizer,
} from "./conversation-telemetry-facts.js";
import { CuaPermissionObservationNormalizer } from "./cua-permission-observation.js";
import {
  type HydrationBuffer,
  type RawSequenceState,
  type ProjectionEventCommitWaiter,
  type FlushState,
  type BinaryReadCacheEntry,
  type V4GatewayHost,
  type ConversationV4GatewayOptions,
  defaultLogEpoch,
  rowTargetActionForCommand,
} from "./gateway-shared.js";

export class GatewayState {
  readonly publishers = new Map<string, ConversationTopicPublisher>();

  /** sessions-index：workspaceId → 列表 publisher（与 conversation 并列，独立 seq/logEpoch）。 */
  readonly indexPublishers = new SessionsIndexPublisherRegistry();

  /** workspace-config：workspaceId → 配置目录 publisher（conflated 整体替换态）。 */
  readonly configPublishers = new Map<string, WorkspaceConfigPublisher>();

  /** 已完成首次 hydration 的 session（避免重复重建 / 双计，见 hydratePublisher）。 */
  readonly hydratedSessions = new Set<string>();

  /** 首次 hydration 按 session 单飞；并发 pane 共享同一份重建结果。 */
  readonly hydrationInFlight = new Map<string, Promise<ConversationTopicPublisher>>();

  /** cold activation 到 hydration 的 READY 水位；只阻塞本次恢复期间的 command/query。 */
  readonly historyOpenings = new Map<
    string,
    {
      history: Promise<ConversationTopicPublisher>;
      messages: Promise<MessageWithParts[]>;
      finished: Promise<void>;
      start: () => void;
      cancel: () => void;
    }
  >();

  readonly readyFlights = new Map<string, Promise<ConversationTopicPublisher>>();

  /** load await 窗口内的 raw accepted events；重建后按 cursor/eventId 补回。 */
  readonly hydrationBuffers = new Map<string, HydrationBuffer>();

  /** transcript 合成序列与 runtime raw 序列之间的 per-session 单调映射。 */
  readonly rawSequenceStates = new Map<string, RawSequenceState>();

  /** connection-independent；command admission 与 transport subscription 生命周期解耦。 */
  readonly projectionEventCommitWaiters = new Map<
    string,
    Map<string, Set<ProjectionEventCommitWaiter>>
  >();

  /** 没有独立 bootstrap record、但由父 runtime 持续转发 raw events 的 live child。 */
  readonly detachedLiveSessions = new Set<string>();

  /**
   * detached subagent child 的父 record 归属与终态时间。child 没有自己的 record，publisher 只能随父 record 释放，
   * 或在 turn 结束且无订阅者、超过 grace 后由低频 tick 释放；否则会驻留到进程退出。
   */
  readonly detachedChildParent = new Map<string, string>();

  readonly detachedChildrenByParent = new Map<string, Set<string>>();

  readonly detachedTerminalAt = new Map<string, number>();

  /** 冷恢复协调器（既有 activation 单飞 + 错误分型）。 */
  readonly coldResume: ColdSessionResumeCoordinator;

  /** 订阅 → flush 调度状态（publisher 内部不持有定时器，调度归网关）。 */
  readonly flushStates = new Map<string, FlushState>();

  /** ACK/outbox 尚未 admission 的 control reservation 禁止被 online flush 抢先发送。 */
  readonly controlReservations = new WeakSet<object>();

  /** transport high-water pause 只按 trusted connectionId 隔离，不改变 ingest/publisher 真值。 */
  readonly pausedConnections = new Set<string>();

  /** 一个越界周期只触发一次 runtime stop；终态事件到达后解除。 */
  readonly projectionFaultedSessions = new Set<string>();

  readonly inbox: CommandInbox;

  readonly attachmentUploads: AttachmentUploadRegistry;

  readonly binaryReadCache = new Map<string, BinaryReadCacheEntry>();

  binaryReadCacheBytes = 0;

  /** 高频进度事件的 index fan-out 节流（14-sessions-index「事件 fan-out 节奏」）。 */
  readonly indexFanoutThrottle: SessionsIndexFanoutThrottle;

  readonly attachmentPruneTimer: ReturnType<typeof setInterval>;

  readonly now: () => number;

  readonly createLogEpoch: (sessionId: string) => string;

  readonly telemetryNormalizer = new ConversationTelemetryFactNormalizer();

  readonly pluginDiscoveryNormalizer = new PluginDiscoveryFactNormalizer();

  readonly cuaPermissionNormalizer = new CuaPermissionObservationNormalizer();

  readonly telemetryEventIds = new Set<string>();

  disposed = false;

  constructor(
    readonly host: V4GatewayHost,
    options: ConversationV4GatewayOptions,
    publish: (state: GatewayState, id: string) => void,
    prepare: (state: GatewayState, id: string, workspace?: LingWorkspaceRef) => Promise<void>,
  ) {
    this.indexFanoutThrottle = new SessionsIndexFanoutThrottle({
      publish: (id) => publish(this, id),
    });
    this.now = options.now ?? Date.now;
    this.createLogEpoch = options.createLogEpoch ?? defaultLogEpoch;
    this.coldResume = new ColdSessionResumeCoordinator(host);
    this.inbox = new CommandInbox({
      prepareDecision: async (envelope) => {
        // 重启正在等待旧 inbox 收口，不能让迟到命令反向等待同一个 restart，形成互等。
        if (envelope.sessionId && this.host.isSessionStopping?.(envelope.sessionId))
          throw new Error("fault.sessionLifecycle.stopping");
        if (
          envelope.sessionId &&
          (envelope.type === "renameSession" || envelope.type === "deleteSession") &&
          !this.host.sessionExists(envelope.sessionId)
        ) {
          // 历史行的重命名 / 删除仍由 CLI 原命令写持久事实；只在真实命令 admission 后冷恢复。
          // 身份取 Host 注入的 workspace（docs/git/worktree.md §9.3），否则 worktree 会话的 key
          // 会按存储 cwd 重建为 worktree 路径。
          // 旧标题交接可能先于订阅启动恢复。复用两阶段 opening，让后到的历史订阅
          // 可读首帧；迁移命令仍等待同一个 READY，不另建 publisher 或执行实例。
          await prepare(this, envelope.sessionId, envelope.workspace);
        }
      },
      getRevision: (sessionId) => {
        if (
          !this.host.sessionExists(sessionId) &&
          !this.publishers.get(sessionId)?.getSnapshot().runtimeInitialization
        )
          return null;
        // 已知会话但尚无事件 → 投影未建，revision 视为 0（draft 起点）。
        return this.publishers.get(sessionId)?.getSnapshot().revision ?? 0;
      },
      getLogEpoch: (sessionId) => this.publishers.get(sessionId)?.getSnapshot().logEpoch ?? null,
      validateRowTarget: (envelope) => {
        const action = rowTargetActionForCommand(envelope.type);
        if (!action || envelope.sessionId === null) return { verdict: "allow" };
        const target = (envelope.payload as { target?: ConversationRowTarget }).target;
        if (!target) return { verdict: "reject", reasonCode: "proto.invalidPayload" };
        const resolution = this.publishers
          .get(envelope.sessionId)
          ?.resolveRowActionTarget(target, action);
        if (!resolution) return { verdict: "stale", reasonCode: "proto.staleTarget" };
        if (resolution.ok) return { verdict: "allow" };
        return resolution.status === "stale"
          ? { verdict: "stale", reasonCode: resolution.reasonCode }
          : { verdict: "reject", reasonCode: resolution.reasonCode };
      },
      // 在 inbox 去重之后拒绝新执行，不把未就绪输入接受进运行队列。
      guard: (envelope) => {
        const initialization =
          envelope.sessionId === null
            ? undefined
            : this.publishers.get(envelope.sessionId)?.getSnapshot().runtimeInitialization;
        return initialization && initialization.status !== "ready"
          ? {
              verdict: "reject",
              reasonCode:
                initialization.status === "failed"
                  ? "guard.runtimeInitializationFailed"
                  : "guard.runtimeInitializing",
            }
          : { verdict: "allow" };
      },
      lookupTranscriptCommand: (key) => this.host.lookupTranscriptCommand?.(key) ?? null,
      lookupTimelineCommand: (key) => this.host.lookupTimelineCommand?.(key) ?? null,
      lookupChildCommand: (key) => this.host.lookupChildCommand?.(key) ?? null,
      lookupDiscardedCommand: (key) => this.host.lookupDiscardedCommand?.(key) ?? null,
      now: this.now,
    });
    this.attachmentUploads = new AttachmentUploadRegistry({
      now: this.now,
      putSessionAttachment: async (sessionId, input) => {
        if (!this.host.putSessionAttachment) {
          throw new Error("fault.attachment.putUnsupported");
        }
        return this.host.putSessionAttachment(sessionId, input);
      },
    });
    this.attachmentPruneTimer = setInterval(
      () => this.attachmentUploads.pruneExpired(),
      Math.min(30_000, PROTOCOL_V4_LIMITS.attachmentUploadTtlMs),
    );
    (
      this.attachmentPruneTimer as ReturnType<typeof setInterval> & { unref?: () => void }
    ).unref?.();
  }
}
