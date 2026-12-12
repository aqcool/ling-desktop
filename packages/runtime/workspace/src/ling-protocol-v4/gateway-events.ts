import { pluginUiToolResultNotificationSchema } from "@ling/shared/mcp-apps";
import type { SessionEvent, TargetChangedPayload } from "@ling/contracts";
import { SessionEventType } from "@ling/contracts";
import { ProjectionPayloadTooLargeError } from "./conversation-topic-publisher.js";
import { GatewayState } from "./gateway-state.js";
import {
  normalizeRuntimeEventSequence,
  getOrCreateRawSequenceState,
  rejectProjectionEventCommit,
  resolveProjectionEventCommit,
} from "./gateway-sequence.js";
import {
  MAX_TELEMETRY_EVENT_IDS,
  ProjectionEventCommitWaitError,
  type ProjectionEventCommitWaiter,
  PROJECTION_EVENT_COMMIT_TIMEOUT_MS,
} from "./gateway-shared.js";
import { hydratePublisher, ensurePublisher } from "./gateway-hydration.js";
import { scheduleFlush } from "./gateway-delivery.js";
import { fanOutToIndex } from "./gateway-index.js";

export function ingest(gatewayState: GatewayState, sessionId: string, event: SessionEvent): void {
  if (gatewayState.disposed) return;
  const hydrationBuffer = gatewayState.hydrationBuffers.get(sessionId);
  if (hydrationBuffer) {
    const eventId = String(event.id);
    if (hydrationBuffer.eventIds.has(eventId)) return;
    // 先记 raw fact；它可能因前序尚未到而暂时不进 publisher。
    hydrationBuffer.eventIds.add(eventId);
    hydrationBuffer.rawEvents.push(event);
  }
  emitLiveTelemetryFact(gatewayState, sessionId, event);
  for (const normalizedEvent of normalizeRuntimeEventSequence(gatewayState, sessionId, event)) {
    ingestNormalizedEvent(gatewayState, sessionId, normalizedEvent);
  }
}

export function emitLiveTelemetryFact(
  gatewayState: GatewayState,
  sessionId: string,
  event: SessionEvent,
): void {
  const eventId = String(event.id);
  // 主 session 与 detached child 各自维护事件序列，eventId 不能假设跨
  // session 全局唯一。旧去重只用 eventId，会把 child 的同号事件误判成主会话重放，
  // 导致前台 Subagent 的真实轮次事实被静默丢弃。
  const telemetryEventKey = `${sessionId}\0${eventId}`;
  if (gatewayState.telemetryEventIds.has(telemetryEventKey)) return;
  gatewayState.telemetryEventIds.add(telemetryEventKey);
  if (gatewayState.telemetryEventIds.size > MAX_TELEMETRY_EVENT_IDS) {
    const oldest = gatewayState.telemetryEventIds.values().next().value;
    if (typeof oldest === "string") gatewayState.telemetryEventIds.delete(oldest);
  }
  try {
    const config =
      gatewayState.publishers.get(sessionId)?.getSnapshot().config ??
      gatewayState.host.getSessionConfigSeed?.(sessionId) ??
      undefined;
    const fact = gatewayState.telemetryNormalizer.normalize(sessionId, event, {
      memoryEnabled: gatewayState.host.getSessionMemoryEnabled?.(sessionId),
      modelName: config?.model,
      modelProvider: config?.provider,
    });
    if (fact) {
      gatewayState.host.emitConversationTelemetryFact?.(fact);
    }
    const admission = gatewayState.telemetryNormalizer.normalizeTurnAdmission(sessionId, event);
    if (admission) gatewayState.host.emitTurnAdmissionTelemetry?.(admission);
    const metrics = gatewayState.telemetryNormalizer.normalizeModelRequestMetrics(
      sessionId,
      event,
      {
        memoryEnabled: gatewayState.host.getSessionMemoryEnabled?.(sessionId),
      },
    );
    if (metrics) gatewayState.host.emitModelRequestMetrics?.(metrics);
  } catch (error) {
    // 轮次事实绝不能反向阻断 conversation 投影；严格 schema 失败只记录诊断。
    gatewayState.host.onError?.("v4.telemetry.normalize", error);
  }
  try {
    // 同一事件可同时产生工具事实与插件推荐事实；后者由桌面 Host 单点转成插件业务埋点。
    const pluginFact = gatewayState.pluginDiscoveryNormalizer.normalize(sessionId, event);
    if (pluginFact) gatewayState.host.emitConversationTelemetryFact?.(pluginFact);
  } catch (error) {
    gatewayState.host.onError?.("v4.telemetry.pluginDiscovery", error);
  }
  try {
    const observation = gatewayState.cuaPermissionNormalizer.normalize(sessionId, event);
    if (observation) gatewayState.host.emitCuaPermissionObservation?.(observation);
  } catch (error) {
    // 权限观察只是 live UI 提示，schema 或投影异常不能阻断 conversation 主链路。
    gatewayState.host.onError?.("v4.cuaPermissionObservation.normalize", error);
  }
}

export function waitForProjectionEventCommit(
  gatewayState: GatewayState,
  sessionId: string,
  eventId: string,
  options: { signal?: AbortSignal } = {},
): Promise<void> {
  if (gatewayState.disposed) {
    return Promise.reject(
      new ProjectionEventCommitWaitError(
        "fault.projectionEventCommit.gatewayDisposed",
        "conversation gateway is disposed",
      ),
    );
  }
  const state = getOrCreateRawSequenceState(gatewayState, sessionId);
  if (state.appliedEventIds.has(eventId)) return Promise.resolve();
  const failed = state.failedEventById.get(eventId);
  if (failed) return Promise.reject(failed);
  if (options.signal?.aborted) {
    return Promise.reject(
      new ProjectionEventCommitWaitError(
        "fault.projectionEventCommit.aborted",
        `projection event commit wait aborted: ${eventId}`,
        { cause: options.signal.reason },
      ),
    );
  }
  return new Promise<void>((resolve, reject) => {
    const byEvent = gatewayState.projectionEventCommitWaiters.get(sessionId) ?? new Map();
    gatewayState.projectionEventCommitWaiters.set(sessionId, byEvent);
    const waiters = byEvent.get(eventId) ?? new Set();
    byEvent.set(eventId, waiters);
    let settled = false;
    const cleanup = () => {
      clearTimeout(timeout);
      options.signal?.removeEventListener("abort", onAbort);
      waiters.delete(waiter);
      if (waiters.size === 0) byEvent.delete(eventId);
      if (byEvent.size === 0) gatewayState.projectionEventCommitWaiters.delete(sessionId);
    };
    const waiter: ProjectionEventCommitWaiter = {
      resolve: () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      },
      reject: (error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(error);
      },
    };
    const onAbort = () => {
      // 只 reject 当前 waiter 会让 raw gap 中的 TurnStarted 继续存活；
      // command 已 cancelled 后补齐 gap，迟到事件仍会进入 canonical projection。
      // event failure 必须固化到 sequence state，后续 drain 只推进 cursor、不再 apply。
      rejectProjectionEventCommit(
        gatewayState,
        sessionId,
        eventId,
        new ProjectionEventCommitWaitError(
          "fault.projectionEventCommit.aborted",
          `projection event commit wait aborted: ${eventId}`,
          { cause: options.signal?.reason },
        ),
      );
    };
    const timeout = setTimeout(() => {
      rejectProjectionEventCommit(
        gatewayState,
        sessionId,
        eventId,
        new ProjectionEventCommitWaitError(
          "fault.projectionEventCommit.timeout",
          `projection event commit wait timed out: ${eventId}`,
        ),
      );
    }, PROJECTION_EVENT_COMMIT_TIMEOUT_MS);
    timeout.unref?.();
    waiters.add(waiter);
    options.signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function waitForPermissionGrantCommit(
  gatewayState: GatewayState,
  sessionId: string,
  eventId: string,
): Promise<void> {
  const state = getOrCreateRawSequenceState(gatewayState, sessionId);
  if (state.failedEventById.has(eventId)) {
    const event = state.recentRawEventsById.get(eventId);
    if (
      event?.type !== SessionEventType.SessionModeChanged ||
      !(event.payload as { permissionGrant?: unknown }).permissionGrant
    ) {
      throw new Error("Permission grant event unavailable for recovery");
    }
    await gatewayState.hydrationInFlight.get(sessionId);
    gatewayState.hydratedSessions.delete(sessionId);
    await hydratePublisher(gatewayState, sessionId, undefined, true);
  }
  await waitForProjectionEventCommit(gatewayState, sessionId, eventId);
}

export function ingestNormalizedEvent(
  gatewayState: GatewayState,
  sessionId: string,
  event: SessionEvent,
): void {
  const publisher = ensurePublisher(gatewayState, sessionId);
  const promotedQueueRemoval =
    event.type === SessionEventType.TurnSteerDiscarded &&
    (event.payload as { reason?: string }).reason === "promoted";
  const removedQueueItems =
    event.type === SessionEventType.TurnSteerDrained ||
    event.type === SessionEventType.TurnSteerDiscarded
      ? ((event.payload as { pendingInputIds?: string[] }).pendingInputIds ?? []).flatMap(
          (queueItemId) => {
            const item = publisher
              .getSnapshot()
              .queue.items.find((candidate) => candidate.queueItemId === queueItemId);
            return item ? [item] : [];
          },
        )
      : [];
  try {
    publisher.ingest(event);
  } catch (error) {
    const commitError =
      error instanceof ProjectionEventCommitWaitError
        ? error
        : new ProjectionEventCommitWaitError(
            "fault.projectionEventCommit.applyFailed",
            `projection failed to apply event ${String(event.id)}`,
            { cause: error },
          );
    rejectProjectionEventCommit(gatewayState, sessionId, String(event.id), commitError);
    if (!(error instanceof ProjectionPayloadTooLargeError)) throw error;
    gatewayState.host.onError?.("v4.projection.payloadTooLarge", error);
    if (!gatewayState.projectionFaultedSessions.has(sessionId)) {
      gatewayState.projectionFaultedSessions.add(sessionId);
      void Promise.resolve(
        gatewayState.host.terminateTurnForProjectionFault?.(sessionId, error.reasonCode),
      ).catch((terminateError) => {
        gatewayState.host.onError?.("v4.projection.terminate", terminateError);
      });
    }
    return;
  }
  resolveProjectionEventCommit(gatewayState, sessionId, String(event.id));
  // 原因：后台会话没有卡片/订阅时无法创建 guest。只在 live 投影提交后投递，
  // 从同一权威工具行取输入和 UI 描述；历史 hydration 直接写 publisher，不走此入口。
  if (event.type === SessionEventType.ToolCallResult && gatewayState.host.emitPluginUiToolResult) {
    const toolCallId = (event.payload as { toolCallId: string }).toolCallId;
    const row = publisher
      .getSnapshot()
      .rows.window.find((row) => row.kind === "toolCall" && row.toolCallId === toolCallId);
    if (row?.kind === "toolCall" && row.status === "success" && row.display?.kind === "mcp_tool") {
      const result = pluginUiToolResultNotificationSchema.safeParse({
        sessionId,
        toolCallId,
        serverName: row.display.serverName,
        ui: row.display.ui,
        ...(row.input && typeof row.input === "object" && !Array.isArray(row.input)
          ? { input: row.input }
          : {}),
      });
      if (result.success) gatewayState.host.emitPluginUiToolResult(result.data);
    }
  }
  if (
    !gatewayState.hydrationBuffers.has(sessionId) &&
    (event.type === SessionEventType.TurnComplete || event.type === SessionEventType.TurnError)
  ) {
    try {
      gatewayState.host.onHighspeedTurnTerminal?.(sessionId, event, publisher.getSnapshot());
    } catch (error) {
      gatewayState.host.onError?.("v4.projection.highspeedMetrics", error);
    }
  }
  if (
    event.type === SessionEventType.TargetChanged &&
    (event.payload as TargetChangedPayload).target?.status === "complete"
  ) {
    try {
      gatewayState.host.onTargetCompleted?.(sessionId, event);
    } catch (error) {
      gatewayState.host.onError?.("v4.projection.targetCompleted", error);
    }
  }
  if (event.type === SessionEventType.TurnComplete || event.type === SessionEventType.TurnError) {
    gatewayState.projectionFaultedSessions.delete(sessionId);
  }
  if (event.type === SessionEventType.TurnSteerQueued) {
    const queueItemId = (event.payload as { pendingInputId?: string }).pendingInputId;
    const item = queueItemId
      ? publisher
          .getSnapshot()
          .queue.items.find((candidate) => candidate.queueItemId === queueItemId)
      : undefined;
    if (item) gatewayState.inbox.pinLiveInput(sessionId, item);
  }
  if (!promotedQueueRemoval) {
    if (removedQueueItems.length > 0) {
      // delete/clear 已先把 durable session_input 写成 cancelled，但本 session
      // 的 persistent command index 可能缓存过旧空结果。必须先失效再解除 live pin，
      // 否则 LRU 淘汰后同 commandId 查询仍可能 unknown 并被重复执行。
      gatewayState.host.invalidatePersistentCommandFacts?.(sessionId);
    }
    for (const item of removedQueueItems) {
      gatewayState.inbox.releaseLiveInput({
        sessionId,
        commandId: item.sourceCommandId,
      });
    }
  }
  if (event.type === SessionEventType.SessionInputPromoted) {
    const sourceCommandId = (event.payload as { sourceCommandId?: string }).sourceCommandId;
    if (sourceCommandId) {
      // persistent index 可能早于本条 user message 被 query 过；先失效再解 pin，
      // 后续 LRU 淘汰回源时才能重读刚提交的 transcript，而不是命中旧空 seed。
      gatewayState.host.invalidatePersistentCommandFacts?.(sessionId);
      gatewayState.inbox.releaseLiveInput({ sessionId, commandId: sourceCommandId });
    }
  }
  // assistant 守恒：投影拒收了正文流（订阅中途建 publisher、错过
  // TurnStarted 的典型形态）→ 撤销 hydrated 标记，下次订阅强制从持久事实重新
  // hydration 补齐缺段——静默丢会让内容缺失直到用户手动刷新才恢复。
  if (
    publisher.getDroppedContentStreamEventCount() > 0 &&
    gatewayState.hydratedSessions.has(sessionId)
  ) {
    gatewayState.hydratedSessions.delete(sessionId);
    gatewayState.host.onError?.(
      "v4.assistantConservation",
      new Error(
        `projection dropped content stream events for session ${sessionId}; scheduling re-hydration`,
      ),
    );
  }
  for (const [routeKey, state] of gatewayState.flushStates) {
    if (state.sessionId !== sessionId) continue;
    scheduleFlush(gatewayState, routeKey, state, publisher);
  }
  // sessions-index fan-out（防御式：任何异常都不能打断 conversation 主路径）。
  fanOutToIndex(gatewayState, sessionId, event);
}

export function ingestDetachedLiveSession(
  gatewayState: GatewayState,
  sessionId: string,
  event: SessionEvent,
  parentSessionId?: string,
): void {
  if (!gatewayState.detachedLiveSessions.has(sessionId)) {
    gatewayState.host.onDebug?.(`register detached live child publisher session=${sessionId}`);
  }
  gatewayState.detachedLiveSessions.add(sessionId);
  if (parentSessionId && parentSessionId !== sessionId) {
    gatewayState.detachedChildParent.set(sessionId, parentSessionId);
    let children = gatewayState.detachedChildrenByParent.get(parentSessionId);
    if (!children) {
      children = new Set();
      gatewayState.detachedChildrenByParent.set(parentSessionId, children);
    }
    children.add(sessionId);
  }
  // child 是一次性 session，没有 record 也没有后继 turn，publisher 曾驻留到进程退出。
  // 记下终态时间，供 pruneDetachedChildPublishers 在 grace 后释放；child 再次开 turn 则撤销。
  if (event.type === SessionEventType.TurnComplete || event.type === SessionEventType.TurnError) {
    gatewayState.detachedTerminalAt.set(sessionId, Date.now());
  } else if (event.type === SessionEventType.TurnStarted) {
    gatewayState.detachedTerminalAt.delete(sessionId);
  }
  ingest(gatewayState, sessionId, event);
}
