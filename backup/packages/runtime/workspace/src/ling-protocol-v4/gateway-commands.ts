import type { ConversationSnapshot } from "@ling/shared/ling-protocol-v4";
import type {
  CommandAck,
  CommandEnvelope,
  CommandPayloadMap,
  ConversationRowTarget,
  CommandsQueryResult,
  ConversationInputIntent,
  QueueItem,
} from "@ling/shared/ling-protocol-v4";
import {
  PROTOCOL_V4_LIMITS,
  commandsQueryParamsSchema,
  commandsQueryResultSchema,
  parseCommandEnvelope,
} from "@ling/shared/ling-protocol-v4";
import { ConversationTopicPublisher } from "./conversation-topic-publisher.js";
import type { ConversationRowTargetAction } from "./product-projection.js";
import { GatewayState } from "./gateway-state.js";
import { scheduleFlush } from "./gateway-delivery.js";
import { ensurePublisher } from "./gateway-hydration.js";
import { getOrCreateRawSequenceState } from "./gateway-sequence.js";
import { publishCurrentSummaryToIndex } from "./gateway-index.js";
import { V4CommandNoopError, V4CommandNotImplementedError } from "./gateway-shared.js";

export function updateSharedContextImport(
  gatewayState: GatewayState,
  sessionId: string,
  source: ConversationSnapshot["sharedContextImport"],
): void {
  const publisher = gatewayState.publishers.get(sessionId);
  if (!publisher) return;
  publisher.seedSharedContextImport(source);
  for (const [routeKey, state] of gatewayState.flushStates) {
    if (state.sessionId === sessionId) scheduleFlush(gatewayState, routeKey, state, publisher);
  }
}

export function admitPendingInput(
  gatewayState: GatewayState,
  sessionId: string,
  envelope: CommandEnvelope,
  admittedAt: number,
): void {
  const publisher = ensurePublisher(gatewayState, sessionId);
  const snapshot = publisher.getSnapshot();
  if (
    snapshot.pendingCommands.some((command) => command.commandId === envelope.commandId) ||
    snapshot.queue.items.some((item) => item.sourceCommandId === envelope.commandId)
  )
    return;
  updatePendingInputs(gatewayState, sessionId, publisher, [
    ...snapshot.pendingCommands,
    {
      commandId: envelope.commandId,
      clientId: envelope.clientId,
      type: envelope.type,
      state: "accepted",
      at: admittedAt,
    },
  ]);
}

export function cancelPendingInput(
  gatewayState: GatewayState,
  sessionId: string,
  commandId: string,
): void {
  const publisher = gatewayState.publishers.get(sessionId);
  if (!publisher) return;
  const pending = publisher.getSnapshot().pendingCommands;
  const remaining = pending.filter((command) => command.commandId !== commandId);
  if (remaining.length !== pending.length)
    updatePendingInputs(gatewayState, sessionId, publisher, remaining);
}

export function updatePendingInputs(
  gatewayState: GatewayState,
  sessionId: string,
  publisher: ConversationTopicPublisher,
  pending: ConversationSnapshot["pendingCommands"],
): void {
  publisher.setPendingCommands(pending);
  const sequence = getOrCreateRawSequenceState(gatewayState, sessionId);
  sequence.lastTransportSeq = publisher.getSnapshot().seq;
  sequence.offset = sequence.lastTransportSeq - sequence.sourceEventSeq;
  for (const [routeKey, state] of gatewayState.flushStates) {
    if (state.sessionId === sessionId) scheduleFlush(gatewayState, routeKey, state, publisher);
  }
}

export async function handleCommand(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<CommandAck> {
  // READY 只存在于冷恢复窗口；正常命令直接进入 inbox，避免重复解析信封。
  if (gatewayState.readyFlights.size > 0) {
    const parsed = parseCommandEnvelope(rawParams);
    const sessionId = parsed.ok ? parsed.envelope.sessionId : null;
    const ready = sessionId === null ? undefined : gatewayState.readyFlights.get(sessionId);
    if (ready && sessionId !== null && !gatewayState.historyOpenings.has(sessionId)) await ready;
  }

  const outcome = await gatewayState.inbox.handle(rawParams);
  if (outcome.kind === "ack") return outcome.ack;
  let durableInputIntent: ConversationInputIntent | null = null;
  let settledAck: CommandAck | null = null;
  type CommandFinal = Parameters<typeof outcome.settle>[0];
  const reportError = (scope: string, error: unknown): void => {
    try {
      gatewayState.host.onError?.(scope, error);
    } catch {
      // 错误观察器不能反向破坏 command final 与 session FIFO 的收口。
    }
  };
  const settleOnce = (final: CommandFinal): CommandAck => {
    if (settledAck) return settledAck;
    const ack = {
      ...outcome.ack,
      ...final,
    };
    outcome.settle(final);
    settledAck = ack;
    return ack;
  };
  const cancelDurableInput = async (reason: string): Promise<void> => {
    if (!durableInputIntent) return;
    try {
      await gatewayState.host.cancelCommandInput?.(outcome.envelope, outcome.queueItemId, reason);
    } catch (cancelError) {
      // 原命令 ACK 必须保留真实执行结果；ledger cancel 失败单独告警，不能覆盖原错误。
      reportError("v4.command.input.cancel", cancelError);
    }
  };
  const releaseDurableInput = (
    final: Pick<CommandAck, "status" | "reasonCode" | "message" | "result">,
  ) => {
    if (!durableInputIntent || outcome.envelope.sessionId === null) return;
    try {
      gatewayState.inbox.releaseLiveInput(
        {
          sessionId: outcome.envelope.sessionId,
          commandId: durableInputIntent.sourceCommandId,
        },
        { ...outcome.ack, ...final },
      );
    } catch (releaseError) {
      reportError("v4.command.input.release", releaseError);
    }
  };
  try {
    const admission = {
      admissionSeq: outcome.admissionSeq,
      admittedAt: outcome.admittedAt,
      queueItemId: outcome.queueItemId,
    };
    const admissionPublisher =
      outcome.envelope.type === "createSession"
        ? new ConversationTopicPublisher(`pending-${outcome.envelope.commandId}`, "admission", {
            now: gatewayState.now,
          })
        : outcome.envelope.sessionId === null
          ? null
          : ensurePublisher(gatewayState, outcome.envelope.sessionId);
    if (outcome.envelope.type === "sendText") {
      const payload = outcome.envelope.payload as CommandPayloadMap["sendText"];
      if (payload.source?.kind === "plan") {
        const snapshot = admissionPublisher?.getSnapshot();
        const plan = snapshot?.plan;
        // 双击、其他窗口先发送或恢复期间切轮后，不能执行旧按钮绑定的清单。
        if (
          snapshot?.inputRouting.mode !== "startNow" ||
          snapshot.queue.items.length ||
          !plan ||
          plan.turnId !== payload.source.turnId ||
          plan.toolCallId !== payload.source.toolCallId ||
          !plan.items.some((item) => item.status !== "completed") ||
          payload.planEnabled !== false ||
          payload.mode === "plan" ||
          payload.requestedDelivery
        ) {
          return settleOnce({
            status: "failed",
            reasonCode: "fault.command.inputRejected",
            message: "This plan is no longer available for execution.",
          });
        }
      }
    }
    const admissionProjectionBytes = admissionPublisher?.measureInputAdmissionProjectionBytes(
      outcome.envelope,
      admission,
    );
    if (
      admissionProjectionBytes !== null &&
      admissionProjectionBytes !== undefined &&
      admissionProjectionBytes > PROTOCOL_V4_LIMITS.logicalFrameAssemblyMaxBytes
    ) {
      return settleOnce({
        status: "failed",
        reasonCode: "proto.payloadTooLarge",
        message: `conversation projection would exceed ${PROTOCOL_V4_LIMITS.logicalFrameAssemblyMaxBytes} bytes`,
      });
    }
    durableInputIntent =
      (await gatewayState.host.admitCommandInput?.(outcome.envelope, admission)) ?? null;
    if (durableInputIntent && outcome.envelope.sessionId !== null) {
      gatewayState.inbox.pinLiveInput(outcome.envelope.sessionId, durableInputIntent);
    }
    const result = await gatewayState.host.executeCommand(outcome.envelope, admission);
    // Bug 根因：首输入标题先于 deferred 提升发出，列表会过滤它；ACK 后若初始化/Hook
    // 尚未结束便没有下一事件。沿用成功执行边界补发当前摘要，不等待 TurnStarted。
    const admittedSessionId =
      result?.type === "createSession" ? result.sessionId : outcome.envelope.sessionId;
    if (admittedSessionId) publishCurrentSummaryToIndex(gatewayState, admittedSessionId);
    const final = {
      status: "accepted" as const,
      ...(result ? { result } : {}),
    };
    return settleOnce(final);
  } catch (error) {
    // noop 不是失败（同值切换收口）：不进 onError，noop ACK 返回。
    if (error instanceof V4CommandNoopError) {
      await cancelDurableInput(error.reasonCode);
      const final = {
        status: "noop" as const,
        reasonCode: error.reasonCode,
      };
      releaseDurableInput(final);
      return settleOnce(final);
    }
    reportError("v4.command.execute", error);
    // 携带 reasonCode 的领域错误（V4PromptRejectedError / heldQueueDispositionRequired 等）
    // 原样上行，客户端才能按 guard 错误码分流；否则归一 executionFailed。
    const domainReasonCode =
      typeof (error as { reasonCode?: unknown } | null)?.reasonCode === "string"
        ? String((error as { reasonCode: string }).reasonCode)
        : null;
    const final = {
      status: "failed" as const,
      reasonCode:
        error instanceof V4CommandNotImplementedError
          ? "fault.command.notImplemented"
          : (domainReasonCode ?? "fault.command.executionFailed"),
      message: error instanceof Error ? error.message : String(error),
    };
    await cancelDurableInput(final.reasonCode);
    releaseDurableInput(final);
    return settleOnce(final);
  } finally {
    if (!settledAck) {
      // publisher/measure/admission 任一同步异常过去会跳过 settle，
      // 导致相同 command 永久等待、同 session FIFO 也无法继续 admission。
      const final = {
        status: "failed" as const,
        reasonCode: "fault.command.executionFailed",
        message: "command admission terminated before a durable final was recorded",
      };
      releaseDurableInput(final);
      settleOnce(final);
    }
  }
}

export async function queryCommands(
  gatewayState: GatewayState,
  rawParams: unknown,
): Promise<CommandsQueryResult> {
  const params = commandsQueryParamsSchema.parse(rawParams);
  await Promise.all(
    params.commands.map((key) => {
      const ready =
        key.sessionId === null ? undefined : gatewayState.readyFlights.get(key.sessionId);
      return ready;
    }),
  );
  const results = await gatewayState.inbox.query(params.commands);
  return commandsQueryResultSchema.parse({
    results: results.map((item) => {
      const turn = commandTurn(gatewayState, item.key);
      return turn ? { ...item, turn } : item;
    }),
  });
}

/**
 * 修复原因：Host 只能在快照尾窗（60 行）里按 sourceCommandId 找 turnHeader，长回合的 header
 * 滚出窗口后 wait 拿到 unknown、审批匹配不到回合。投影内部快照保留全量行，由 owner 直接回答。
 * 取第一个匹配的 header，与客户端在尾窗中的匹配规则一致。
 */
export function commandTurn(
  gatewayState: GatewayState,
  key: { sessionId: string | null; commandId: string },
) {
  if (key.sessionId === null) return undefined;
  const header = gatewayState.publishers
    .get(key.sessionId)
    ?.getSnapshot()
    .rows.window.find((row) => row.kind === "turnHeader" && row.sourceCommandId === key.commandId);
  return header?.kind === "turnHeader" ? { turnId: header.turnId, state: header.state } : undefined;
}

export function getQueueItem(
  gatewayState: GatewayState,
  sessionId: string,
  queueItemId: string,
): QueueItem | null {
  const snapshot = gatewayState.publishers.get(sessionId)?.getSnapshot();
  const item = snapshot?.queue.items.find((candidate) => candidate.queueItemId === queueItemId);
  return item ?? null;
}

export function hasQueueItemKind(
  gatewayState: GatewayState,
  sessionId: string,
  kind: QueueItem["kind"],
): boolean {
  return Boolean(
    gatewayState.publishers
      .get(sessionId)
      ?.getSnapshot()
      .queue.items.some((candidate) => candidate.kind === kind),
  );
}

export function hasQueuedDelivery(
  gatewayState: GatewayState,
  sessionId: string,
  delivery: "guide" | "queue",
): boolean {
  return Boolean(
    gatewayState.publishers
      .get(sessionId)
      ?.getSnapshot()
      .queue.items.some((candidate) => candidate.delivery.admitted === delivery),
  );
}

export function getQueueLength(gatewayState: GatewayState, sessionId: string): number {
  return gatewayState.publishers.get(sessionId)?.getSnapshot().queue.items.length ?? 0;
}

export function hasResidencyBlockingCommands(
  gatewayState: GatewayState,
  sessionId: string,
): boolean {
  return (
    getQueueLength(gatewayState, sessionId) > 0 ||
    gatewayState.inbox.hasPinnedSessionState(sessionId)
  );
}

export function getQueueHead(
  gatewayState: GatewayState,
  sessionId: string,
): {
  autoDrain: boolean;
  dispatchState: QueueItem["dispatch"]["state"];
  editLocked: boolean;
  kind: QueueItem["kind"];
  queueItemId: string;
  text: string;
} | null {
  const snapshot = gatewayState.publishers.get(sessionId)?.getSnapshot();
  const item = snapshot?.queue.items[0];
  if (!snapshot || !item) return null;
  return {
    autoDrain: snapshot.queue.autoDrain,
    dispatchState: item.dispatch.state,
    editLocked: item.editLock !== undefined,
    kind: item.kind,
    queueItemId: item.queueItemId,
    text: item.text,
  };
}

export function getInputRoutingMode(
  gatewayState: GatewayState,
  sessionId: string,
): "startNow" | "enqueue" | "guide" | "reject" | "choice" | null {
  return gatewayState.publishers.get(sessionId)?.getSnapshot().inputRouting.mode ?? null;
}

export function getSessionFollowupMode(
  gatewayState: GatewayState,
  sessionId: string,
): "queue" | "guide" | null {
  return gatewayState.publishers.get(sessionId)?.getSnapshot().config.followupMode ?? null;
}

export function getMessageIdForRow(
  gatewayState: GatewayState,
  sessionId: string,
  rowId: number,
): string | null {
  return gatewayState.publishers.get(sessionId)?.getMessageIdForRow(rowId) ?? null;
}

export function resolveRowActionTarget(
  gatewayState: GatewayState,
  sessionId: string,
  target: ConversationRowTarget,
  action: ConversationRowTargetAction,
) {
  return gatewayState.publishers.get(sessionId)?.resolveRowActionTarget(target, action) ?? null;
}

export function getMessageIdsForTurnRow(
  gatewayState: GatewayState,
  sessionId: string,
  rowId: number,
): string[] {
  return gatewayState.publishers.get(sessionId)?.getMessageIdsForTurnRow(rowId) ?? [];
}

export function isLatestAssistantSegmentRow(
  gatewayState: GatewayState,
  sessionId: string,
  rowId: number,
): boolean | null {
  return gatewayState.publishers.get(sessionId)?.isLatestAssistantSegmentRow(rowId) ?? null;
}

export function resolveStableForkCandidate(
  gatewayState: GatewayState,
  sessionId: string,
  rowId: number,
) {
  return gatewayState.publishers.get(sessionId)?.resolveStableForkCandidate(rowId) ?? null;
}

export function isLatestRetryAssistantRow(
  gatewayState: GatewayState,
  sessionId: string,
  rowId: number,
): boolean | null {
  return gatewayState.publishers.get(sessionId)?.isLatestRetryAssistantRow(rowId) ?? null;
}

export function isLatestEditableUserRow(
  gatewayState: GatewayState,
  sessionId: string,
  rowId: number,
): boolean | null {
  return gatewayState.publishers.get(sessionId)?.isLatestEditableUserRow(rowId) ?? null;
}

export function getTurnIdForRow(
  gatewayState: GatewayState,
  sessionId: string,
  rowId: number,
): string | null {
  return gatewayState.publishers.get(sessionId)?.getTurnIdForRow(rowId) ?? null;
}

export function getTurnRewindAnchor(
  gatewayState: GatewayState,
  sessionId: string,
  rowId: number,
): string | null {
  return gatewayState.publishers.get(sessionId)?.getTurnRewindAnchor(rowId) ?? null;
}
