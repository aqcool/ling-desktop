import type {
  ConversationTopicFrame,
  RoutedTopicFrame,
  V4ConversationRowsRangeResult,
} from "@ling/shared/ling-protocol-v4";
import {
  DELIVERY_PROFILES,
  parseConversationTopic,
  parseSessionsIndexTopic,
  parseWorkspaceConfigTopic,
  v4ConversationRowsRangeParamsSchema,
  v4ConversationResyncParamsSchema,
  v4ConversationSubscribeParamsSchema,
  v4ConversationUnsubscribeParamsSchema,
} from "@ling/shared/ling-protocol-v4";
import {
  V4SessionNotResidentError,
  V4SubscribeSessionUnavailableError,
} from "./cold-session-resume.js";
import { GatewayState } from "./gateway-state.js";
import { type V4SubscribeDispatchResult, subscriptionRouteKey } from "./gateway-shared.js";
import { hasLiveConversation, subscribeDispatch } from "./gateway-sequence.js";
import {
  ensureHistoryReadyPublisher,
  ensureColdReadyPublisher,
  hydratePublisher,
} from "./gateway-hydration.js";
import { scheduleFlush } from "./gateway-delivery.js";
import { flushIndex, flushConfig } from "./gateway-index.js";

export async function subscribe(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4SubscribeDispatchResult<ConversationTopicFrame>> {
  const dispatch = await subscribeReserved(gatewayState, rawParams);
  dispatch.commit();
  return dispatch;
}

export async function subscribeReserved(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4SubscribeDispatchResult<ConversationTopicFrame>> {
  const params = v4ConversationSubscribeParamsSchema.parse(rawParams);
  const sessionId = parseConversationTopic(params.topic);
  if (sessionId === null) {
    throw new Error(`Unsupported topic: ${params.topic}`);
  }
  if (gatewayState.host.isSessionStopping?.(sessionId))
    throw new Error("fault.sessionLifecycle.stopping");
  const isLiveConversation = hasLiveConversation(gatewayState, sessionId);
  gatewayState.host.onDebug?.(
    `subscribe conversation session=${sessionId} coldResume=${String(!isLiveConversation)}`,
  );
  // Hydration：首次订阅时从权威来源重建投影。
  // - 无 publisher（cold）→ 建 + 重放。
  // - 有 publisher 但事件日志覆盖不了 transcript（fork child：resume 的 ingest 抢先
  //   建了个只含 fork 事件的 cold publisher）→ 用 transcript 合成**重建**。
  // - 有 publisher 且事件日志完整（流式 live）→ 保留，重放会双计且打断流。
  const restoreStartedAt = performance.now();
  const existingReady = gatewayState.readyFlights.get(sessionId);
  const historyFirst =
    params.historyFirst === true && Boolean(gatewayState.host.loadPersistedMessages);
  const initialState = gatewayState.publishers.get(sessionId)?.getSnapshot().runtimeInitialization;
  if (!historyFirst && initialState?.status === "failed") {
    throw new V4SubscribeSessionUnavailableError(
      sessionId,
      "fault.subscribe.resumeFailed",
      initialState.message,
    );
  }
  const publisher =
    historyFirst &&
    (gatewayState.historyOpenings.has(sessionId) ||
      initialState?.status === "failed" ||
      (!isLiveConversation && !existingReady))
      ? await ensureHistoryReadyPublisher(
          gatewayState,
          sessionId,
          params.resumeThoughtLevel,
          params.workspace,
          params.additionalDirectories,
          params.retryInitialization,
        )
      : existingReady
        ? await existingReady
        : !isLiveConversation
          ? await ensureColdReadyPublisher(
              gatewayState,
              sessionId,
              params.resumeThoughtLevel,
              params.workspace,
              params.additionalDirectories,
            )
          : await hydratePublisher(gatewayState, sessionId);
  const cliSessionRestoreMs = !isLiveConversation
    ? Math.max(0, Math.round(performance.now() - restoreStartedAt))
    : undefined;
  // 旧入口允许 UI 自选 deliveryProfile，桌面调用遗漏时还会默认成
  // replayable。现在只认 host attachment 注入的可信 clientMode。
  const profileName = params.clientMode === "desktop-continuous" ? "continuous" : "replayable";
  // subscribeReserved 已构建 wire projection；若在它之后才开始计时，大会话的
  // 行过滤/窗口截断会落在 restore 与 encode 两段之外。起点必须覆盖构建与 physical encode。
  const initialFrameEncodeStartedAt = performance.now();
  const result = publisher.subscribeReserved({
    connectionId: params.connectionId,
    base: params.base,
    deliveryProfile: profileName,
    // 与 clientMode 同族的可信注入：能力位来自该连接的 clientHello，缺席一律按旧消费者办
    // （整键 patch + 旧界裁剪）。resync / rehydrate 沿用订阅上已记下的这一位，不再重取。

    pluginDiscoveryUi: params.pluginDiscoveryUi === true,
  });
  const routeKey = subscriptionRouteKey(
    params.topic,
    result.ack.subscriptionId,
    params.connectionId,
  );
  let dispatch: V4SubscribeDispatchResult<ConversationTopicFrame>;
  try {
    dispatch = subscribeDispatch(gatewayState, result.ack, result.reservation, () => {
      const state = gatewayState.flushStates.get(routeKey);
      if (state) scheduleFlush(gatewayState, routeKey, state, publisher);
      gatewayState.historyOpenings.get(sessionId)?.start();
    });
    dispatch.ack = {
      ...dispatch.ack,
      openTiming: {
        version: 1,
        ...(cliSessionRestoreMs !== undefined
          ? historyFirst
            ? { historyReadyMs: cliSessionRestoreMs }
            : { cliSessionRestoreMs }
          : {}),
        initialFrameEncodeMs: Math.max(
          0,
          Math.round(performance.now() - initialFrameEncodeStartedAt),
        ),
        sessionRuntimeState: isLiveConversation ? "warm" : "cold",
        snapshotRowCount: publisher.getSnapshot().rows.window.length,
      },
    };
  } catch (error) {
    // 重订 initial encode 失败时客户端仍持有旧 subId；replacement 必须
    // 原子 rollback，旧 publisher subscription 与 flush timer 都继续有效。
    result.rollback();
    throw error;
  }
  // encode 成功后 replacement 才 admission；此时再清旧调度状态，失败路径不碰旧 owner。
  for (const [staleRouteKey, staleState] of gatewayState.flushStates) {
    if (staleState.sessionId !== sessionId) continue;
    if (publisher.hasSubscription(staleState.subscriptionId, staleState.connectionId)) {
      continue;
    }
    if (staleState.timer) clearTimeout(staleState.timer);
    gatewayState.flushStates.delete(staleRouteKey);
  }
  gatewayState.flushStates.set(routeKey, {
    sessionId,
    topic: params.topic,
    subscriptionId: result.ack.subscriptionId,
    connectionId: params.connectionId,
    deliveryProfile: profileName,
    flushWindowMs: DELIVERY_PROFILES[profileName].flushWindowMs,
    timer: null,
  });
  return dispatch;
}

export function resyncReserved(
  gatewayState: GatewayState,
  rawParams: unknown,
): V4SubscribeDispatchResult<RoutedTopicFrame> {
  const params = v4ConversationResyncParamsSchema.parse(rawParams);
  const request = {
    base: params.base,
    ...(params.forceSnapshot !== undefined ? { forceSnapshot: params.forceSnapshot } : {}),
  };
  const sessionId = parseConversationTopic(params.topic);
  if (sessionId !== null) {
    const publisher = gatewayState.publishers.get(sessionId);
    if (!publisher?.hasSubscription(params.subscriptionId, params.connectionId)) {
      throw new Error("fault.subscription.notOwned");
    }
    const routeKey = subscriptionRouteKey(params.topic, params.subscriptionId, params.connectionId);
    const flushState = gatewayState.flushStates.get(routeKey);
    if (flushState?.timer) {
      clearTimeout(flushState.timer);
      flushState.timer = null;
    }
    const result = publisher.resyncReserved(params.subscriptionId, request);
    if (!result) throw new Error("fault.subscription.notOwned");
    try {
      return subscribeDispatch(gatewayState, result.ack, result.reservation, () => {
        const state = gatewayState.flushStates.get(routeKey);
        if (state) scheduleFlush(gatewayState, routeKey, state, publisher);
      });
    } catch (error) {
      // physical encode 在 ACK admission 前失败时，same-sub recovery
      // 不能留下新的 inFlight 或取消旧 online flush；原子恢复旧状态后重挂 timer。
      result.rollback();
      if (flushState) scheduleFlush(gatewayState, routeKey, flushState, publisher);
      throw error;
    }
  }

  const indexWorkspaceId = parseSessionsIndexTopic(params.topic);
  if (indexWorkspaceId !== null) {
    const publisher = gatewayState.indexPublishers.get(indexWorkspaceId);
    if (!publisher?.hasSubscription(params.subscriptionId, params.connectionId)) {
      throw new Error("fault.subscription.notOwned");
    }
    const result = publisher.resyncReserved(params.subscriptionId, request);
    if (!result) throw new Error("fault.subscription.notOwned");
    try {
      return subscribeDispatch(
        gatewayState,
        {
          subscriptionId: result.subscriptionId,
          mode: result.mode,
          logEpoch: publisher.logEpoch,
        },
        result.reservation,
        () => flushIndex(gatewayState, indexWorkspaceId),
      );
    } catch (error) {
      result.rollback();
      throw error;
    }
  }

  const configWorkspaceId = parseWorkspaceConfigTopic(params.topic);
  if (configWorkspaceId !== null) {
    const publisher = gatewayState.configPublishers.get(configWorkspaceId);
    if (!publisher?.hasSubscription(params.subscriptionId, params.connectionId)) {
      throw new Error("fault.subscription.notOwned");
    }
    const result = publisher.resyncReserved(params.subscriptionId, request);
    if (!result) throw new Error("fault.subscription.notOwned");
    try {
      return subscribeDispatch(
        gatewayState,
        {
          subscriptionId: result.subscriptionId,
          mode: result.mode,
          logEpoch: publisher.logEpoch,
        },
        result.reservation,
        () => flushConfig(gatewayState, configWorkspaceId),
      );
    } catch (error) {
      result.rollback();
      throw error;
    }
  }
  throw new Error(`Unsupported topic: ${params.topic}`);
}

export async function rowsRange(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<V4ConversationRowsRangeResult> {
  const params = v4ConversationRowsRangeParamsSchema.parse(rawParams);
  const existingReady = gatewayState.readyFlights.get(params.sessionId);
  if (
    params.residency === "resident-only" &&
    !existingReady &&
    !gatewayState.historyOpenings.has(params.sessionId) &&
    !gatewayState.publishers.has(params.sessionId) &&
    !hasLiveConversation(gatewayState, params.sessionId)
  ) {
    // 预加载只读热会话：冷会话不恢复（恢复要读库重放、可能续期运行时），由调用方跳过。
    throw new V4SessionNotResidentError(params.sessionId);
  }
  const publisher = gatewayState.historyOpenings.has(params.sessionId)
    ? await gatewayState.historyOpenings.get(params.sessionId)!.history
    : gatewayState.publishers.get(params.sessionId)?.getSnapshot().runtimeInitialization?.status ===
        "failed"
      ? gatewayState.publishers.get(params.sessionId)!
      : existingReady
        ? await existingReady
        : !hasLiveConversation(gatewayState, params.sessionId)
          ? await ensureColdReadyPublisher(
              gatewayState,
              params.sessionId,
              undefined,
              params.workspace,
            )
          : await hydratePublisher(gatewayState, params.sessionId);
  return publisher.getRowsRange(
    {
      ...(params.beforeRowId !== undefined ? { beforeRowId: params.beforeRowId } : {}),
      limit: params.limit,
    },
    // clientMode 决定行可见性过滤档位：桌面 continuous（默认）/ 断线恢复 replayable。
    params.clientMode === "desktop-continuous" ? "continuous" : "replayable",
  );
}

export function unsubscribe(gatewayState: GatewayState, rawParams: unknown): void {
  const params = v4ConversationUnsubscribeParamsSchema.parse(rawParams);
  const sessionId = parseConversationTopic(params.topic);
  if (sessionId === null) {
    const workspaceId = parseSessionsIndexTopic(params.topic);
    if (workspaceId !== null) {
      gatewayState.indexPublishers
        .get(workspaceId)
        ?.unsubscribe(params.subscriptionId, params.connectionId);
      return;
    }
    const configWorkspaceId = parseWorkspaceConfigTopic(params.topic);
    if (configWorkspaceId !== null) {
      gatewayState.configPublishers
        .get(configWorkspaceId)
        ?.unsubscribe(params.subscriptionId, params.connectionId);
    }
    return;
  }
  const routeKey = subscriptionRouteKey(params.topic, params.subscriptionId, params.connectionId);
  const state = gatewayState.flushStates.get(routeKey);
  if (!state) return;
  if (state?.timer) clearTimeout(state.timer);
  gatewayState.flushStates.delete(routeKey);
  // 裸 subscriptionId 在不同 topic/connection 可碰撞；旧网关先按 subId
  // 反查再对三类 publisher 广撒网，会删掉别的连接。topic + connection 必须同时命中。
  gatewayState.publishers.get(sessionId)?.unsubscribe(params.subscriptionId, params.connectionId);
}
