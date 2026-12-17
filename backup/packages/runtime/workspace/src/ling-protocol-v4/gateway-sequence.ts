import type { SessionEvent } from "@ling/contracts";
import { SessionEventType, slimRetainedModelRequest } from "@ling/contracts";
import type { RoutedTopicFrame, SubscribeAck } from "@ling/shared/ling-protocol-v4";
import { PROTOCOL_V4_LIMITS } from "@ling/shared/ling-protocol-v4";
import type { TopicFrameReservation } from "./topic-frame-reservation.js";
import { GatewayState } from "./gateway-state.js";
import {
  type RawSequenceState,
  encodeReservedTopicFrame,
  type V4SubscribeDispatchResult,
} from "./gateway-shared.js";

/**
 * cold 合成会把事件重新编号为 1..N，而 runtime 仍沿用 eventStore raw seq。这里用
 * source cursor 建立 N-C 偏移；raw seq=0（live-only child）则顺延，并同步校正后续偏移。
 * eventId 兜住 snapshot/buffer 同时看见同一事件的竞态，cursor 兜住已入 snapshot 的事件。
 */
export function normalizeRuntimeEventSequence(
  gatewayState: GatewayState,
  sessionId: string,
  event: SessionEvent,
): SessionEvent[] {
  const state = getOrCreateRawSequenceState(gatewayState, sessionId);
  const eventId = String(event.id);
  if (state.seenEventIds.has(eventId)) return [];

  const rawSeq = event.sequenceNumber;
  // EventStore 瘦身会替换对象，无法释放此缓存持有的旧 messages；回放只需元数据与序号。
  state.recentRawEventsById.set(eventId, slimRetainedModelRequest(event));
  while (state.recentRawEventsById.size > PROTOCOL_V4_LIMITS.eventRetentionPerSession) {
    const oldestEventId = state.recentRawEventsById.keys().next().value;
    if (oldestEventId === undefined) break;
    state.recentRawEventsById.delete(oldestEventId);
  }
  if (rawSeq <= 0) {
    state.seenEventIds.add(eventId);
    state.lastTransportSeq += 1;
    return [{ ...event, sequenceNumber: state.lastTransportSeq }];
  }
  if (event.type === SessionEventType.SessionResumed) {
    // 旧 runtime 在 unsubscribe/重建窗口时可能遗漏尾部 raw event。新 runtime
    // 延续持久 eventStore 高水位时，SessionResumed 的 raw seq 会大于旧 cursor；
    // 若只处理 seq 回退，resume 和后续 TurnStarted 就会永久等待无法补齐的旧 gap。
    // SessionResumed 是明确 epoch 边界：丢弃边界前的旧 pending，同时保留可能乱序先到的
    // 新 epoch 后续事件，再从 resume 自身连续 drain。
    for (const pendingSeq of state.pendingByRawSeq.keys()) {
      if (pendingSeq <= rawSeq) state.pendingByRawSeq.delete(pendingSeq);
    }
    state.sourceEventSeq = rawSeq - 1;
    state.offset = state.lastTransportSeq - state.sourceEventSeq;
  }
  if (rawSeq <= state.sourceEventSeq) {
    state.seenEventIds.add(eventId);
    resolveProjectionEventCommit(gatewayState, sessionId, eventId);
    return [];
  }

  state.seenEventIds.add(eventId);
  if (!state.pendingByRawSeq.has(rawSeq)) state.pendingByRawSeq.set(rawSeq, event);
  const ready: SessionEvent[] = [];
  // eventStore 先编号，各事件各自 await 持久化后再 notify，
  // 因此 N+1 可以先于 N 到达。高水位过滤会把迟到 N 错判成 duplicate；
  // 必须按 raw seq 暂存，只连续 drain，才能保住 queue/stream 总序。
  for (;;) {
    const nextRawSeq = state.sourceEventSeq + 1;
    const next = state.pendingByRawSeq.get(nextRawSeq);
    if (!next) break;
    state.pendingByRawSeq.delete(nextRawSeq);
    let transportSeq = nextRawSeq + state.offset;
    if (transportSeq <= state.lastTransportSeq) {
      transportSeq = state.lastTransportSeq + 1;
      state.offset = transportSeq - nextRawSeq;
    }
    state.sourceEventSeq = nextRawSeq;
    state.lastTransportSeq = transportSeq;
    // waiter timeout/abort 只清 listener 是不够的，还要终止已在 raw gap 中的
    // event。command 返回 failed 后，缺失 seq 一到仍会把同一 TurnStarted 投影出来。
    // 失败事件仍消费 raw 序号以解除后续事件阻塞，但绝不能再成为 canonical fact。
    if (state.failedEventById.has(String(next.id))) {
      continue;
    }
    ready.push(
      transportSeq === next.sequenceNumber ? next : { ...next, sequenceNumber: transportSeq },
    );
  }
  return ready;
}

export function getOrCreateRawSequenceState(
  gatewayState: GatewayState,
  sessionId: string,
): RawSequenceState {
  const existing = gatewayState.rawSequenceStates.get(sessionId);
  if (existing) return existing;
  const created: RawSequenceState = {
    sourceEventSeq: 0,
    offset: 0,
    lastTransportSeq: 0,
    seenEventIds: new Set(),
    appliedEventIds: new Set(),
    failedEventById: new Map(),
    pendingByRawSeq: new Map(),
    recentRawEventsById: new Map(),
  };
  gatewayState.rawSequenceStates.set(sessionId, created);
  return created;
}

export function resolveProjectionEventCommit(
  gatewayState: GatewayState,
  sessionId: string,
  eventId: string,
): void {
  const state = getOrCreateRawSequenceState(gatewayState, sessionId);
  state.failedEventById.delete(eventId);
  state.appliedEventIds.add(eventId);
  const waiters = gatewayState.projectionEventCommitWaiters.get(sessionId)?.get(eventId);
  if (!waiters) return;
  for (const waiter of Array.from(waiters)) waiter.resolve();
}

export function rejectProjectionEventCommit(
  gatewayState: GatewayState,
  sessionId: string,
  eventId: string,
  error: Error,
): void {
  const state = getOrCreateRawSequenceState(gatewayState, sessionId);
  state.failedEventById.set(eventId, error);
  const waiters = gatewayState.projectionEventCommitWaiters.get(sessionId)?.get(eventId);
  if (!waiters) return;
  for (const waiter of Array.from(waiters)) waiter.reject(error);
}

export function rejectProjectionEventWaiters(
  gatewayState: GatewayState,
  sessionId: string,
  error: Error,
): void {
  const byEvent = gatewayState.projectionEventCommitWaiters.get(sessionId);
  if (!byEvent) return;
  for (const waiters of byEvent.values()) {
    for (const waiter of Array.from(waiters)) waiter.reject(error);
  }
  gatewayState.projectionEventCommitWaiters.delete(sessionId);
}

/**
 * 运行中 subagent 没有独立 bootstrap record，但 raw child events 会先建立 publisher。
 * publisher 已存在就代表 conversation live 可订阅，不能再把同一 child cold resume 成
 * 第二个 runtime；真正的历史 session 仍由 host record / persisted resume 负责。
 */
export function hasLiveConversation(gatewayState: GatewayState, sessionId: string): boolean {
  return (
    gatewayState.host.sessionExists(sessionId) || gatewayState.detachedLiveSessions.has(sessionId)
  );
}

export function emitReservation<F extends RoutedTopicFrame>(
  gatewayState: GatewayState,
  reservation: TopicFrameReservation<F>,
): boolean {
  // resync/subscribe recovery 已进入 request-scoped outbox 时，online
  // flush 若复用同一 inFlight 会让 physical wire 抢在 ACK response 前出站。
  if (gatewayState.controlReservations.has(reservation)) return false;

  const wires = encodeReservedTopicFrame(reservation as TopicFrameReservation<RoutedTopicFrame>);
  for (const wire of wires) gatewayState.host.emitWireFrame(wire);
  return reservation.commit();
}

export function subscribeDispatch<F extends RoutedTopicFrame>(
  gatewayState: GatewayState,
  ack: SubscribeAck,
  reservation: TopicFrameReservation<F> | null,
  afterCommit?: () => void,
): V4SubscribeDispatchResult<F> {
  const initialWires = reservation
    ? encodeReservedTopicFrame(reservation as TopicFrameReservation<RoutedTopicFrame>)
    : [];
  if (reservation) gatewayState.controlReservations.add(reservation);
  let afterCommitRan = false;
  return {
    ack,
    initialFrame: reservation?.frame ?? null,
    initialWires,
    commit: () => {
      if (!reservation) return true;
      gatewayState.controlReservations.delete(reservation);
      const committed = reservation.commit();
      if (committed && !afterCommitRan) {
        afterCommitRan = true;
        // control reservation 等 ACK/outbox admission 时，既有 flush timer
        // 可能已触发并因同一 inFlight 被抑制。commit 后必须主动重驱动 publisher，
        // 否则期间积累的 delta 会一直等到下一次 ingest/publish 才可见。
        afterCommit?.();
      }
      return committed;
    },
  };
}
