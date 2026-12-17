import type {
  AssistantFeedbackUpdatedPayload,
  ModelNetworkStatusPayload,
  SessionEvent,
  StreamRecoveryRetryStartedPayload,
  StreamRecoveryStartedPayload,
} from "@ling/contracts";
import type {
  ApiRetryState,
  AssistantTextRow,
  ConversationDelta,
  ReasoningRow,
} from "@ling/shared/ling-protocol-v4";
import { type CanonicalAssistantSegmentFact } from "./event-normalizer.js";
import { ProjectionState } from "./product-state.js";
import {
  acceptsActiveModelEvent,
  turnIdOf,
  ms,
  controlPatch,
  isRunning,
  findRow,
  allocateRow,
} from "./product-rows.js";
import {
  positiveInteger,
  nonNegativeInteger,
  modelRetryReasonCode,
  streamRecoveryReasonCode,
} from "./product-shared.js";
import {
  closeOpenToolRows,
  openToolRow,
  appendStreamingToolInput,
  flushStreamingToolInput,
  finalizeStreamingToolInput,
} from "./product-tools.js";

// ── 流式输出 ──

export function onModelNetworkStatus(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  if (!acceptsActiveModelEvent(projectionState, event)) return [];
  const payload = event.payload as ModelNetworkStatusPayload;
  switch (payload.type) {
    case "model_retry_scheduled": {
      const attempt = positiveInteger(payload.attempt, 1);
      const maxAttempts = Math.max(positiveInteger(payload.maxAttempts, attempt + 1), attempt + 1);
      return setApiRetry(projectionState, {
        attempt,
        maxAttempts,
        nextRetryAt: ms(event) + nonNegativeInteger(payload.delayMs, 0),
        reasonCode: modelRetryReasonCode(payload.reason),
      });
    }
    case "model_request_started":
      if (payload.streamRecovery) {
        return setApiRetry(
          projectionState,
          streamRecoveryApiRetry(
            payload.streamRecovery.retryNumber,
            payload.streamRecovery.maxRetries,
            ms(event),
            projectionState.snapshot.control.apiRetry?.reasonCode ??
              "fault.network.sseDisconnected",
          ),
        );
      }
      // adapter attempt=2+ 只说明重试请求已发出，不代表连接恢复；
      // 保持当前状态，等首个有效 text/reasoning/tool 进展再清理，避免标签闪退。
      return positiveInteger(payload.attempt, 1) <= 1 ? setApiRetry(projectionState, null) : [];
    case "model_request_completed":
      return setApiRetry(projectionState, null);
    case "model_request_failed":
      return payload.retryable ? [] : setApiRetry(projectionState, null);
    case "model_stream_stalled":
    // 准入等待的两端是 runtime 观测，不是 UI 状态：
    // 不映射成重试/等待标签。
    case "model_request_queued":
    case "model_request_admitted":
      return [];
  }
}

export function onStreamRecoveryStarted(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  if (!acceptsActiveModelEvent(projectionState, event)) return [];
  const payload = event.payload as StreamRecoveryStartedPayload;
  return setApiRetry(
    projectionState,
    streamRecoveryApiRetry(
      payload.retryNumber,
      payload.maxRetries,
      ms(event),
      streamRecoveryReasonCode(payload.failureKind),
    ),
  );
}

export function onStreamRecoveryTailDiscarded(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  if (!acceptsActiveModelEvent(projectionState, event)) return [];
  return [
    ...closeStreamingRows(projectionState, "interrupted"),
    ...closeOpenToolRows(
      projectionState,
      event,
      "cancelled",
      (row) => row.status === "inputStreaming",
    ),
  ];
}

export function onStreamRecoveryRetryStarted(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  if (!acceptsActiveModelEvent(projectionState, event)) return [];
  const payload = event.payload as StreamRecoveryRetryStartedPayload;
  return setApiRetry(
    projectionState,
    streamRecoveryApiRetry(
      payload.retryNumber,
      payload.maxRetries,
      ms(event),
      projectionState.snapshot.control.apiRetry?.reasonCode ?? "fault.network.sseDisconnected",
    ),
  );
}

export function streamRecoveryApiRetry(
  retryNumber: number,
  maxRetriesValue: number,
  nextRetryAt: number,
  reasonCode: string,
): ApiRetryState {
  const attempt = positiveInteger(retryNumber, 1);
  const maxRetries = Math.max(positiveInteger(maxRetriesValue, attempt), attempt);
  return {
    attempt,
    maxAttempts: maxRetries + 1,
    nextRetryAt,
    reasonCode,
  };
}

export function setApiRetry(
  projectionState: ProjectionState,
  apiRetry: ApiRetryState | null,
): ConversationDelta[] {
  const current = projectionState.snapshot.control.apiRetry;
  if (
    current === apiRetry ||
    (current !== null &&
      apiRetry !== null &&
      current.attempt === apiRetry.attempt &&
      current.maxAttempts === apiRetry.maxAttempts &&
      current.nextRetryAt === apiRetry.nextRetryAt &&
      current.reasonCode === apiRetry.reasonCode)
  ) {
    return [];
  }
  return [
    {
      op: "state.updated",
      patch: controlPatch(projectionState, { apiRetry }),
    },
  ];
}

export function onModelStreaming(
  projectionState: ProjectionState,
  fact: CanonicalAssistantSegmentFact,
): ConversationDelta[] {
  const event = fact.event;
  // 迟到终态不复活：非运行期到达的流式事件一律拒收。
  // assistant 守恒：正文类拒收不是无害丢弃——投影建立晚于
  // TurnStarted（订阅中途建 publisher）时，整段回复会静默消失直到刷新
  // （「回复整段消失」的 live 向量）。计数暴露给 gateway：置 stale 标记，
  // 下次订阅强制重新 hydration 从持久事实补齐。
  if (!isRunning(projectionState)) {
    const dropped = fact.stream;
    if (
      dropped.kind === "text_start" ||
      dropped.kind === "text_delta" ||
      dropped.kind === "reasoning_start" ||
      dropped.kind === "reasoning_delta"
    ) {
      projectionState.droppedContentStreamEventCount += 1;
    }
    return [];
  }
  const payload = fact.stream;
  switch (payload.kind) {
    case "text_start":
      return openTextRow(projectionState, event, fact);
    case "text_delta": {
      const open =
        projectionState.streamingTextRowId === null
          ? openTextRow(projectionState, event, fact)
          : [];
      return [
        ...open,
        {
          op: "row.delta",
          rowId: projectionState.streamingTextRowId as number,
          path: "text",
          append: payload.delta,
        },
      ];
    }
    case "text_end":
      return closeTextRow(projectionState, "complete");
    case "reasoning_start":
      return openReasoningRow(projectionState, event, fact);
    case "reasoning_delta": {
      const open =
        projectionState.streamingReasoningRowId === null
          ? openReasoningRow(projectionState, event, fact)
          : [];
      return [
        ...open,
        {
          op: "row.delta",
          rowId: projectionState.streamingReasoningRowId as number,
          path: "text",
          append: payload.delta,
        },
      ];
    }
    case "reasoning_end":
      return closeReasoningRow(projectionState);
    case "tool_input_start":
      return openToolRow(projectionState, event, payload, fact.entityId);
    case "tool_input_delta": {
      return appendStreamingToolInput(projectionState, event, payload);
    }
    case "tool_input_end":
      return flushStreamingToolInput(projectionState, String(payload.toolCallId ?? ""));
    case "tool_call":
      return finalizeStreamingToolInput(projectionState, event, payload);
    default:
      return [];
  }
}

export function openTextRow(
  projectionState: ProjectionState,
  event: SessionEvent,
  fact: CanonicalAssistantSegmentFact,
): ConversationDelta[] {
  const close = closeTextRow(projectionState, "complete");
  const continuationRowId = projectionState.outputContinuationTextRowId;
  projectionState.outputContinuationTextRowId = null;
  const continuationRow =
    continuationRowId === null ? undefined : findRow(projectionState, continuationRowId);
  const currentTurnId = turnIdOf(projectionState, event);
  const lastVisibleRow = projectionState.snapshot.rows.window.at(-1);
  if (
    continuationRow?.kind === "assistantText" &&
    continuationRow.turnId === currentTurnId &&
    lastVisibleRow?.rowId === continuationRow.rowId
  ) {
    // runtime 的 output-token Continue 会为每次 provider 请求创建新的
    // assistantMessageId；旧投影因此把一句话拆成 history partial + 轮尾正文。length
    // 已经在 ModelComplete 上提供精确资格，这里只重新打开紧邻的同 turn text row，
    // 让外部 continuous/replayable 客户端都只观察到一条持续增长的 assistant。
    const {
      actions: _actions,
      assistantResponseId: _assistantResponseId,
      feedback: _feedback,
      ...continuedBase
    } = continuationRow;
    const row: AssistantTextRow = {
      ...continuedBase,
      entityId: fact.entityId,
      ...(fact.stream.assistantResponseId
        ? { assistantResponseId: fact.stream.assistantResponseId }
        : {}),
      state: "streaming",
    };
    projectionState.streamingTextRowId = row.rowId;
    projectionState.entityIdByRowId.set(row.rowId, fact.entityId);
    const previousMessageId = projectionState.messageIdByRowId.get(row.rowId);
    if (previousMessageId) {
      projectionState.outputContinuationRowIdByMessageId.set(previousMessageId, row.rowId);
    }
    if (fact.transcriptMessageId) {
      projectionState.messageIdByRowId.set(row.rowId, fact.transcriptMessageId);
    }
    return [...close, { op: "row.upserted", row }];
  }

  // 不变量：非 output-token Continue 的新段必然新 rowId；已有 streaming 行先收口。
  const row: AssistantTextRow = {
    ...allocateRow(projectionState, event, turnIdOf(projectionState, event), fact.entityId),
    kind: "assistantText",
    ...(fact.stream.assistantResponseId
      ? { assistantResponseId: fact.stream.assistantResponseId }
      : {}),
    text: "",
    state: "streaming",
  };
  projectionState.streamingTextRowId = row.rowId;
  projectionState.entityIdByRowId.set(row.rowId, fact.entityId);
  // forkAssistant 锚点：assistant 行 → 权威 messageId（provider 流首帧即带）。
  if (fact.transcriptMessageId) {
    projectionState.messageIdByRowId.set(row.rowId, fact.transcriptMessageId);
  }
  return [...close, { op: "row.appended", row }];
}

export function closeTextRow(
  projectionState: ProjectionState,
  state: "complete" | "interrupted",
): ConversationDelta[] {
  if (projectionState.streamingTextRowId === null) return [];
  const row = findRow(projectionState, projectionState.streamingTextRowId);
  projectionState.streamingTextRowId = null;
  if (row?.kind !== "assistantText") return [];
  return [{ op: "row.upserted", row: { ...row, state } }];
}

export function onAssistantFeedbackUpdated(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const payload = event.payload as AssistantFeedbackUpdatedPayload;
  // 一条消息有多个文字块时，live 与冷恢复都是一块一行；UI 从最后一个文字行读反馈，
  // 写到第一行会让反馈在多行时不显示（docs/chat/assistant-latest-part-actions.md）。
  const row = projectionState.snapshot.rows.window.findLast(
    (candidate): candidate is AssistantTextRow =>
      candidate.kind === "assistantText" && candidate.entityId === payload.entityId,
  );
  if (!row) return [];
  if (payload.feedback === null) {
    if (row.feedback === undefined) return [];
    const { feedback: _removedFeedback, ...withoutFeedback } = row;
    return [{ op: "row.upserted", row: withoutFeedback }];
  }
  if (row.feedback === payload.feedback) return [];
  return [{ op: "row.upserted", row: { ...row, feedback: payload.feedback } }];
}

export function openReasoningRow(
  projectionState: ProjectionState,
  event: SessionEvent,
  fact: CanonicalAssistantSegmentFact,
): ConversationDelta[] {
  const close = closeReasoningRow(projectionState);
  const row: ReasoningRow = {
    ...allocateRow(projectionState, event, turnIdOf(projectionState, event), fact.entityId),
    kind: "reasoning",
    // Bug 原因：canonical stream 已携带 assistant response 身份，但旧投影只在正文与工具行
    // 保存它，UI 因而无法把同 response 的 reasoning 确定性归入 CUA Group。
    ...(fact.stream.assistantResponseId
      ? { assistantResponseId: fact.stream.assistantResponseId }
      : {}),
    text: "",
    state: "streaming",
  };
  projectionState.streamingReasoningRowId = row.rowId;
  projectionState.entityIdByRowId.set(row.rowId, fact.entityId);
  return [...close, { op: "row.appended", row }];
}

export function closeReasoningRow(
  projectionState: ProjectionState,
  state: "complete" | "interrupted" = "complete",
): ConversationDelta[] {
  if (projectionState.streamingReasoningRowId === null) return [];
  const row = findRow(projectionState, projectionState.streamingReasoningRowId);
  projectionState.streamingReasoningRowId = null;
  if (row?.kind !== "reasoning") return [];
  return [{ op: "row.upserted", row: { ...row, state } }];
}

export function closeStreamingRows(
  projectionState: ProjectionState,
  state: "complete" | "interrupted",
): ConversationDelta[] {
  return [...closeTextRow(projectionState, state), ...closeReasoningRow(projectionState, state)];
}
