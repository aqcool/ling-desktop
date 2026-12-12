import type { SessionEvent } from "@ling/contracts";
import type {
  AssistantTextRow,
  ConversationDelta,
  ConversationRow,
  ConversationSnapshot,
  GoalState,
  SessionControl,
  StatePatch,
  SubagentRow,
  ToolCallRow,
  TurnHeaderRow,
  TurnWorkSegment,
} from "@ling/shared/ling-protocol-v4";
import { type CanonicalOpenSegmentIdentity } from "./event-normalizer.js";
import { availabilityContextOf, computeInputRouting } from "./projection-state.js";
import { ProjectionState } from "./product-state.js";
import { TransactionalMap } from "./product-shared.js";

export function acceptsActiveModelEvent(
  projectionState: ProjectionState,
  event: SessionEvent,
): boolean {
  if (!isRunning(projectionState)) return false;
  // stop/新一轮后旧请求可能迟到；仅凭 session 级状态会让旧 turn 的
  // retry/progress 覆盖当前输入栏。当前 runtime turn 已知时必须按 turnId 隔离。
  return (
    projectionState.currentTurnId === null ||
    event.turnId === undefined ||
    String(event.turnId) === projectionState.currentTurnId
  );
}

// ── 内部工具 ──

// goal 传 undefined = 不动 goal；传 null/对象 = 随本 patch 一并替换。
// queue 传 undefined = 不动 queue；held 派生（heldQueueInputRequiresChoice）依赖
// queue.items.length + autoDrain，所以 control/queue 变化时同步重算 inputRouting。
// availability 不在这里算：它在物化时从本事件归约后的完整状态派生（materializeCommandRowActions）。
export function controlPatch(
  projectionState: ProjectionState,
  control: Partial<SessionControl>,
  goal?: GoalState | null,
  queue?: ConversationSnapshot["queue"],
): StatePatch {
  const next: SessionControl = { ...projectionState.snapshot.control, ...control };
  const context = availabilityContextOf({
    control: next,
    goal: goal === undefined ? projectionState.snapshot.goal : goal,
    queue: queue ?? projectionState.snapshot.queue,
    pendingInteractions: projectionState.snapshot.pendingInteractions,
  });
  return {
    control: next,
    ...(goal === undefined ? {} : { goal }),
    ...(queue === undefined ? {} : { queue }),
    inputRouting: computeInputRouting(context, projectionState.snapshot.config.followupMode),
  };
}

// queue 单独变化时的 patch：queue 长度/autoDrain 影响 held 派生 → 同步重算 inputRouting。
export function queuePatch(
  projectionState: ProjectionState,
  queue: ConversationSnapshot["queue"],
): StatePatch {
  const context = availabilityContextOf({ ...projectionState.snapshot, queue });
  return {
    queue,
    inputRouting: computeInputRouting(context, projectionState.snapshot.config.followupMode),
  };
}

export function upsertTurnHeader(
  projectionState: ProjectionState,
  event: SessionEvent,
  state: "completedSuccess" | "completedInterrupted" | "failed",
  activeMs?: number,
  historyRoundCount?: number,
  highspeedTiming?: {
    modelDurationMs: number;
    toolDurationMs: number;
    otherDurationMs: number;
  },
): ConversationDelta[] {
  const row = turnHeaderForEvent(projectionState, event);
  if (!row) return [];
  const endedAt = ms(event);
  return [
    {
      op: "row.upserted",
      row: {
        ...row,
        state,
        endedAt,
        ...(activeMs !== undefined ? { activeMs } : {}),
        ...highspeedTiming,
        ...(historyRoundCount !== undefined ? { historyRoundCount } : {}),
        ...(row.workSegments
          ? {
              workSegments: completeWorkSegments(row.workSegments, endedAt),
            }
          : {}),
      },
    },
  ];
}

export function recordHighspeedToolStarted(
  projectionState: ProjectionState,
  turnId: string,
  toolCallId: string,
  startedAt: number,
): void {
  const intervals = projectionState.highspeedToolIntervalsByTurnId.get(turnId) ?? new Map();
  intervals.set(toolCallId, { startedAt });
  projectionState.highspeedToolIntervalsByTurnId.set(turnId, intervals);
}

export function recordHighspeedToolEnded(
  projectionState: ProjectionState,
  turnId: string,
  toolCallId: string,
  endedAt: number,
  durationMs?: number,
): void {
  const intervals = projectionState.highspeedToolIntervalsByTurnId.get(turnId) ?? new Map();
  const existing = intervals.get(toolCallId);
  const startedAt = existing?.startedAt ?? Math.max(0, endedAt - Math.max(0, durationMs ?? 0));
  intervals.set(toolCallId, {
    startedAt,
    endedAt: Math.max(
      startedAt,
      existing && durationMs !== undefined ? startedAt + durationMs : endedAt,
    ),
  });
  projectionState.highspeedToolIntervalsByTurnId.set(turnId, intervals);
}

export function highspeedTimingForTurn(
  projectionState: ProjectionState,
  turnId: string,
  activeMs?: number,
): { modelDurationMs: number; toolDurationMs: number; otherDurationMs: number } | undefined {
  const modelDurationMs = projectionState.highspeedModelDurationByTurnId.get(turnId);
  const intervals = projectionState.highspeedToolIntervalsByTurnId.get(turnId);
  if (modelDurationMs === undefined && intervals === undefined) return undefined;
  const sorted = [...(intervals?.values() ?? [])]
    .filter((interval) => interval.endedAt !== undefined)
    .sort((left, right) => left.startedAt - right.startedAt);
  let toolDurationMs = 0;
  let unionEnd = -1;
  for (const interval of sorted) {
    const start = Math.max(0, interval.startedAt);
    const end = Math.max(start, interval.endedAt ?? start);
    if (start > unionEnd) toolDurationMs += end - start;
    else if (end > unionEnd) toolDurationMs += end - unionEnd;
    unionEnd = Math.max(unionEnd, end);
  }
  const model = Math.max(0, modelDurationMs ?? 0);
  const otherDurationMs = Math.max(
    0,
    (activeMs ?? model + toolDurationMs) - model - toolDurationMs,
  );
  projectionState.highspeedModelDurationByTurnId.delete(turnId);
  projectionState.highspeedToolIntervalsByTurnId.delete(turnId);
  return { modelDurationMs: model, toolDurationMs, otherDurationMs };
}

export function openGuidedWorkSegment(
  projectionState: ProjectionState,
  event: SessionEvent,
  triggerEntityId: string,
): ConversationDelta[] {
  const row = turnHeaderForEvent(projectionState, event);
  if (!row || row.executionKind === "controlOnly") return [];
  const startedAt = ms(event);
  const existingSegments: TurnWorkSegment[] = row.workSegments ?? [
    {
      segmentId: `${row.turnId}:initial`,
      startedAt: row.startedAt,
    },
  ];
  // 旧 UI 为整个 product turn 只维护一个折叠状态，accepted guide 只能
  // 作为普通行插入，无法恢复独立工作区。分段边界必须由 CLI 记录，React 不能按邻接行猜。
  const workSegments = [
    ...completeWorkSegments(existingSegments, startedAt),
    {
      segmentId: triggerEntityId,
      triggerEntityId,
      startedAt,
    },
  ];
  return [{ op: "row.upserted", row: { ...row, workSegments } }];
}

export function completeWorkSegments(
  segments: readonly TurnWorkSegment[],
  endedAt: number,
): TurnWorkSegment[] {
  return segments.map((segment, index) =>
    index === segments.length - 1 && segment.endedAt === undefined
      ? {
          ...segment,
          endedAt,
          activeMs: Math.max(0, endedAt - segment.startedAt),
        }
      : segment,
  );
}

export function turnHeaderForEvent(
  projectionState: ProjectionState,
  event: SessionEvent,
): TurnHeaderRow | undefined {
  const rowId = projectionState.turnHeaderRowIdByTurnId.get(turnIdOf(projectionState, event));
  if (rowId === undefined) return undefined;
  const row = findRow(projectionState, rowId);
  return row?.kind === "turnHeader" ? row : undefined;
}

export function markStableForkAssistant(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const turnId = turnIdOf(projectionState, event);
  const rows = projectionState.snapshot.rows.window;
  const headerRowId = projectionState.turnHeaderRowIdByTurnId.get(turnId);
  const headerIndex =
    headerRowId === undefined ? undefined : projectionState.rowIndexById.get(headerRowId);
  const startIndex = headerIndex === undefined ? 0 : headerIndex + 1;
  let row: AssistantTextRow | undefined;
  // 性能问题根因：旧实现每个成功 turn 都复制并反转完整历史 rows，冷恢复会累积为
  // 近似 O(turns * rows) 的分配与扫描。当前 turn 的行只会出现在自身 header 之后。
  for (let index = rows.length - 1; index >= startIndex; index -= 1) {
    const candidate = rows[index];
    if (candidate?.kind !== "assistantText" || candidate.turnId !== turnId) continue;
    row = candidate;
    break;
  }
  if (!row || !projectionState.messageIdByRowId.has(row.rowId)) return [];
  return [
    {
      op: "row.upserted",
      row: {
        ...row,
        state: "complete",
        actions: { ...row.actions, canFork: true },
      },
    },
  ];
}

export function isRunning(projectionState: ProjectionState): boolean {
  const phase = projectionState.snapshot.control.phase;
  return phase === "running" || phase === "prewarming";
}

export function isMirroredSubagentToolEvent(event: SessionEvent): boolean {
  const payload = event.payload as unknown as Record<string, unknown>;
  // Bug 原因：child tool lifecycle 会镜像到父 runtime，但它不是父 session 的工具事实。
  // V4 过去把 mirror 当普通 ToolCallRow，导致 main timeline 展示 child 的 Read/Bash，
  // 并让 replayable snapshot 同样带上脏 row。完整工具历史只应由 child topic 物化。
  return payload.source === "subagent";
}

export function openAssistantSegments(
  projectionState: ProjectionState,
): Partial<Record<"text" | "reasoning", CanonicalOpenSegmentIdentity>> {
  const segments: Partial<Record<"text" | "reasoning", CanonicalOpenSegmentIdentity>> = {};
  const text = openSegmentIdentity(projectionState, projectionState.streamingTextRowId);
  const reasoning = openSegmentIdentity(projectionState, projectionState.streamingReasoningRowId);
  if (text) segments.text = text;
  if (reasoning) segments.reasoning = reasoning;
  return segments;
}

export function openSegmentIdentity(
  projectionState: ProjectionState,
  rowId: number | null,
): CanonicalOpenSegmentIdentity | null {
  if (rowId === null) return null;
  const entityId = projectionState.entityIdByRowId.get(rowId);
  if (!entityId) return null;
  return {
    entityId,
    transcriptMessageId: projectionState.messageIdByRowId.get(rowId) ?? null,
  };
}

export function allocateRow(
  projectionState: ProjectionState,
  event: SessionEvent,
  turnId: string,
  entityId = String(event.id),
) {
  const rowId = projectionState.nextRowId++;
  projectionState.entityIdByRowId.set(rowId, entityId);
  return {
    rowId,
    turnId,
    entityId,
    productTurnId: turnId,
    visibility: "visible" as const,
    createdAt: ms(event),
    createdAtSeq: event.sequenceNumber,
  };
}

export function turnIdOf(projectionState: ProjectionState, event: SessionEvent): string {
  const runtimeTurnId = String(event.turnId ?? projectionState.currentTurnId ?? "turn-unknown");
  // queue drain 切轮后，同一 runtimeTurn 的后续事件行归入最新 productTurn。
  return projectionState.productTurnIdByRuntimeTurnId.get(runtimeTurnId) ?? runtimeTurnId;
}

export function ms(event: SessionEvent): number {
  return event.timestamp.getTime();
}

export function findRow(
  projectionState: ProjectionState,
  rowId: number,
): ConversationRow | undefined {
  const index = projectionState.rowIndexById.get(rowId);
  return index === undefined ? undefined : projectionState.snapshot.rows.window[index];
}

export function updateRowIndexAfterImmutableApply(
  projectionState: ProjectionState,
  previousRowsLength: number,
  deltas: readonly ConversationDelta[],
): void {
  if (deltas.some((delta) => delta.op === "row.removed")) {
    // 重建的索引直接用 TransactionalMap：之后的原子事件共享它，而不是先退回普通 Map 再复制一次。
    projectionState.rowIndexById = new TransactionalMap<number, number>(
      projectionState.snapshot.rows.window.map((row, index) => [row.rowId, index]),
    );
    return;
  }
  let nextIndex = previousRowsLength;
  for (const delta of deltas) {
    if (delta.op !== "row.appended") continue;
    projectionState.rowIndexById.set(delta.row.rowId, nextIndex);
    nextIndex += 1;
  }
}

export function findToolRow(
  projectionState: ProjectionState,
  toolCallId: string,
): ToolCallRow | undefined {
  const rowId = projectionState.toolRowIdByCallId.get(toolCallId);
  if (rowId === undefined) return undefined;
  const row = findRow(projectionState, rowId);
  return row?.kind === "toolCall" ? row : undefined;
}

export function findSubagentRow(
  projectionState: ProjectionState,
  agentId: string,
): SubagentRow | undefined {
  const rowId = projectionState.subagentRowIdByAgentId.get(agentId);
  if (rowId === undefined) return undefined;
  const row = findRow(projectionState, rowId);
  return row?.kind === "subagent" ? row : undefined;
}

export function findSubagentLifecycleRow(
  projectionState: ProjectionState,
  agentId: string,
  payload: Record<string, unknown>,
  event: SessionEvent,
): SubagentRow | undefined {
  const exact = findSubagentRow(projectionState, agentId);
  if (exact) return exact;

  const parentToolCallId = stringPayload(payload, "parentToolCallId");
  if (!parentToolCallId) return undefined;
  const turnId = turnIdOf(projectionState, event);
  // 晚订阅 hydration 无法从后台 Agent 的文本 tool output 恢复真实 agentId，
  // 会先用 toolCallId 合成一条 SubagentRow。后到的 live lifecycle 携带真实 agentId，
  // 旧逻辑因此追加第二行，UI 又会让无 childSessionId 的合成行抢占配对。父 tool call
  // 在同一 turn 内是稳定唯一身份，这里将真实事件归并回合成行并补齐 childSessionId。
  return projectionState.snapshot.rows.window.find(
    (row): row is SubagentRow =>
      row.kind === "subagent" && row.turnId === turnId && row.parentToolCallId === parentToolCallId,
  );
}

export function subagentAgentId(
  projectionState: ProjectionState,
  payload: Record<string, unknown>,
  event: SessionEvent,
): string {
  return (
    stringPayload(payload, "agentId") ??
    stringPayload(payload, "childSessionId") ??
    stringPayload(payload, "parentToolCallId") ??
    `subagent-${event.sequenceNumber}`
  );
}

export function stringPayload(payload: Record<string, unknown>, key: string): string | undefined {
  const value = payload[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function mapSubagentStatus(status: string | undefined): SubagentRow["status"] {
  switch (status) {
    case "completed":
    case "success":
      return "success";
    case "cancelled":
    case "stopped":
      return "cancelled";
    default:
      return "failed";
  }
}
