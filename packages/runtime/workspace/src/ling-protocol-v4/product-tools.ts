import type {
  SessionEvent,
  StreamingToolLedgerPayload,
  ToolCallErrorPayload,
  ToolCallProgressPayload,
  ToolCallResultPayload,
  ToolCallScheduledPayload,
  ToolCallStartedPayload,
} from "@ling/contracts";
import { DEFERRED_TOOL_CALL_NAME, CoreErrorType } from "@ling/contracts";
import { projectToolActivity } from "./product-projection-bash-progress.js";
import {
  LING_FILE_STREAMING_TOOL_INPUT_PREVIEW_MIN_INTERVAL_MS,
  extractPlanStepsFromToolInput,
  extractPlanStepsFromToolOutput,
  isLingFileStreamingToolInputPreviewTool,
} from "@ling/shared";
import type { ConversationDelta, ToolCallRow } from "@ling/shared/ling-protocol-v4";
import { shouldHideInvalidToolCallFromProduct } from "../tool-call-product-visibility.js";
import {
  parseListAppsSnapshot,
  readOfficialCuaAction,
  resolveCuaAppIdentity,
} from "./cua-app-snapshot.js";
import { type CanonicalModelStream } from "./event-normalizer.js";
import { buildToolOutput } from "./projection-rows.js";
import { ProjectionState } from "./product-state.js";
import {
  findToolRow,
  ms,
  findRow,
  allocateRow,
  turnIdOf,
  isMirroredSubagentToolEvent,
  acceptsActiveModelEvent,
  isRunning,
  recordHighspeedToolStarted,
  recordHighspeedToolEnded,
} from "./product-rows.js";
import { stringifyToolInput, toProtocolToolCallDisplay } from "./product-shared.js";

// turn 终态收口所有 foreground 未终态 tool row（迟到终态不复活由 isRunning 闸保证）；
// `only` 让 stream recovery 只收口未定稿的那一部分。
export function closeOpenToolRows(
  projectionState: ProjectionState,
  event: SessionEvent,
  status: "cancelled" | "error",
  only?: (row: ToolCallRow) => boolean,
): ConversationDelta[] {
  if (projectionState.openForegroundToolCallIds.size === 0) return [];
  const openRows: ToolCallRow[] = [];
  for (const toolCallId of projectionState.openForegroundToolCallIds) {
    const row = findToolRow(projectionState, toolCallId);
    // 派生索引不能成为第二份权威状态；收口前始终以当前 snapshot row 复核。
    if (!row || !isOpenForegroundToolRow(row)) continue;
    if (only && !only(row)) continue;
    openRows.push(row);
  }
  if (openRows.length === 0) return [];
  // Set 可能因迟到 reopen 改变插入顺序；rowId 单调递增，排序后保持旧 timeline delta 顺序。
  if (openRows.length > 1) {
    openRows.sort((left, right) => left.rowId - right.rowId);
  }
  const deltas: ConversationDelta[] = [];
  const closedToolCallIds = new Set<string>();
  for (const row of openRows) {
    const next: ToolCallRow = {
      ...row,
      status,
      inputText: `${row.inputText ?? ""}${takePendingStreamingToolInput(projectionState, row.toolCallId)}`,
      endedAt: ms(event),
    };
    delete next.approvalInteractionId;
    if (status === "error") {
      // executor 早退或事件缺失时，旧投影只在 stop 路径收口工具；
      // success/error turn 会留下运行态行，cold snapshot 缺 header 后被 UI 误判为 thinking。
      next.error = {
        code: "fault.runtime.toolLifecycleIncomplete",
        message: "Tool call ended without a terminal event.",
      };
    } else {
      delete next.error;
    }
    closedToolCallIds.add(row.toolCallId);
    deltas.push({ op: "row.upserted", row: next });
  }

  const pendingInteractions = projectionState.snapshot.pendingInteractions.filter(
    (interaction) =>
      !(
        (interaction.payload.kind === "permission" ||
          interaction.payload.kind === "userInput" ||
          interaction.payload.kind === "pluginInstall") &&
        typeof interaction.payload.toolCallId === "string" &&
        closedToolCallIds.has(interaction.payload.toolCallId)
      ),
  );
  if (pendingInteractions.length !== projectionState.snapshot.pendingInteractions.length) {
    deltas.push({ op: "state.updated", patch: { pendingInteractions } });
  }
  return deltas;
}

export function isOpenForegroundToolRow(row: ToolCallRow): boolean {
  return (
    row.backgrounded !== true &&
    (row.status === "inputStreaming" ||
      row.status === "pendingApproval" ||
      row.status === "running")
  );
}

export function updateToolIndexesAfterDeltas(
  projectionState: ProjectionState,
  deltas: readonly ConversationDelta[],
): void {
  for (const delta of deltas) {
    if (delta.op === "row.appended" || delta.op === "row.upserted") {
      if (delta.row.kind !== "toolCall") continue;
      if (isOpenForegroundToolRow(delta.row)) {
        projectionState.openForegroundToolCallIds.add(delta.row.toolCallId);
      } else {
        projectionState.openForegroundToolCallIds.delete(delta.row.toolCallId);
      }
      continue;
    }
    if (delta.op !== "row.removed") continue;
    for (const [toolCallId, rowId] of projectionState.toolRowIdByCallId) {
      if (rowId < delta.fromRowId) continue;
      // Bug 原因：rewind 过去只删 rows/message 索引，旧 toolCallId 仍会阻止新分支
      // 重新打开同 id 的流式工具；open tracker 也会留下已经不存在的 row。
      projectionState.toolRowIdByCallId.delete(toolCallId);
      projectionState.openForegroundToolCallIds.delete(toolCallId);
      projectionState.fileToolInputPreviewByCallId.delete(toolCallId);
    }
    pruneRemovedSubagentIndexes(projectionState);
  }
}

export function pruneRemovedSubagentIndexes(projectionState: ProjectionState): void {
  for (const [agentId, rowId] of projectionState.subagentRowIdByAgentId) {
    if (findRow(projectionState, rowId)?.kind === "subagent") continue;
    // Bug 原因：rewind 只重建 rowIndex，旧 agent alias 仍会被后续每次 subagent
    // materialization 枚举。仅在 row.removed 已应用后按权威 snapshot 清理一次，
    // 避免长会话随已删除历史持续增长；普通事件不会扫描该索引。
    projectionState.subagentRowIdByAgentId.delete(agentId);
  }
}

// ── tool call 状态机 ──

export function openToolRow(
  projectionState: ProjectionState,
  event: SessionEvent,
  payload: CanonicalModelStream,
  entityId?: string,
): ConversationDelta[] {
  const toolCallId = String(payload.toolCallId ?? "");
  if (
    toolCallId === "" ||
    shouldHideInvalidToolCallFromProduct(payload.toolName) ||
    projectionState.toolRowIdByCallId.has(toolCallId)
  ) {
    return [];
  }
  const row: ToolCallRow = {
    ...allocateRow(projectionState, event, turnIdOf(projectionState, event), toolCallId),
    kind: "toolCall",
    ...(payload.assistantResponseId ? { assistantResponseId: payload.assistantResponseId } : {}),
    toolCallId,
    toolName: payload.toolName ?? "",
    status: "inputStreaming",
    inputText: "",
  };
  projectionState.toolRowIdByCallId.set(toolCallId, row.rowId);
  if (isLingFileStreamingToolInputPreviewTool(row.toolName)) {
    projectionState.fileToolInputPreviewByCallId.set(toolCallId, {
      lastPublishedAt: null,
      pendingAppend: "",
    });
  }
  if (entityId) projectionState.entityIdByRowId.set(row.rowId, entityId);
  return [{ op: "row.appended", row }];
}

export function appendStreamingToolInput(
  projectionState: ProjectionState,
  event: SessionEvent,
  payload: CanonicalModelStream,
): ConversationDelta[] {
  const toolCallId = String(payload.toolCallId ?? "");
  const rowId = projectionState.toolRowIdByCallId.get(toolCallId);
  if (rowId === undefined || findToolRow(projectionState, toolCallId)?.input !== undefined)
    return [];
  const state = projectionState.fileToolInputPreviewByCallId.get(toolCallId);
  if (!state) {
    return [{ op: "row.delta", rowId, path: "inputText", append: payload.delta }];
  }

  state.pendingAppend += payload.delta;
  const now = ms(event);
  if (
    state.lastPublishedAt !== null &&
    now - state.lastPublishedAt < LING_FILE_STREAMING_TOOL_INPUT_PREVIEW_MIN_INTERVAL_MS
  ) {
    return [];
  }

  const append = state.pendingAppend;
  state.pendingAppend = "";
  state.lastPublishedAt = now;
  return append === "" ? [] : [{ op: "row.delta", rowId, path: "inputText", append }];
}

export function flushStreamingToolInput(
  projectionState: ProjectionState,
  toolCallId: string,
): ConversationDelta[] {
  const append = takePendingStreamingToolInput(projectionState, toolCallId);
  if (append === "") return [];
  const rowId = projectionState.toolRowIdByCallId.get(toolCallId);
  return rowId === undefined ? [] : [{ op: "row.delta", rowId, path: "inputText", append }];
}

export function takePendingStreamingToolInput(
  projectionState: ProjectionState,
  toolCallId: string,
): string {
  const state = projectionState.fileToolInputPreviewByCallId.get(toolCallId);
  projectionState.fileToolInputPreviewByCallId.delete(toolCallId);
  return state?.pendingAppend ?? "";
}

export function finalizeStreamingToolInput(
  projectionState: ProjectionState,
  event: SessionEvent,
  payload: CanonicalModelStream,
): ConversationDelta[] {
  const toolCallId = String(payload.toolCallId ?? "");
  if (toolCallId === "") return [];
  projectionState.fileToolInputPreviewByCallId.delete(toolCallId);
  if (shouldHideInvalidToolCallFromProduct(payload.toolName)) return [];
  const inputText = stringifyToolInput(payload.input);
  const existing = findToolRow(projectionState, toolCallId);
  // scheduled 或完整 tool_call 已定稿输入；迟到原始流不能覆盖执行身份。
  if (existing?.input !== undefined) return [];
  if (existing) {
    return [
      {
        op: "row.upserted",
        row: {
          ...existing,
          ...(payload.assistantResponseId
            ? { assistantResponseId: payload.assistantResponseId }
            : {}),
          toolName: existing.toolName || payload.toolName || "",
          inputText,
          input: payload.input,
        },
      },
    ];
  }

  const row: ToolCallRow = {
    ...allocateRow(projectionState, event, turnIdOf(projectionState, event), toolCallId),
    kind: "toolCall",
    ...(payload.assistantResponseId ? { assistantResponseId: payload.assistantResponseId } : {}),
    toolCallId,
    toolName: payload.toolName ?? "",
    status: "inputStreaming",
    inputText,
    input: payload.input,
  };
  projectionState.toolRowIdByCallId.set(toolCallId, row.rowId);
  return [{ op: "row.appended", row }];
}

export function onStreamingToolIdentity(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  if (isMirroredSubagentToolEvent(event) || !acceptsActiveModelEvent(projectionState, event))
    return [];
  const payload = event.payload as StreamingToolLedgerPayload;
  if (
    payload.status !== "tool_call_closed" ||
    payload.input === undefined ||
    payload.toolName === DEFERRED_TOOL_CALL_NAME ||
    shouldHideInvalidToolCallFromProduct(payload.toolName)
  )
    return [];
  const row = findToolRow(projectionState, String(payload.toolCallId));
  if (row?.toolName !== DEFERRED_TOOL_CALL_NAME) return [];
  // 断流恢复可能直接提交工具错误而不经过 scheduled；目标身份取 Core 已闭合的调用，
  // 只补齐包装行，不触发 scheduled 的 Todo 等业务更新，也不重置已有状态和错误。
  return [
    {
      op: "row.upserted",
      row: {
        ...row,
        toolName: payload.toolName,
        input: payload.input,
        inputText: stringifyToolInput(payload.input),
      },
    },
  ];
}

export function onToolCallScheduled(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  if (isMirroredSubagentToolEvent(event) || !isRunning(projectionState)) return [];
  const payload = event.payload as ToolCallScheduledPayload;
  const toolCallId = String(payload.toolCallId);
  projectionState.fileToolInputPreviewByCallId.delete(toolCallId);
  if (shouldHideInvalidToolCallFromProduct(payload.toolName)) return [];
  const inputText = stringifyToolInput(payload.input);
  const cuaAction = readOfficialCuaAction(payload.toolName);
  const cuaApp =
    cuaAction && cuaAction !== "list_apps"
      ? resolveCuaAppIdentity(payload.input, projectionState.latestListAppsSnapshot)
      : undefined;
  const existing = findToolRow(projectionState, toolCallId);
  const planDeltas = todoPlanDeltas(
    projectionState,
    event,
    extractPlanStepsFromToolInput({
      title: payload.toolName,
      kind: payload.toolName,
      input: payload.input,
    }),
  );
  if (existing) {
    // replayable 会过滤 row.delta(inputText)，定稿 upsert 必须携带完整 inputText。
    // 否则断线恢复只能看到结构化 input，丢失 v4 row 的输入文本终态。
    return [
      {
        op: "row.upserted",
        row: {
          ...existing,
          toolName: payload.toolName,
          ...(payload.assistantMessageId
            ? { assistantResponseId: String(payload.assistantMessageId) }
            : {}),
          inputText,
          input: payload.input,
          ...(cuaApp ? { cuaApp } : {}),
          ...(payload.display?.kind === "mcp_tool" ? { display: payload.display } : {}),
        },
      },
      ...planDeltas,
    ];
  }
  const row: ToolCallRow = {
    ...allocateRow(projectionState, event, turnIdOf(projectionState, event), toolCallId),
    kind: "toolCall",
    ...(payload.assistantMessageId
      ? { assistantResponseId: String(payload.assistantMessageId) }
      : {}),
    toolCallId,
    toolName: payload.toolName,
    status: "inputStreaming",
    inputText,
    input: payload.input,
    ...(cuaApp ? { cuaApp } : {}),
    ...(payload.display?.kind === "mcp_tool" ? { display: payload.display } : {}),
  };
  projectionState.toolRowIdByCallId.set(toolCallId, row.rowId);
  return [{ op: "row.appended", row }, ...planDeltas];
}

export function onToolCallActivity(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  if (isMirroredSubagentToolEvent(event) || !isRunning(projectionState)) return [];
  const payload = event.payload as ToolCallStartedPayload;
  recordHighspeedToolStarted(
    projectionState,
    turnIdOf(projectionState, event),
    String(payload.toolCallId),
    ms(event),
  );
  const row = findToolRow(projectionState, String(payload.toolCallId));
  if (!row) return [];
  return projectToolActivity(event, row);
}

/**
 * MCP `notifications/progress`（A8）→ 行上的 progress。只在 running 时写：
 * 终态之后迟到的进度通知不能把 success/error 行重新点亮；bash 的 stdout 字节进度不在这里消费。
 */
export function onToolCallProgress(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  if (isMirroredSubagentToolEvent(event) || !isRunning(projectionState)) return [];
  const payload = event.payload as ToolCallProgressPayload;
  const row = findToolRow(projectionState, String(payload.toolCallId));
  if (!row || row.status !== "running") return [];
  // 两个分支共用 ToolCallProgress：Bash 尾窗与 MCP 百分比必须分别投影，避免合并后互相覆盖。
  if (row.toolName === "Bash") return projectToolActivity(event, row);
  const total =
    typeof payload.total === "number" && Number.isFinite(payload.total) && payload.total > 0
      ? payload.total
      : undefined;
  const fraction =
    total !== undefined && typeof payload.progress === "number" && Number.isFinite(payload.progress)
      ? Math.min(1, Math.max(0, payload.progress / total))
      : undefined;
  const message =
    typeof payload.message === "string" && payload.message.trim().length > 0
      ? payload.message.trim().slice(0, 200)
      : undefined;
  if (fraction === undefined && message === undefined && total === undefined) return [];
  return [
    {
      op: "row.upserted",
      row: {
        ...row,
        progress: {
          ...(fraction !== undefined ? { fraction } : {}),
          ...(total !== undefined ? { total } : {}),
          ...(message !== undefined ? { message } : {}),
          updatedAt: ms(event),
        },
      },
    },
  ];
}

export function onToolCallResult(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  if (isMirroredSubagentToolEvent(event) || !isRunning(projectionState)) return [];
  const payload = event.payload as ToolCallResultPayload;
  const toolCallId = String(payload.toolCallId);
  recordHighspeedToolEnded(
    projectionState,
    turnIdOf(projectionState, event),
    toolCallId,
    ms(event),
    payload.duration,
  );
  const row = findToolRow(projectionState, toolCallId);
  if (!row) return [];
  const success = payload.result.success;
  if (success && readOfficialCuaAction(row.toolName) === "list_apps") {
    // 摘要身份必须来自 Agent 已观察到的成功事实；失败结果不能清空旧快照。
    const snapshot = parseListAppsSnapshot(payload.result.content, payload.result.display);
    if (snapshot) projectionState.latestListAppsSnapshot = snapshot;
  }
  const display = toProtocolToolCallDisplay(payload.result.display);
  const next: ToolCallRow = {
    ...row,
    status: success ? "success" : "error",
    // 终态清除运行中进度（R7）。
    progress: undefined,
    output: buildToolOutput(payload.result, toolCallId),
    ...(display ? { display } : {}),
    endedAt: ms(event),
  };
  if (!success) {
    next.error = {
      code: payload.result.error?.type ?? "fault.runtime.toolFailed",
      message: payload.result.error?.message ?? "Tool execution failed.",
    };
  }
  const planDeltas = success
    ? todoPlanDeltas(
        projectionState,
        event,
        extractPlanStepsFromToolOutput({
          title: row.toolName,
          kind: row.toolName,
          output: payload.result.content,
        }),
      )
    : [];
  return [{ op: "row.upserted", row: next }, ...planDeltas];
}

/**
 * TodoWrite 同时投影 live plan 与当前 goal iteration。
 * V4 之前只保留 tool row，右上角摘要无法在 live/cold 恢复后重建每轮 action/status。
 * 轮次只由 verifier boundary 推进；TodoWrite 只更新当前打开轮次，不能自行加一轮。
 */
export function todoPlanDeltas(
  projectionState: ProjectionState,
  event: SessionEvent,
  steps: ReturnType<typeof extractPlanStepsFromToolInput>,
): ConversationDelta[] {
  if (!steps) return [];
  const items = steps.map((step, index) => ({
    id: step.id || `todo-${index + 1}`,
    content: step.title,
    status:
      step.status === "in_progress"
        ? ("inProgress" as const)
        : step.status === "completed"
          ? ("completed" as const)
          : ("pending" as const),
  }));
  const updatedAt = ms(event);
  const goal = projectionState.snapshot.goal;
  if (!goal) {
    return [{ op: "state.updated", patch: { plan: { items, updatedAt } } }];
  }

  const iteration =
    goal.status === "verifying" || goal.status === "verified" || goal.status === "failed"
      ? Math.max(1, goal.iteration)
      : Math.max(1, goal.iteration + 1);
  const iterations = [
    ...goal.iterations.filter((entry) => entry.iteration !== iteration),
    { iteration, items, updatedAt },
  ].sort((left, right) => left.iteration - right.iteration);
  return [
    {
      op: "state.updated",
      patch: {
        goal: { ...goal, iterations },
        plan: { items, updatedAt },
      },
    },
  ];
}

export function onToolCallError(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  if (isMirroredSubagentToolEvent(event) || !isRunning(projectionState)) return [];
  const payload = event.payload as ToolCallErrorPayload;
  recordHighspeedToolEnded(
    projectionState,
    turnIdOf(projectionState, event),
    String(payload.toolCallId),
    ms(event),
  );
  const row = findToolRow(projectionState, String(payload.toolCallId));
  if (!row) return [];
  const cancelled =
    payload.error.type === CoreErrorType.ToolCancelled || payload.error.code === "TOOL_CANCELLED";
  return [
    {
      op: "row.upserted",
      row: {
        ...row,
        // Stop 会先产生 tool_cancelled，再产生 cancelled turn；若先把工具
        // 终态写成 error，后续只收口 running row 的 turn reducer 无法纠正为 stopped。
        status: cancelled ? "cancelled" : "error",
        progress: undefined,
        ...(cancelled
          ? { error: undefined }
          : { error: { code: payload.error.type, message: payload.error.message } }),
        endedAt: ms(event),
      },
    },
  ];
}
