import type { SessionEvent } from "@ling/contracts";
import { SessionEventType } from "@ling/contracts";
import type {
  SessionSummary,
  SessionsIndexReconcileResult,
  SessionsIndexTopicFrame,
  WorkspaceConfigState,
  WorkspaceConfigTopicFrame,
} from "@ling/shared/ling-protocol-v4";
import {
  parseSessionsIndexTopic,
  sessionsIndexReconcileParamsSchema,
  sessionsIndexReconcileResultSchema,
  parseWorkspaceConfigTopic,
  v4ConversationSubscribeParamsSchema,
} from "@ling/shared/ling-protocol-v4";
import { SessionsIndexPublisher } from "./sessions-index-publisher.js";
import { WorkspaceConfigPublisher } from "./workspace-config-publisher.js";
import { GatewayState } from "./gateway-state.js";
import { emitReservation, subscribeDispatch } from "./gateway-sequence.js";
import { type V4SubscribeDispatchResult } from "./gateway-shared.js";

/**
 * 把某会话的最新摘要推进到其 workspace 的 sessions-index publisher，并 flush 给列表订阅者。
 * projection 必须在无列表订阅者时也继续推进，保证下一次 snapshot 读取权威当前态；
 * 高频流式增量（ModelStreaming）不触发列表重算，避免抖动（预览在 turn 收口/其他事件时更新）。
 * 旧宿主无 getSessionWorkspaceId → 整体 no-op。
 */
export function fanOutToIndex(
  gatewayState: GatewayState,
  sessionId: string,
  event: SessionEvent,
): void {
  if (event.type === SessionEventType.ModelStreaming) return;
  publishCurrentSummaryToIndex(gatewayState, sessionId);
}

/**
 * 把当前完整 projection 发布到 sessions-index。
 *
 * fork child 的 resume 会先用少量 live event 建出暂态 draft publisher，
 * 随后的 synthesized hydration 才补齐继承历史。只在 ingest(event) 时 fan-out 的话，
 * hydration 完成后若没有下一条 runtime event，child 就永远停在 draft 基线，
 * task-index syncer 无法观察到 draft→visible，也就不会创建侧栏 task row。
 */
export function publishCurrentSummaryToIndex(gatewayState: GatewayState, sessionId: string): void {
  // 这一次发布带的就是窗内合并后的当前摘要：待发的 trailing 到此被满足，不重复发帧。
  gatewayState.indexFanoutThrottle.notePublished(sessionId);
  const getWorkspaceId = gatewayState.host.getSessionWorkspaceId;
  if (!getWorkspaceId) return;
  try {
    const workspaceId = getWorkspaceId.call(gatewayState.host, sessionId);
    if (!workspaceId) return;
    if (gatewayState.host.isDraftSession?.(sessionId)) return;
    const indexPublisher = gatewayState.indexPublishers.get(workspaceId);
    if (!indexPublisher) return;
    const conversationPublisher = gatewayState.publishers.get(sessionId);
    if (!conversationPublisher) return;
    const changed = indexPublisher.ingestConversation(
      conversationPublisher.getSnapshot(),
      resolveIndexMeta(gatewayState, sessionId),
    );
    if (changed) flushIndex(gatewayState, workspaceId);
  } catch (error) {
    gatewayState.host.onError?.("v4.sessionsIndex.ingest", error);
  }
}

/** 会话列表元信息（宿主 hook 缺省时的兜底：createdAt=0，lastActivityAt=now）。 */
export function resolveIndexMeta(
  gatewayState: GatewayState,
  sessionId: string,
): {
  createdAt: number;
  lastActivityAt: number;
  lastOutcome?: SessionSummary["lastOutcome"];
  parentSessionId?: string;
} {
  const meta = gatewayState.host.getSessionIndexMeta?.(sessionId);
  return {
    createdAt: meta?.createdAt ?? 0,
    lastActivityAt: meta?.lastActivityAt ?? gatewayState.now(),
    ...(meta?.lastOutcome ? { lastOutcome: meta.lastOutcome } : {}),
    ...(meta?.parentSessionId ? { parentSessionId: meta.parentSessionId } : {}),
  };
}

/** 把某 workspace index publisher 的未发增量帧推给所有列表订阅者。 */
export function flushIndex(
  gatewayState: GatewayState,
  workspaceId: string,
  onlyConnectionId?: string,
): void {
  const publisher = gatewayState.indexPublishers.get(workspaceId);
  if (!publisher) return;
  for (const subscriptionId of publisher.subscriptionIds()) {
    const connectionId = publisher.connectionIdForSubscription(subscriptionId);
    if (
      connectionId === null ||
      gatewayState.pausedConnections.has(connectionId) ||
      (onlyConnectionId !== undefined && connectionId !== onlyConnectionId)
    ) {
      continue;
    }
    const reservation = publisher.reserveFlush(subscriptionId);
    if (!reservation) continue;
    try {
      emitReservation(gatewayState, reservation);
    } catch (error) {
      gatewayState.host.onError?.("v4.sessionsIndex.emit", error);
    }
  }
}

export async function subscribeSessionsIndex(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4SubscribeDispatchResult<SessionsIndexTopicFrame>> {
  const dispatch = await subscribeSessionsIndexReserved(gatewayState, rawParams);
  dispatch.commit();
  return dispatch;
}

export async function reconcileSessions(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<SessionsIndexReconcileResult> {
  const params = sessionsIndexReconcileParamsSchema.parse(rawParams);
  if (!gatewayState.host.reconcileSessions)
    throw new Error("sessionsIndex/reconcile is unavailable");
  return sessionsIndexReconcileResultSchema.parse(
    await gatewayState.host.reconcileSessions(params),
  );
}

export async function subscribeSessionsIndexReserved(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4SubscribeDispatchResult<SessionsIndexTopicFrame>> {
  const params = v4ConversationSubscribeParamsSchema.parse(rawParams);
  const workspaceId = parseSessionsIndexTopic(params.topic);
  if (workspaceId === null) {
    throw new Error(`Not a sessions-index topic: ${params.topic}`);
  }
  const publisher = await ensureIndexPublisher(
    gatewayState,
    workspaceId,
    params.worktreeSessionIds,
  );
  // ensure 内部可能跨异步 store；dispose 发生在 await 返回前时禁止继续登记订阅。
  gatewayState.indexPublishers.ensureActive();
  const result = publisher.subscribeReserved(params.connectionId, params.base);
  try {
    return subscribeDispatch(
      gatewayState,
      {
        subscriptionId: result.subscriptionId,
        mode: result.mode,
        logEpoch: publisher.logEpoch,
      },
      result.reservation,
      () => flushIndex(gatewayState, workspaceId),
    );
  } catch (error) {
    // initial logical frame 在 physical encode 阶段即可因 16MiB 上限失败；
    // 已登记订阅/in-flight reservation 后失败必须 rollback，否则会留下永远无法退订的幽灵 owner。
    result.rollback();
    throw error;
  }
}

/** 建/取某 workspace 的 index publisher；建时 store 摘要种子 + live 投影覆盖。 */
export async function ensureIndexPublisher(
  gatewayState: GatewayState,
  workspaceId: string,
  worktreeSessionIds?: readonly string[],
): Promise<SessionsIndexPublisher> {
  const existing = gatewayState.indexPublishers.get(workspaceId);
  const shouldLoadWorktree =
    Boolean(worktreeSessionIds?.length) && Boolean(gatewayState.host.getWorktreeSessionSummaries);
  if (existing && !shouldLoadWorktree) return existing;

  return gatewayState.indexPublishers.runExclusive(workspaceId, () =>
    ensureIndexPublisherExclusive(gatewayState, workspaceId, worktreeSessionIds),
  );
}

/** 同 workspace 串行区：重读与 publisher 构造必须观察同一份最终快照。 */
export async function ensureIndexPublisherExclusive(
  gatewayState: GatewayState,
  workspaceId: string,
  worktreeSessionIds?: readonly string[],
): Promise<SessionsIndexPublisher> {
  // 受管 worktree 会话不在目录扫描结果里；每次带 id 订阅都补读一次（只补缺失项）。
  const worktreeSummaries =
    worktreeSessionIds && worktreeSessionIds.length > 0
      ? ((await gatewayState.host.getWorktreeSessionSummaries?.(workspaceId, worktreeSessionIds)) ??
        [])
      : [];
  const existing = gatewayState.indexPublishers.get(workspaceId);
  if (existing) {
    const mergedWorktree =
      worktreeSummaries.length > 0 && existing.mergeMissingStoredSummaries(worktreeSummaries);
    if (mergedWorktree) flushIndex(gatewayState, workspaceId);
    return existing;
  }
  const publisher = new SessionsIndexPublisher(
    workspaceId,
    gatewayState.createLogEpoch(`sessions-index/${workspaceId}`),
    gatewayState.now,
  );
  // 种子 1：store 里全部会话的轻量摘要（未加载的靠它进列表）。
  const stored = (await gatewayState.host.getStoredSessionSummaries?.(workspaceId)) ?? [];
  for (const summary of stored) publisher.seed(summary);
  for (const summary of worktreeSummaries) publisher.seed(summary);
  // 种子 2：已加载会话用 live 投影覆盖（更准的 phase/preview/backgroundWork）。
  const liveIds = gatewayState.host.listWorkspaceSessionIds?.(workspaceId) ?? [
    ...gatewayState.publishers.keys(),
  ];
  for (const sessionId of liveIds) {
    const conversationPublisher = gatewayState.publishers.get(sessionId);
    if (!conversationPublisher) continue;
    // draft（deferred 未发首条）不进冷启动种子，与 fanOutToIndex 的过滤一致。
    if (gatewayState.host.isDraftSession?.(sessionId)) continue;
    publisher.ingestConversation(
      conversationPublisher.getSnapshot(),
      resolveIndexMeta(gatewayState, sessionId),
    );
  }
  gatewayState.indexPublishers.set(workspaceId, publisher);
  return publisher;
}

export async function subscribeWorkspaceConfig(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4SubscribeDispatchResult<WorkspaceConfigTopicFrame>> {
  const dispatch = await subscribeWorkspaceConfigReserved(gatewayState, rawParams);
  dispatch.commit();
  return dispatch;
}

export async function subscribeWorkspaceConfigReserved(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4SubscribeDispatchResult<WorkspaceConfigTopicFrame>> {
  const params = v4ConversationSubscribeParamsSchema.parse(rawParams);
  const workspaceId = parseWorkspaceConfigTopic(params.topic);
  if (workspaceId === null) {
    throw new Error(`Not a workspace-config topic: ${params.topic}`);
  }
  const publisher = await ensureConfigPublisher(gatewayState, workspaceId);
  const result = publisher.subscribeReserved(params.connectionId, params.base);
  try {
    return subscribeDispatch(
      gatewayState,
      {
        subscriptionId: result.subscriptionId,
        mode: result.mode,
        logEpoch: publisher.logEpoch,
      },
      result.reservation,
      () => flushConfig(gatewayState, workspaceId),
    );
  } catch (error) {
    // 与 sessions-index 同一原子边界：encode 失败 = subscribe 未 admission。
    result.rollback();
    throw error;
  }
}

export function publishWorkspaceConfig(
  gatewayState: GatewayState,
  workspaceId: string,
  state: WorkspaceConfigState,
): void {
  if (gatewayState.disposed) return;
  let publisher = gatewayState.configPublishers.get(workspaceId);
  if (!publisher) {
    publisher = new WorkspaceConfigPublisher(
      workspaceId,
      gatewayState.createLogEpoch(`workspace-config/${workspaceId}`),
      gatewayState.now,
    );
    gatewayState.configPublishers.set(workspaceId, publisher);
  }
  try {
    if (publisher.publish(state)) flushConfig(gatewayState, workspaceId);
  } catch (error) {
    gatewayState.host.onError?.("v4.workspaceConfig.publish", error);
  }
}

export async function pullWorkspaceConfig(
  gatewayState: GatewayState,
  workspaceId: string,
): Promise<WorkspaceConfigState | null> {
  if (!gatewayState.host.getWorkspaceConfig) return null;
  return (await gatewayState.host.getWorkspaceConfig(workspaceId)) ?? null;
}

/** 建/取某 workspace 的 config publisher；建时经宿主钩子拉取当前目录作种子。 */
export async function ensureConfigPublisher(
  gatewayState: GatewayState,
  workspaceId: string,
): Promise<WorkspaceConfigPublisher> {
  const existing = gatewayState.configPublishers.get(workspaceId);
  if (existing) return existing;
  const publisher = new WorkspaceConfigPublisher(
    workspaceId,
    gatewayState.createLogEpoch(`workspace-config/${workspaceId}`),
    gatewayState.now,
  );
  const seed = await pullWorkspaceConfig(gatewayState, workspaceId).catch((error) => {
    gatewayState.host.onError?.("v4.workspaceConfig.seed", error);
    return null;
  });
  if (seed) publisher.publish(seed);
  // await 期间的并发订阅可能已注册同 workspace publisher → 以先注册者为准。
  const raced = gatewayState.configPublishers.get(workspaceId);
  if (raced) return raced;
  gatewayState.configPublishers.set(workspaceId, publisher);
  return publisher;
}

/** 把某 workspace config publisher 的未发增量帧推给所有订阅者。 */
export function flushConfig(
  gatewayState: GatewayState,
  workspaceId: string,
  onlyConnectionId?: string,
): void {
  const publisher = gatewayState.configPublishers.get(workspaceId);
  if (!publisher) return;
  for (const subscriptionId of publisher.subscriptionIds()) {
    const connectionId = publisher.connectionIdForSubscription(subscriptionId);
    if (
      connectionId === null ||
      gatewayState.pausedConnections.has(connectionId) ||
      (onlyConnectionId !== undefined && connectionId !== onlyConnectionId)
    ) {
      continue;
    }
    const reservation = publisher.reserveFlush(subscriptionId);
    if (!reservation) continue;
    try {
      emitReservation(gatewayState, reservation);
    } catch (error) {
      gatewayState.host.onError?.("v4.workspaceConfig.emit", error);
    }
  }
}
