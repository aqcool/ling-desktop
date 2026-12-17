import type { ConversationTopicFrame } from "@ling/shared/ling-protocol-v4";
import { v4ConnectionFlowParamsSchema } from "@ling/shared/ling-protocol-v4";
import { ConversationTopicPublisher } from "./conversation-topic-publisher.js";
import { GatewayState } from "./gateway-state.js";
import { emitReservation } from "./gateway-sequence.js";
import { flushIndex, flushConfig } from "./gateway-index.js";
import { type FlushState } from "./gateway-shared.js";

export function setConnectionFlowState(gatewayState: GatewayState, rawParams: unknown): void {
  const params = v4ConnectionFlowParamsSchema.parse(rawParams);
  if (params.state === "closed") {
    gatewayState.pausedConnections.delete(params.connectionId);
    clearConnectionFlushTimers(gatewayState, params.connectionId);
    gatewayState.attachmentUploads.clearConnection(params.connectionId);
    return;
  }
  if (params.state === "saturated") {
    if (gatewayState.pausedConnections.has(params.connectionId)) return;
    gatewayState.pausedConnections.add(params.connectionId);
    clearConnectionFlushTimers(gatewayState, params.connectionId);
    return;
  }
  if (!gatewayState.pausedConnections.delete(params.connectionId)) return;
  flushConnection(gatewayState, params.connectionId);
}

export function clearConnectionFlushTimers(gatewayState: GatewayState, connectionId: string): void {
  for (const state of gatewayState.flushStates.values()) {
    if (state.connectionId !== connectionId || state.timer === null) continue;
    clearTimeout(state.timer);
    state.timer = null;
  }
}

export function flushConnection(gatewayState: GatewayState, connectionId: string): void {
  for (const [routeKey, state] of gatewayState.flushStates) {
    if (state.connectionId !== connectionId) continue;
    if (state.timer) clearTimeout(state.timer);
    state.timer = null;
    const publisher = gatewayState.publishers.get(state.sessionId);
    if (!publisher?.hasSubscription(state.subscriptionId, connectionId)) {
      gatewayState.flushStates.delete(routeKey);
      continue;
    }
    const reservation = publisher.reserveFlush(state.subscriptionId);
    if (!reservation) continue;
    try {
      emitReservation(gatewayState, reservation);
    } catch (error) {
      gatewayState.host.onError?.("v4.frame.emit", error);
    }
  }
  for (const workspaceId of gatewayState.indexPublishers.keys()) {
    flushIndex(gatewayState, workspaceId, connectionId);
  }
  for (const workspaceId of gatewayState.configPublishers.keys()) {
    flushConfig(gatewayState, workspaceId, connectionId);
  }
}

export function flushNow(
  gatewayState: GatewayState,
  subscriptionId: string,
): ConversationTopicFrame | null {
  const match = [...gatewayState.flushStates.entries()].find(
    ([, state]) => state.subscriptionId === subscriptionId,
  );
  const state = match?.[1];
  if (!state) return null;
  if (gatewayState.pausedConnections.has(state.connectionId)) return null;
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
  const publisher = gatewayState.publishers.get(state.sessionId);
  if (!publisher) return null;
  const reservation = publisher.reserveFlush(state.subscriptionId);
  if (!reservation || !reservation.commit()) return null;
  return reservation.frame;
}

export function scheduleFlush(
  gatewayState: GatewayState,
  routeKey: string,
  state: FlushState,
  publisher: ConversationTopicPublisher,
): void {
  if (gatewayState.pausedConnections.has(state.connectionId)) return;
  if (state.timer !== null) return;
  const timer = setTimeout(() => {
    state.timer = null;
    // timer 排队后可能收到 SAT；reserve 前必须二次检查，不能产生竞态帧。
    if (gatewayState.pausedConnections.has(state.connectionId)) return;
    // 惰性清理：订阅已被替换/退订→ 删调度状态，不产帧。
    if (!publisher.hasSubscription(state.subscriptionId, state.connectionId)) {
      gatewayState.flushStates.delete(routeKey);
      return;
    }
    const reservation = publisher.reserveFlush(state.subscriptionId);
    if (!reservation) return;
    try {
      emitReservation(gatewayState, reservation);
    } catch (error) {
      gatewayState.host.onError?.("v4.frame.emit", error);
    }
  }, state.flushWindowMs);
  // CLI 进程退出不被 flush 定时器挂住。
  timer.unref?.();
  state.timer = timer;
}
