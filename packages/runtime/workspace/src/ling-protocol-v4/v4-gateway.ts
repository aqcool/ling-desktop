import { v4ConversationPlansParamsSchema } from "@ling/shared/ling-protocol-v4";
import { hasLiveConversation as isLive } from "./gateway-sequence.js";
import {
  ensureColdReadyPublisher as coldPublisher,
  hydratePublisher as livePublisher,
} from "./gateway-hydration.js";
import { type BackgroundBashOutputResult } from "@ling/shared/ling-protocol-v4";
import type { MessageWithParts, SessionEvent } from "@ling/contracts";
import type { ConversationSnapshot } from "@ling/shared/ling-protocol-v4";
import type { LingWorkspaceRef } from "@ling/shared";
import type {
  CommandAck,
  CommandEnvelope,
  ConversationRowTarget,
  CommandsQueryResult,
  ConversationTopicFrame,
  QueueItem,
  RoutedTopicFrame,
  SessionsIndexReconcileResult,
  SessionsIndexTopicFrame,
  V4AttachmentBeginResult,
  V4AttachmentChunkResult,
  V4AttachmentCommitResult,
  V4AttachmentPreviewSourceResult,
  V4AttachmentReadResult,
  V4ConversationAttachmentReadResult,
  V4ConversationAttachmentStatResult,
  V4ConversationFileChangesResult,
  V4ConversationFileRewindPreviewResult,
  V4ConversationPlansResult,
  V4ConversationRowsRangeResult,
  WorkspaceConfigState,
  WorkspaceConfigTopicFrame,
} from "@ling/shared/ling-protocol-v4";
import type { ConversationRowTargetAction } from "./product-projection.js";
import { GatewayState } from "./gateway-state.js";
import {
  updateSharedContextImport,
  admitPendingInput,
  cancelPendingInput,
  handleCommand,
  queryCommands,
  getQueueItem,
  hasQueueItemKind,
  hasQueuedDelivery,
  getQueueLength,
  hasResidencyBlockingCommands,
  getQueueHead,
  getInputRoutingMode,
  getSessionFollowupMode,
  getMessageIdForRow,
  resolveRowActionTarget,
  getMessageIdsForTurnRow,
  isLatestAssistantSegmentRow,
  resolveStableForkCandidate,
  isLatestRetryAssistantRow,
  isLatestEditableUserRow,
  getTurnIdForRow,
  getTurnRewindAnchor,
} from "./gateway-commands.js";
import {
  type V4GatewayHost,
  type ConversationV4GatewayOptions,
  DETACHED_CHILD_PUBLISHER_GRACE_MS,
  type V4SubscribeDispatchResult,
} from "./gateway-shared.js";
import {
  publishCurrentSummaryToIndex,
  subscribeSessionsIndex,
  reconcileSessions,
  subscribeSessionsIndexReserved,
  subscribeWorkspaceConfig,
  subscribeWorkspaceConfigReserved,
  publishWorkspaceConfig,
} from "./gateway-index.js";
import { prepareSessionHistory, ensureColdReadyPublisher } from "./gateway-hydration.js";
import { setConnectionFlowState, flushNow } from "./gateway-delivery.js";
import {
  ingest,
  waitForProjectionEventCommit,
  waitForPermissionGrantCommit,
  ingestDetachedLiveSession,
} from "./gateway-events.js";
import {
  pruneDetachedChildPublishers,
  disposeSession,
  releaseSessionProjection,
  finishSessionRelease,
  forgetIndexedSession,
  deactivateSession,
  assertSessionRuntimeDeactivatable,
  hasConversationSubscribers,
  collectMemoryDiagnostics,
  dispose,
} from "./gateway-lifecycle.js";
import {
  subscribe,
  subscribeReserved,
  resyncReserved,
  rowsRange,
  unsubscribe,
} from "./gateway-subscriptions.js";

import {
  fileChanges,
  backgroundBashOutput,
  fileRewindPreview,
  attachmentBegin,
  attachmentChunk,
  attachmentCommit,
  attachmentAbort,
  attachmentRead,
  conversationAttachmentRead,
  conversationAttachmentStat,
  attachmentPreviewSource,
} from "./gateway-attachments.js";

export {
  type V4GatewayErrorContext,
  type V4GatewayHost,
  type ConversationV4GatewayOptions,
  DETACHED_CHILD_PUBLISHER_GRACE_MS,
  type V4SubscribeDispatchResult,
  encodeReservedTopicFrame,
  emitReservedTopicFrame,
  V4CommandNotImplementedError,
  V4CommandNoopError,
} from "./gateway-shared.js";
export class ConversationV4Gateway {
  private readonly state: GatewayState;

  /** session entry 状态变更后的轻量 metadata 更新，不重放 conversation event。 */
  updateSharedContextImport(
    sessionId: string,
    source: ConversationSnapshot["sharedContextImport"],
  ): void {
    return updateSharedContextImport(this.state, sessionId, source);
  }

  /** durable session_input 已提交后、Core 启动前发布；仍由原 owner 控制生命周期。 */
  admitPendingInput(sessionId: string, envelope: CommandEnvelope, admittedAt: number): void {
    return admitPendingInput(this.state, sessionId, envelope, admittedAt);
  }

  cancelPendingInput(sessionId: string, commandId: string): void {
    return cancelPendingInput(this.state, sessionId, commandId);
  }
  constructor(host: V4GatewayHost, options: ConversationV4GatewayOptions = {}) {
    this.state = new GatewayState(
      host,
      options,
      publishCurrentSummaryToIndex,
      async (state, id, workspace) => {
        if (state.host.loadPersistedMessages) await prepareSessionHistory(state, id, workspace);
        await ensureColdReadyPublisher(state, id, undefined, workspace);
      },
    );
  }

  setConnectionFlowState(rawParams: unknown): void {
    return setConnectionFlowState(this.state, rawParams);
  }

  /** 权威事件入口：投影推进 + 各订阅者按 profile.flushWindowMs 调度打帧。 */
  ingest(sessionId: string, event: SessionEvent): void {
    return ingest(this.state, sessionId, event);
  }

  /** 等待指定 raw event 真正完成 reorder drain + publisher projection apply。 */
  waitForProjectionEventCommit(
    sessionId: string,
    eventId: string,
    options: { signal?: AbortSignal } = {},
  ): Promise<void> {
    return waitForProjectionEventCommit(this.state, sessionId, eventId, options);
  }

  /** 授权已经提交到任务事务，失败重试必须重放权威日志，不能再次提权或丢弃提交事实。 */
  waitForPermissionGrantCommit(sessionId: string, eventId: string): Promise<void> {
    return waitForPermissionGrantCommit(this.state, sessionId, eventId);
  }

  /**
   * subagent child 使用父 record 的外部 sink，但保留独立 session topic。显式登记这类
   * detached live session，避免把任意偶然存在的 cold publisher 都误判为运行中 child。
   */
  ingestDetachedLiveSession(
    sessionId: string,
    event: SessionEvent,
    parentSessionId?: string,
  ): void {
    return ingestDetachedLiveSession(this.state, sessionId, event, parentSessionId);
  }

  /**
   * 低频 tick 兜底：释放已终态、无订阅者、且没有自己 record 的 detached child publisher。
   * 释放后再被订阅走既有 cold resume（child 作为 subagent_child 持久化在 session store）。返回释放数。
   */
  pruneDetachedChildPublishers(
    nowMs: number = Date.now(),
    graceMs: number = DETACHED_CHILD_PUBLISHER_GRACE_MS,
  ): number {
    return pruneDetachedChildPublishers(this.state, nowMs, graceMs);
  }

  /**
   * sessions-index 订阅：订阅某 workspace 的会话列表（与 conversation subscribe 并列，
   * 同一 RPC 方法按 topic 前缀分派）。冷启动：store 摘要种子 + 已加载会话 live 投影覆盖。
   */
  subscribeSessionsIndex(
    rawParams: unknown,
  ): Promise<V4SubscribeDispatchResult<SessionsIndexTopicFrame>> {
    return subscribeSessionsIndex(this.state, rawParams);
  }

  reconcileSessions(rawParams: unknown): Promise<SessionsIndexReconcileResult> {
    return reconcileSessions(this.state, rawParams);
  }

  subscribeSessionsIndexReserved(
    rawParams: unknown,
  ): Promise<V4SubscribeDispatchResult<SessionsIndexTopicFrame>> {
    return subscribeSessionsIndexReserved(this.state, rawParams);
  }

  /**
   * workspace-config 订阅：订阅某 workspace 的配置目录（与 conversation subscribe 并列，
   * 同一 RPC 方法按 topic 前缀分派）。订阅时经宿主钩子拉取当前配置作种子。
   */
  subscribeWorkspaceConfig(
    rawParams: unknown,
  ): Promise<V4SubscribeDispatchResult<WorkspaceConfigTopicFrame>> {
    return subscribeWorkspaceConfig(this.state, rawParams);
  }

  subscribeWorkspaceConfigReserved(
    rawParams: unknown,
  ): Promise<V4SubscribeDispatchResult<WorkspaceConfigTopicFrame>> {
    return subscribeWorkspaceConfigReserved(this.state, rawParams);
  }

  /**
   * 配置目录发布入口（宿主在 provider registry 应用 / workspace 默认项变更后调用，
   * 直接携带已构建好的目录，不回头重拉宿主，避免重复 buildWorkspaceState 的临时 app 成本）。
   * conflation 在 publisher 内完成（未变化不产帧）；无 publisher 时同步建一个空种子的
   * publisher 存住最新态，后续订阅者据此拿到完整 snapshot。
   */
  publishWorkspaceConfig(workspaceId: string, state: WorkspaceConfigState): void {
    return publishWorkspaceConfig(this.state, workspaceId, state);
  }

  /** v4/conversation/subscribe：裁决 + server 内部 initial frame，公共响应由 server 只取 ACK。 */
  subscribe(rawParams: unknown): Promise<V4SubscribeDispatchResult<ConversationTopicFrame>> {
    return subscribe(this.state, rawParams);
  }

  subscribeReserved(
    rawParams: unknown,
  ): Promise<V4SubscribeDispatchResult<ConversationTopicFrame>> {
    return subscribeReserved(this.state, rawParams);
  }

  /**
   * v4/conversation/resync：按 owned topic/connection 精确命中现有 subscription，
   * 保持 subId/profile 不变，从客户端 base 重新裁决 resume/snapshot。
   */
  resyncReserved(rawParams: unknown): V4SubscribeDispatchResult<RoutedTopicFrame> {
    return resyncReserved(this.state, rawParams);
  }

  /**
   * v4/conversation/rowsRange：按 beforeRowId 游标向上取一窗
   * 历史行。只读 query，不建订阅；数据源 = 该会话投影全量行——冷会话（重启后直开
   * 历史）复用与 subscribe 相同的冷恢复 + hydration 管线先把投影建起来。
   */
  rowsRange(rawParams: unknown): Promise<V4ConversationRowsRangeResult> {
    return rowsRange(this.state, rawParams);
  }

  /** 完整有效 projection 的终态计划目录；冷会话复用订阅 hydration。 */
  plans(rawParams: unknown): Promise<V4ConversationPlansResult> {
    return plans(this.state, rawParams);
  }

  /**
   * 预置看板的取数面：喂给某个产物的 `report` 条目分页。
   *
   * 条数的**缺省与钳制**、以及字节上界都在这里定（存储层精确兑现、绝不自造页大小也绝不再钳）。`fields` 原样下传：看板只要 spec 点名的字段，由 SQLite 取出；`hasMore` 由存储层判定——页可能因字节提前收尾，所以判据绝不能是
   * 「这页正好满」，也不再是网关多取一条。
   */

  /**
   * 内容产物的字节，**逐字照 attachmentRead**：一次一块、≤ 512 KiB（schema 已钉住 limit 的
   * 上界），`nextOffset` 为 null 即读到尾。
   *
   * **授权全在宿主侧**（端口实现）：该 run 必须属于 `sessionId` 这个会话 ∧ journal 里有
   * `(artifactId, version)` 的 completed 行，然后才拿**行上的** uri 去 store 读。网关只做
   * 参数校验与分块——它没有 journal，也不该有第二份授权判据（两处各判一次，同一个 id
   * 迟早会在两层上得到不同的解释）。宿主回 `undefined` = 无此版本 / 不是你的 run /
   * 这是块看板（没有字节），三者对调用方是同一个业务事实，这里归一成结构化的 not found。
   *
   * `offset` 越界不是错误：返回空块 + `nextOffset: null`，与读到尾同一形态。
   */

  /**
   * 工作区 transcript 的清单：一个 run 的
   * `files.*` / `git.*` / `world.run` 行，不带正文。
   *
   * 宿主回 `undefined`（未知 run / 不是你的 run）得到空清单而不是错误：与产物清单同一姿态，
   * 也是授权链「不告诉越权者猜对了哪一半」的要求。清单超过 maxNodes 截尾并置 `truncated`——
   * 一个循环里跑了三千次 `world.run` 的 run 不该把侧板撑爆。
   */

  /**
   * 一个工作区节点的正文，按 `maxBytes` 保形有界化（缺省与上限都是 resultMaxBytes，钳在这里）。
   * 授权全在宿主侧；宿主回 `undefined` = 无此节点 / 不是你的 run / 不是 world 行，归一成
   * 结构化的 not found。
   */

  fileChanges(rawParams: unknown): Promise<V4ConversationFileChangesResult> {
    return fileChanges(this.state, rawParams);
  }

  backgroundBashOutput(rawParams: unknown): Promise<BackgroundBashOutputResult> {
    return backgroundBashOutput(this.state, rawParams);
  }

  fileRewindPreview(rawParams: unknown): Promise<V4ConversationFileRewindPreviewResult> {
    return fileRewindPreview(this.state, rawParams);
  }

  /** begin 只 admission metadata，不解码/暂存 full payload。 */
  attachmentBegin(rawParams: unknown): Promise<V4AttachmentBeginResult> {
    return attachmentBegin(this.state, rawParams);
  }

  attachmentChunk(rawParams: unknown): Promise<V4AttachmentChunkResult> {
    return attachmentChunk(this.state, rawParams);
  }

  attachmentCommit(rawParams: unknown): Promise<V4AttachmentCommitResult> {
    return attachmentCommit(this.state, rawParams);
  }

  attachmentAbort(rawParams: unknown): Promise<void> {
    return attachmentAbort(this.state, rawParams);
  }

  attachmentRead(rawParams: unknown): Promise<V4AttachmentReadResult> {
    return attachmentRead(this.state, rawParams);
  }

  conversationAttachmentRead(rawParams: unknown): Promise<V4ConversationAttachmentReadResult> {
    return conversationAttachmentRead(this.state, rawParams);
  }

  conversationAttachmentStat(rawParams: unknown): Promise<V4ConversationAttachmentStatResult> {
    return conversationAttachmentStat(this.state, rawParams);
  }

  attachmentPreviewSource(rawParams: unknown): Promise<V4AttachmentPreviewSourceResult> {
    return attachmentPreviewSource(this.state, rawParams);
  }

  /** v4/conversation/unsubscribe。 */
  unsubscribe(rawParams: unknown): void {
    return unsubscribe(this.state, rawParams);
  }

  /**
   * v4/command：inbox 六态裁决；accepted 时执行副作用并把终态随响应返回。
   *
   * 这里曾经"立即回初始 ACK、后台 settle"，
   * 导致 createSession/forkAssistant 的调用方拿不到 result.sessionId（settle 只回填
   * 幂等表，只有同 commandId 重试才能读到）——违反
   * 「accepted 即时带 result」。命令副作用本身是快返回的（sendPrompt 后台起 turn），
   * await 不会把 RPC 挂到整个 turn 结束，所以同步等待终态。
   * settle 仍然固化结果供 duplicate 重放。
   */
  handleCommand(rawParams: unknown): Promise<CommandAck> {
    return handleCommand(this.state, rawParams);
  }

  /** v4/commands/query：同 key 与 handleCommand 共用 CommandInbox gate。 */
  queryCommands(rawParams: unknown): Promise<CommandsQueryResult> {
    return queryCommands(this.state, rawParams);
  }

  getQueueItem(sessionId: string, queueItemId: string): QueueItem | null {
    return getQueueItem(this.state, sessionId, queueItemId);
  }

  hasQueueItemKind(sessionId: string, kind: QueueItem["kind"]): boolean {
    return hasQueueItemKind(this.state, sessionId, kind);
  }

  hasQueuedDelivery(sessionId: string, delivery: "guide" | "queue"): boolean {
    return hasQueuedDelivery(this.state, sessionId, delivery);
  }

  getQueueLength(sessionId: string): number {
    return getQueueLength(this.state, sessionId);
  }

  /** Resident 回收保护：publisher queue 与 CommandInbox pinned facts 任一存在都不可关闭。 */
  hasResidencyBlockingCommands(sessionId: string): boolean {
    return hasResidencyBlockingCommands(this.state, sessionId);
  }

  getQueueHead(sessionId: string): {
    autoDrain: boolean;
    dispatchState: QueueItem["dispatch"]["state"];
    editLocked: boolean;
    kind: QueueItem["kind"];
    queueItemId: string;
    text: string;
  } | null {
    return getQueueHead(this.state, sessionId);
  }

  /**
   * 当前输入路由模式（v4 原生能力，供命令层 host.getInputRoutingMode 使用）：
   * held choice 裁决（heldQueueInputRequiresChoice）读投影 inputRouting.mode。
   */
  getInputRoutingMode(
    sessionId: string,
  ): "startNow" | "enqueue" | "guide" | "reject" | "choice" | null {
    return getInputRoutingMode(this.state, sessionId);
  }

  getSessionFollowupMode(sessionId: string): "queue" | "guide" | null {
    return getSessionFollowupMode(this.state, sessionId);
  }

  /**
   * rowId → 权威 messageId（v4 原生能力，供 forkAssistant/retryTurn 定位 assistant 行）。
   * 会话无 publisher / 行不存在 / 非 assistant 行 → null（命令层据此 reject，不静默兜底）。
   */
  getMessageIdForRow(sessionId: string, rowId: number): string | null {
    return getMessageIdForRow(this.state, sessionId, rowId);
  }

  resolveRowActionTarget(
    sessionId: string,
    target: ConversationRowTarget,
    action: ConversationRowTargetAction,
  ) {
    return resolveRowActionTarget(this.state, sessionId, target, action);
  }

  /** rowId → 所属 product turn 内所有 transcript messageId（文件摘要撤销 / diff 查询）。 */
  getMessageIdsForTurnRow(sessionId: string, rowId: number): string[] {
    return getMessageIdsForTurnRow(this.state, sessionId, rowId);
  }

  /** fork 目标必须是所属轮最后一段 assistantText（无投影 → null，按未知处理）。 */
  isLatestAssistantSegmentRow(sessionId: string, rowId: number): boolean | null {
    return isLatestAssistantSegmentRow(this.state, sessionId, rowId);
  }

  resolveStableForkCandidate(sessionId: string, rowId: number) {
    return resolveStableForkCandidate(this.state, sessionId, rowId);
  }

  /** latestAssistantRetryOnly：retry 目标必须是全时间线最新且有 realUser cause 的 assistantText。 */
  isLatestRetryAssistantRow(sessionId: string, rowId: number): boolean | null {
    return isLatestRetryAssistantRow(this.state, sessionId, rowId);
  }

  /** latestQueryEditOnly：edit 目标必须是当前投影里的最后一条 realUser userInput row。 */
  isLatestEditableUserRow(sessionId: string, rowId: number): boolean | null {
    return isLatestEditableUserRow(this.state, sessionId, rowId);
  }

  /** rowId → product turnId（editUserQuery 无 assistant anchor 时回查 user messageId）。 */
  getTurnIdForRow(sessionId: string, rowId: number): string | null {
    return getTurnIdForRow(this.state, sessionId, rowId);
  }

  /**
   * rowId → 所属 turn 的 rewind 锚点 messageId（供 editUserQuery：user 行无 messageId，
   * 用同 turn 内 assistant 行的 messageId 作 `/rewind` 目标）。
   */
  getTurnRewindAnchor(sessionId: string, rowId: number): string | null {
    return getTurnRewindAnchor(this.state, sessionId, rowId);
  }

  /** 关闭只释放运行态；只有 CLI 已持久化软删除时才向列表发 session.removed。
   * 修复原因：Host 将 removed 视为删除事实，普通 tab 关闭不能删除持久化会话。 */
  disposeSession(sessionId: string, options: { deleted?: boolean } = {}): void {
    return disposeSession(this.state, sessionId, options);
  }

  /** 释放之前等待旧 hydration 真正退出；取消 ready Promise 不等于异步重建已经停止。 */
  releaseSessionProjection(sessionId: string): Promise<void> {
    return releaseSessionProjection(this.state, sessionId);
  }

  /** 旧 runner 的 finally 可能发布过终态；释放屏障后再次清理，不能留给新实例继承。 */
  finishSessionRelease(sessionId: string): Promise<void> {
    return finishSessionRelease(this.state, sessionId);
  }

  /**
   * 彻底删除（项目数据删除）后从全部 sessions-index 投影中移除该会话。会话未加载时没有
   * 注册表记录可查 workspace，所以遍历所有投影；会话 ID 全局唯一，不会误删别的会话。
   * 不移除会让已存在的投影在下次快照里带回该会话，Host 会把它当作新发现的会话重新登记。
   */
  forgetIndexedSession(sessionId: string): void {
    return forgetIndexedSession(this.state, sessionId);
  }

  /**
   * Resident 容量去激活：与 disposeSession 相同的内存运行态清理，但**不**从 sessions-index
   * 移除会话（不发 session.removed）——去激活是纯内存优化，侧边栏列表项必须原样
   * 保留，再次订阅经冷恢复透明重建。
   */
  deactivateSession(sessionId: string): void {
    return deactivateSession(this.state, sessionId);
  }

  /**
   * Resident 回收纯预检：调用方可在拆 runtime event subscription 前拒绝不安全回收。
   * deactivateSession 内仍复用同一校验，防止未来新增调用方绕过执行面 preflight。
   */
  assertSessionRuntimeDeactivatable(sessionId: string): void {
    return assertSessionRuntimeDeactivatable(this.state, sessionId);
  }

  /** Resident 回收判定：该会话是否还有 conversation 订阅者（桌面 tab / 手机 remote）。 */
  hasConversationSubscribers(sessionId: string): boolean {
    return hasConversationSubscribers(this.state, sessionId);
  }

  /**
   * 内存诊断计数器。只读 size，不触碰状态。
   * detachedLive 用于观察子 session publisher 是否随父 session 释放。
   */
  collectMemoryDiagnostics(): Record<string, number> {
    return collectMemoryDiagnostics(this.state);
  }

  dispose(): void {
    return dispose(this.state);
  }

  /** 测试探针：立即排空某订阅（绕过定时器）。 */
  flushNow(subscriptionId: string): ConversationTopicFrame | null {
    return flushNow(this.state, subscriptionId);
  }

  /**
   * 生命周期 owner 只复用历史结果，直接执行实例激活；不能等待投影的激活回调。
   * 旧实现复用 opening 时丢弃新回调，ensureReady 因而永远等不到 activated。
   */
  prepareSessionHistory(
    sessionId: string,
    workspace?: LingWorkspaceRef,
  ): Promise<MessageWithParts[]> {
    return prepareSessionHistory(this.state, sessionId, workspace);
  }
}

async function plans(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4ConversationPlansResult> {
  const params = v4ConversationPlansParamsSchema.parse(rawParams);
  const existingReady = gatewayState.readyFlights.get(params.sessionId);
  const publisher = existingReady
    ? await existingReady
    : !isLive(gatewayState, params.sessionId)
      ? await coldPublisher(gatewayState, params.sessionId, undefined, params.workspace)
      : await livePublisher(gatewayState, params.sessionId);
  return publisher.getPlans();
}
