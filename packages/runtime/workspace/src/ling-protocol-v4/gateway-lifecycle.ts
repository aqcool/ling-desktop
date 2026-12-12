import { GatewayState } from "./gateway-state.js";
import {
  DETACHED_CHILD_PUBLISHER_GRACE_MS,
  ProjectionEventCommitWaitError,
} from "./gateway-shared.js";
import { flushIndex } from "./gateway-index.js";
import { rejectProjectionEventWaiters } from "./gateway-sequence.js";
import { deleteBinaryReadCacheEntry } from "./gateway-attachments.js";

export function pruneDetachedChildPublishers(
  gatewayState: GatewayState,
  nowMs: number = Date.now(),
  graceMs: number = DETACHED_CHILD_PUBLISHER_GRACE_MS,
): number {
  let released = 0;
  for (const [childId, terminalAt] of Array.from(gatewayState.detachedTerminalAt)) {
    if (nowMs - terminalAt < graceMs) continue;
    if (gatewayState.host.sessionExists(childId)) continue;
    if (gatewayState.publishers.get(childId)?.hasSubscribers()) continue;
    releaseDetachedChild(gatewayState, childId);
    released += 1;
  }
  return released;
}

export function releaseDetachedChild(gatewayState: GatewayState, childId: string): void {
  gatewayState.host.onDebug?.(`release detached live child publisher session=${childId}`);
  cleanupSessionRuntime(gatewayState, childId, {
    clearCommandInbox: false,
    notifyIndexRemoved: false,
  });
}

export function disposeSession(
  gatewayState: GatewayState,
  sessionId: string,
  options: { deleted?: boolean } = {},
): void {
  cleanupSessionRuntime(gatewayState, sessionId, {
    clearCommandInbox: false,
    notifyIndexRemoved: options.deleted === true,
  });
}

export async function releaseSessionProjection(
  gatewayState: GatewayState,
  sessionId: string,
): Promise<void> {
  const opening = gatewayState.historyOpenings.get(sessionId);
  const hydration = gatewayState.hydrationInFlight.get(sessionId);
  disposeSession(gatewayState, sessionId);
  await Promise.allSettled([opening?.history, opening?.finished, hydration]);
  disposeSession(gatewayState, sessionId);
}

export async function finishSessionRelease(
  gatewayState: GatewayState,
  sessionId: string,
): Promise<void> {
  await gatewayState.inbox.resetReleasedSession(sessionId);
  disposeSession(gatewayState, sessionId);
}

export function forgetIndexedSession(gatewayState: GatewayState, sessionId: string): void {
  for (const workspaceId of gatewayState.indexPublishers.keys()) {
    if (gatewayState.indexPublishers.get(workspaceId)?.removeSession(sessionId))
      flushIndex(gatewayState, workspaceId);
  }
}

export function deactivateSession(gatewayState: GatewayState, sessionId: string): void {
  cleanupSessionRuntime(gatewayState, sessionId, {
    clearCommandInbox: true,
    notifyIndexRemoved: false,
  });
}

export function assertSessionRuntimeDeactivatable(
  gatewayState: GatewayState,
  sessionId: string,
): void {
  if (!gatewayState.inbox.hasPinnedSessionState(sessionId)) return;
  throw new Error(`Session command inbox is still pinned: ${sessionId}`);
}

export function hasConversationSubscribers(gatewayState: GatewayState, sessionId: string): boolean {
  return gatewayState.publishers.get(sessionId)?.hasSubscribers() ?? false;
}

export function collectMemoryDiagnostics(gatewayState: GatewayState): Record<string, number> {
  return {
    publishers: gatewayState.publishers.size,
    detachedLive: gatewayState.detachedLiveSessions.size,
    detachedTerminal: gatewayState.detachedTerminalAt.size,
    rawSeqStates: gatewayState.rawSequenceStates.size,
    hydrations: gatewayState.hydrationInFlight.size,
    historyOpenings: gatewayState.historyOpenings.size,
    binaryCacheEntries: gatewayState.binaryReadCache.size,
    binaryCacheBytes: gatewayState.binaryReadCacheBytes,
  };
}

export function cleanupSessionRuntime(
  gatewayState: GatewayState,
  sessionId: string,
  options: { clearCommandInbox: boolean; notifyIndexRemoved: boolean },
): void {
  if (options.clearCommandInbox) {
    // 清掉 in-flight/live 命令会破坏幂等与 FIFO。resident facts 已在回收前
    // 拦截；若这里仍命中，必须在拆 publisher 之前失败，不能留下半清状态。
    assertSessionRuntimeDeactivatable(gatewayState, sessionId);
  }
  rejectProjectionEventWaiters(
    gatewayState,
    sessionId,
    new ProjectionEventCommitWaitError(
      "fault.projectionEventCommit.disposed",
      `conversation session disposed while waiting for projection event commit: ${sessionId}`,
    ),
  );
  gatewayState.attachmentUploads.clearSession(sessionId);
  for (const [key, entry] of gatewayState.binaryReadCache) {
    if (entry.sessionId === sessionId) deleteBinaryReadCacheEntry(gatewayState, key);
  }
  if (options.notifyIndexRemoved) {
    // 先取 workspaceId（会话 record 还在时），把 session.removed 推给列表订阅者。
    try {
      const workspaceId = gatewayState.host.getSessionWorkspaceId?.(sessionId) ?? null;
      if (workspaceId !== null) {
        const indexPublisher = gatewayState.indexPublishers.get(workspaceId);
        // 无订阅者时也必须先更新 projection，避免已有 publisher 在下次
        // subscribe 的 snapshot 中复活已删除会话；flushIndex 对空订阅自然 no-op。
        if (indexPublisher?.removeSession(sessionId)) {
          flushIndex(gatewayState, workspaceId);
        }
      }
    } catch (error) {
      gatewayState.host.onError?.("v4.sessionsIndex.remove", error);
    }
  }
  gatewayState.indexFanoutThrottle.clearSession(sessionId);
  for (const [routeKey, state] of gatewayState.flushStates) {
    if (state.sessionId !== sessionId) continue;
    if (state.timer) clearTimeout(state.timer);
    gatewayState.flushStates.delete(routeKey);
  }
  gatewayState.publishers.delete(sessionId);
  gatewayState.hydratedSessions.delete(sessionId);
  const hydrationBuffer = gatewayState.hydrationBuffers.get(sessionId);
  if (hydrationBuffer) hydrationBuffer.cancelled = true;
  gatewayState.hydrationBuffers.delete(sessionId);
  gatewayState.hydrationInFlight.delete(sessionId);
  gatewayState.readyFlights.delete(sessionId);
  gatewayState.historyOpenings.get(sessionId)?.cancel();
  gatewayState.rawSequenceStates.delete(sessionId);
  if (options.clearCommandInbox) gatewayState.inbox.clearSession(sessionId);
  gatewayState.telemetryNormalizer.clearSession(sessionId);
  gatewayState.detachedLiveSessions.delete(sessionId);
  gatewayState.projectionFaultedSessions.delete(sessionId);
  // detached child 归属清理：自己作为 child 从父表摘除；作为父则连带释放没有 record 的 child。
  gatewayState.detachedTerminalAt.delete(sessionId);
  const parentId = gatewayState.detachedChildParent.get(sessionId);
  if (parentId !== undefined) {
    gatewayState.detachedChildParent.delete(sessionId);
    const siblings = gatewayState.detachedChildrenByParent.get(parentId);
    siblings?.delete(sessionId);
    if (siblings && siblings.size === 0) gatewayState.detachedChildrenByParent.delete(parentId);
  }
  const children = gatewayState.detachedChildrenByParent.get(sessionId);
  if (children) {
    gatewayState.detachedChildrenByParent.delete(sessionId);
    for (const childId of children) {
      gatewayState.detachedChildParent.delete(childId);
      if (gatewayState.host.sessionExists(childId)) continue;
      releaseDetachedChild(gatewayState, childId);
    }
  }
}

export function dispose(gatewayState: GatewayState): void {
  gatewayState.disposed = true;
  for (const sessionId of gatewayState.projectionEventCommitWaiters.keys()) {
    rejectProjectionEventWaiters(
      gatewayState,
      sessionId,
      new ProjectionEventCommitWaitError(
        "fault.projectionEventCommit.gatewayDisposed",
        "conversation gateway disposed while waiting for projection event commit",
      ),
    );
  }
  clearInterval(gatewayState.attachmentPruneTimer);
  gatewayState.indexFanoutThrottle.clear();
  gatewayState.attachmentUploads.clear();
  gatewayState.binaryReadCache.clear();
  gatewayState.binaryReadCacheBytes = 0;
  for (const state of gatewayState.flushStates.values()) {
    if (state.timer) clearTimeout(state.timer);
  }
  gatewayState.flushStates.clear();
  gatewayState.publishers.clear();
  gatewayState.hydratedSessions.clear();
  for (const buffer of gatewayState.hydrationBuffers.values()) buffer.cancelled = true;
  gatewayState.hydrationBuffers.clear();
  gatewayState.hydrationInFlight.clear();
  gatewayState.readyFlights.clear();
  for (const opening of gatewayState.historyOpenings.values()) opening.cancel();
  gatewayState.historyOpenings.clear();
  gatewayState.rawSequenceStates.clear();
  gatewayState.telemetryEventIds.clear();
  gatewayState.detachedLiveSessions.clear();
  gatewayState.detachedChildParent.clear();
  gatewayState.detachedChildrenByParent.clear();
  gatewayState.detachedTerminalAt.clear();
  gatewayState.projectionFaultedSessions.clear();
  gatewayState.indexPublishers.dispose();
  gatewayState.configPublishers.clear();
  gatewayState.pausedConnections.clear();
}
