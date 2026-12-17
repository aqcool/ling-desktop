import type { SessionEvent } from "@ling/contracts";
import { resolveLingBackgroundTaskControlKind } from "@ling/shared";
import type {
  BackgroundWorkSummary,
  ConversationDelta,
  ConversationRow,
  PendingInteraction,
  RunningSubagentSummary,
  SubagentProjectionState,
  SubagentRow,
} from "@ling/shared/ling-protocol-v4";
import { ProjectionState } from "./product-state.js";
import {
  findRow,
  subagentAgentId,
  findSubagentLifecycleRow,
  stringPayload,
  ms,
  allocateRow,
  turnIdOf,
  findSubagentRow,
  mapSubagentStatus,
} from "./product-rows.js";
import { boundEndedSubagentPreviews } from "./product-shared.js";

/**
 * Subagent row 与摘要投影在同一个 event transaction 内 materialize。
 * 旧 UI 在 spawn 后另查 session/subagents；7 个并发 child 中查询若恰好落在
 * 最后一个 session 持久化前，就会永久缓存 6，直到切换 Session 才重查。现在 renderer
 * 只消费这里随 row 一起提交的完整态，不再存在事件/查询双时钟。
 */
export function shouldMaterializeSubagentProjection(
  projectionState: ProjectionState,
  reduced: readonly ConversationDelta[],
): boolean {
  let backgroundWorks = projectionState.snapshot.backgroundWorks;
  let pendingInteractions = projectionState.snapshot.pendingInteractions;
  for (const delta of reduced) {
    switch (delta.op) {
      case "row.appended":
      case "row.upserted":
        if (
          delta.row.kind === "subagent" ||
          findRow(projectionState, delta.row.rowId)?.kind === "subagent"
        ) {
          return true;
        }
        break;
      case "row.delta":
        if (findRow(projectionState, delta.rowId)?.kind === "subagent") return true;
        break;
      case "row.removed":
        // 后缀删除可能同时移除 subagent row；不为判定再预扫描一次 rows。
        return true;
      case "state.updated":
        if (delta.patch.pendingInteractions !== undefined)
          pendingInteractions = delta.patch.pendingInteractions;
        if (delta.patch.backgroundWorks !== undefined)
          backgroundWorks = delta.patch.backgroundWorks;
        break;
      case "pluginUi.resourceUpdated":
      case "pluginUi.resourceListChanged":
      case "pluginUi.instanceClosed":
      case "pluginUi.appToolCall":
        break;

      default: {
        const exhaustiveDelta: never = delta;
        return exhaustiveDelta;
      }
    }
  }
  // 普通审批不改变 child 等待状态；不能因为主代理审批扫描完整历史索引。
  if (pendingInteractions !== projectionState.snapshot.pendingInteractions) {
    const before = waitingSubagentChildIds(projectionState.snapshot.pendingInteractions);
    const after = waitingSubagentChildIds(pendingInteractions);
    if (before.size !== after.size || [...before].some((id) => !after.has(id))) return true;
  }
  if (backgroundWorks === projectionState.snapshot.backgroundWorks) return false;
  // Bash 也更新后台列表，但 child 摘要只依赖受阻身份集合；列表变化不等于依赖变化。
  const before = blockedSubagentChildIds(projectionState.snapshot.backgroundWorks);
  const after = blockedSubagentChildIds(backgroundWorks);
  return before.size !== after.size || [...before].some((id) => !after.has(id));
}

export function waitingSubagentChildIds(interactions: readonly PendingInteraction[]): Set<string> {
  return new Set(
    interactions.flatMap((interaction) => {
      // hook review 等交互没有 origin，不能将其误判为 child 审批。
      const origin = "origin" in interaction.payload ? interaction.payload.origin : undefined;
      return origin?.kind === "subagent" ? [origin.childSessionId] : [];
    }),
  );
}

export function blockedSubagentChildIds(works: readonly BackgroundWorkSummary[]): Set<string> {
  return new Set(
    works.flatMap((work) =>
      work.kind === "subagent" && work.status === "running" && work.blocked && work.childSessionId
        ? [work.childSessionId]
        : [],
    ),
  );
}

export function materializeSubagentProjection(
  projectionState: ProjectionState,
  reduced: readonly ConversationDelta[],
  removedMessageIds?: readonly string[],
): ConversationDelta[] {
  let previous: SubagentProjectionState = projectionState.snapshot.subagents ?? {
    revision: 0,
    childSessionIds: [],
    running: [],
    endedTotal: 0,
  };
  // 读取本事务的权威子会话状态。
  for (const delta of reduced) {
    if (delta.op !== "state.updated") continue;
    if (delta.patch.subagents !== undefined) previous = delta.patch.subagents;
  }
  const previousRunningById = new Map(previous.running.map((item) => [item.childSessionId, item]));
  // 按身份索引上一版摘要，避免每个 child 都扫描 ended 列表。
  const previousEndedById = new Map(
    (previous.ended ?? []).map((item) => [item.childSessionId, item]),
  );
  const latestRowByChildId = new Map<string, SubagentRow>();
  const collectSubagentRow = (row: SubagentRow | null): void => {
    if (
      row?.childSessionId &&
      !projectionState.invalidSubagentChildSessionIds.has(row.childSessionId)
    ) {
      latestRowByChildId.set(row.childSessionId, row);
    }
  };
  // 性能问题根因：旧实现先复制完整 rows 数组，再扫描所有普通 conversation rows。
  // subagentRowIdByAgentId 已是 reducer 查找用的派生索引；这里按 rowId 去重，并通过
  // rowIndexById 恢复当前时间线顺序；row.removed 应用后会清理已失效的 alias。
  const currentRowIds = new Set(projectionState.subagentRowIdByAgentId.values());
  for (const delta of reduced) {
    if (delta.op === "row.upserted") {
      if (
        delta.row.kind === "subagent" ||
        findRow(projectionState, delta.row.rowId)?.kind === "subagent"
      ) {
        currentRowIds.add(delta.row.rowId);
      }
    } else if (
      delta.op === "row.delta" &&
      findRow(projectionState, delta.rowId)?.kind === "subagent"
    ) {
      currentRowIds.add(delta.rowId);
    }
  }
  const currentRows: Array<{ rowIndex: number; row: ConversationRow }> = [];
  for (const rowId of currentRowIds) {
    const rowIndex = projectionState.rowIndexById.get(rowId);
    const row = rowIndex === undefined ? undefined : projectionState.snapshot.rows.window[rowIndex];
    if (rowIndex !== undefined && row !== undefined) currentRows.push({ rowIndex, row });
  }
  currentRows.sort((left, right) => left.rowIndex - right.rowIndex);
  for (const { row } of currentRows) {
    collectSubagentRow(prospectiveSubagentRow(row, reduced, 0));
  }
  for (let index = 0; index < reduced.length; index += 1) {
    const delta = reduced[index]!;
    if (delta.op !== "row.appended") continue;
    collectSubagentRow(prospectiveSubagentRow(delta.row, reduced, index + 1));
  }

  let pendingInteractions = projectionState.snapshot.pendingInteractions;
  let backgroundWorks = projectionState.snapshot.backgroundWorks;
  for (const delta of reduced) {
    if (delta.op !== "state.updated") continue;
    if (delta.patch.pendingInteractions !== undefined) {
      pendingInteractions = delta.patch.pendingInteractions;
    }
    if (delta.patch.backgroundWorks !== undefined) {
      backgroundWorks = delta.patch.backgroundWorks;
    }
  }
  const waitingChildIds = waitingSubagentChildIds(pendingInteractions);
  const blockedChildIds = blockedSubagentChildIds(backgroundWorks);

  // 回退旧逻辑把“无投影行”当成身份已撤销，误删较早的持久化成功项。
  // 只撤销明确移除的行／来源；同一 child 还有保留来源时继续计数。
  const removedFrom = reduced.reduce(
    (from, delta) => (delta.op === "row.removed" ? Math.min(from, delta.fromRowId) : from),
    Infinity,
  );
  const revokedChildIds = new Set(
    removedFrom === Infinity
      ? []
      : projectionState.snapshot.rows.window.flatMap((row) =>
          row.rowId >= removedFrom && row.kind === "subagent" && row.childSessionId
            ? [row.childSessionId]
            : [],
        ),
  );
  const removedMessages = new Set(removedMessageIds);
  if (removedFrom !== Infinity || removedMessageIds !== undefined) {
    for (const [childId, outcome] of projectionState.subagentOutcomeByChildId) {
      if (!outcome.parentMessageIds?.length) continue;
      const remaining = outcome.parentMessageIds.filter((id) => !removedMessages.has(id));
      if (remaining.length !== outcome.parentMessageIds.length) {
        projectionState.subagentOutcomeByChildId.set(childId, {
          ...outcome,
          parentMessageIds: remaining,
        });
      }
      if (remaining.length > 0) revokedChildIds.delete(childId);
      else revokedChildIds.add(childId);
    }
  }
  for (const childId of latestRowByChildId.keys()) revokedChildIds.delete(childId);
  const retainedEnded = (previous.ended ?? []).filter(
    (item) =>
      !latestRowByChildId.has(item.childSessionId) &&
      !revokedChildIds.has(item.childSessionId) &&
      !projectionState.invalidSubagentChildSessionIds.has(item.childSessionId),
  );
  const childSessionIds = [
    ...new Set([
      ...latestRowByChildId.keys(),
      ...previous.childSessionIds.filter(
        (id) => !revokedChildIds.has(id) && !projectionState.invalidSubagentChildSessionIds.has(id),
      ),
    ]),
  ];
  for (const childId of projectionState.liveSubagentStopControlByChildId.keys()) {
    if (!latestRowByChildId.has(childId) || latestRowByChildId.get(childId)?.status !== "running") {
      projectionState.liveSubagentStopControlByChildId.delete(childId);
    }
  }
  const running: RunningSubagentSummary[] = [];
  for (const [childSessionId, row] of latestRowByChildId) {
    if (row.status !== "running") continue;
    const previousItem = previousRunningById.get(childSessionId);
    const title = previousItem?.title || row.summaryText.trim() || row.subagentType;
    running.push({
      childSessionId,
      ...(projectionState.liveSubagentStopControlByChildId.get(childSessionId)
        ? { stopControl: projectionState.liveSubagentStopControlByChildId.get(childSessionId) }
        : {}),
      agentId: row.entityId,
      ...(row.parentToolCallId ? { toolCallId: row.parentToolCallId } : {}),
      subagentType: row.subagentType,
      title,
      status: waitingChildIds.has(childSessionId)
        ? "waiting"
        : blockedChildIds.has(childSessionId)
          ? "blocked"
          : "running",
      ...(row.startedAt !== undefined ? { startedAt: row.startedAt } : {}),
    });
  }
  running.sort(
    (left, right) =>
      (right.startedAt ?? 0) - (left.startedAt ?? 0) ||
      right.childSessionId.localeCompare(left.childSessionId),
  );
  const endedTotal = childSessionIds.length - running.length;
  const ended = [...latestRowByChildId.entries()].flatMap(([childSessionId, row]) => {
    if (row.status === "running") return [];
    const prior = previousRunningById.get(childSessionId) ?? previousEndedById.get(childSessionId);
    // 冷恢复的持久化 child 结果可能晚于父会话首次 Agent 行；无关事件不能降级它。
    const priorEnded = previousEndedById.get(childSessionId);
    if (priorEnded && (priorEnded.endedAt ?? 0) > (row.endedAt ?? 0)) return [priorEnded];
    return [
      {
        childSessionId,
        agentId: row.entityId,
        subagentType: row.subagentType,
        title: prior?.title || row.subagentType,
        summary: row.summaryText,
        status: row.status,
        ...(row.startedAt !== undefined ? { startedAt: row.startedAt } : {}),
        ...(row.endedAt !== undefined ? { endedAt: row.endedAt } : {}),
      },
    ];
  });
  const allowedChildIds = new Set(childSessionIds);
  for (const childId of projectionState.subagentOutcomeByChildId.keys()) {
    if (!allowedChildIds.has(childId)) setSubagentOutcome(projectionState, childId, undefined);
  }
  // 恢复只是改变结果，不是移除身份；删除已有键会触发事务 Map 的整表顺序备份。
  // 用非终态点更新撤销成功贡献，真实回退的身份清理仍走上面的删除路径。
  for (const item of running)
    setSubagentOutcome(projectionState, item.childSessionId, { status: "running", endedAt: 0 });
  for (const item of ended) {
    const prior = projectionState.subagentOutcomeByChildId.get(item.childSessionId);
    if (!prior || (item.endedAt ?? 0) >= prior.endedAt) {
      setSubagentOutcome(projectionState, item.childSessionId, {
        status: item.status,
        endedAt: item.endedAt ?? 0,
      });
    }
  }
  const semanticState = {
    childSessionIds,
    running,
    endedTotal,
    ended: boundEndedSubagentPreviews([...ended, ...retainedEnded]),
  };
  const dismissed = projectionState.snapshot.activitySummaryDismissed;
  const resumedIds = new Set(running.map((item) => item.childSessionId));
  const visibilityDeltas: ConversationDelta[] = dismissed?.subagentIds.some((id) =>
    resumedIds.has(id),
  )
    ? [
        {
          op: "state.updated",
          patch: {
            activitySummaryDismissed: {
              ...dismissed,
              subagentIds: dismissed.subagentIds.filter((id) => !resumedIds.has(id)),
            },
          },
        },
      ]
    : [];
  if (
    JSON.stringify(semanticState) ===
    JSON.stringify({
      childSessionIds: previous.childSessionIds,
      running: previous.running,
      endedTotal: previous.endedTotal,
      ended: previous.ended ?? [],
    })
  ) {
    return visibilityDeltas;
  }
  return [
    ...visibilityDeltas,
    {
      op: "state.updated",
      patch: {
        subagents: {
          revision: previous.revision + 1,
          ...semanticState,
        },
      },
    },
  ];
}

export function prospectiveSubagentRow(
  row: ConversationRow,
  reduced: readonly ConversationDelta[],
  startIndex: number,
): SubagentRow | null {
  let prospective: ConversationRow | null = row;
  for (let index = startIndex; index < reduced.length && prospective; index += 1) {
    const delta = reduced[index]!;
    switch (delta.op) {
      case "row.appended":
      case "state.updated":
      case "pluginUi.resourceUpdated":
      case "pluginUi.resourceListChanged":
      case "pluginUi.instanceClosed":
      case "pluginUi.appToolCall":
        break;
      // 非行 op：改不了这一行的 prospective 形态。

      case "row.upserted":
        if (delta.row.rowId === prospective.rowId) prospective = delta.row;
        break;
      case "row.delta":
        if (
          delta.rowId === prospective.rowId &&
          delta.path === "summaryText" &&
          prospective.kind === "subagent"
        ) {
          prospective = {
            ...prospective,
            summaryText: prospective.summaryText + delta.append,
          };
        }
        break;
      case "row.removed":
        if (prospective.rowId >= delta.fromRowId) prospective = null;
        break;
      default: {
        const exhaustiveDelta: never = delta;
        return exhaustiveDelta;
      }
    }
  }
  return prospective?.kind === "subagent" ? prospective : null;
}

// ── subagent 行镜像──
// schema/UI 已有 subagent row，但旧 reducer 未消费 Subagent* 事件；
// cold hydration 即使合成事件也无法恢复下钻行。这里让 live/cold 共用同一状态机。

export function onSubagentSpawned(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const payload = event.payload as Record<string, unknown>;
  const agentId = subagentAgentId(projectionState, payload, event);
  const existing = findSubagentLifecycleRow(projectionState, agentId, payload, event);
  if (existing) projectionState.subagentRowIdByAgentId.set(agentId, existing.rowId);
  const childSessionId = stringPayload(payload, "childSessionId");
  const taskId = stringPayload(payload, "taskId");
  const executionId = stringPayload(payload, "executionId");
  if (childSessionId) {
    if (!projectionState.hydrationAccumulator && taskId && executionId) {
      projectionState.liveSubagentStopControlByChildId.set(childSessionId, { taskId, executionId });
    } else {
      projectionState.liveSubagentStopControlByChildId.delete(childSessionId);
    }
  }
  const parentToolCallId = stringPayload(payload, "parentToolCallId");
  const resumedBackgroundWork = resumedSubagentBackgroundWorkDelta(
    projectionState,
    event,
    payload,
    agentId,
    childSessionId,
  );
  if (
    existing?.status === "running" &&
    (!childSessionId || childSessionId === existing.childSessionId) &&
    (!parentToolCallId || parentToolCallId === existing.parentToolCallId) &&
    (payload.background !== true || existing.backgrounded === true)
  ) {
    return resumedBackgroundWork ? [resumedBackgroundWork] : [];
  }
  if (existing) {
    const row: SubagentRow = {
      ...existing,
      status: "running",
      summaryText:
        stringPayload(payload, "description") ??
        stringPayload(payload, "prompt") ??
        existing.summaryText,
      // resume 事件携带的是 SendMessage call id，但 parentToolCallId 是 row 的创建锚点；
      // 已存在的锚点不能作为生命周期字段被覆盖，否则 UI 无法再关联原 Agent 行。
      ...(!existing.parentToolCallId && parentToolCallId ? { parentToolCallId } : {}),
      ...(childSessionId ? { childSessionId } : {}),
      ...(payload.background === true ? { backgrounded: true as const } : {}),
      ...(payload.background === true ? { workId: agentId } : {}),
      startedAt: ms(event),
    };
    delete row.endedAt;
    return [{ op: "row.upserted", row }, ...(resumedBackgroundWork ? [resumedBackgroundWork] : [])];
  }
  const row: SubagentRow = {
    ...allocateRow(projectionState, event, turnIdOf(projectionState, event), agentId),
    kind: "subagent",
    ...(stringPayload(payload, "parentToolCallId")
      ? { parentToolCallId: stringPayload(payload, "parentToolCallId") }
      : {}),
    subagentType: stringPayload(payload, "agentType") ?? "subagent",
    status: "running",
    summaryText:
      stringPayload(payload, "description") ??
      stringPayload(payload, "summaryText") ??
      stringPayload(payload, "prompt") ??
      "",
    ...(stringPayload(payload, "childSessionId")
      ? { childSessionId: stringPayload(payload, "childSessionId") }
      : {}),
    ...(payload.background === true ? { backgrounded: true as const } : {}),
    ...(payload.background === true ? { workId: agentId } : {}),
    startedAt: ms(event),
  };
  projectionState.subagentRowIdByAgentId.set(agentId, row.rowId);
  return [{ op: "row.appended", row }, ...(resumedBackgroundWork ? [resumedBackgroundWork] : [])];
}

export function resumedSubagentBackgroundWorkDelta(
  projectionState: ProjectionState,
  event: SessionEvent,
  payload: Record<string, unknown>,
  agentId: string,
  childSessionId: string | undefined,
): ConversationDelta | undefined {
  if (payload.background !== true || payload.resumed !== true || !childSessionId) {
    return undefined;
  }

  // SendMessage resume 直接进入 subagent port，不经过 Agent tool executor，
  // 因而不会产生 tracker 的 BackgroundTaskStarted。SubagentSpawned 已是单一启动事实，
  // 这里在同一次 V4 transaction 内补齐可取消 work，避免再引入第二个可失败事件。
  const previous = projectionState.snapshot.backgroundWorks;
  const existing = previous.find((work) => work.workId === agentId);
  const title =
    stringPayload(payload, "description") ??
    stringPayload(payload, "prompt") ??
    existing?.title ??
    agentId;
  if (
    existing?.status === "running" &&
    existing.kind === "subagent" &&
    existing.title === title &&
    existing.childSessionId === childSessionId &&
    existing.cancellable === true
  ) {
    return undefined;
  }
  const next: BackgroundWorkSummary = {
    workId: agentId,
    kind: "subagent",
    title,
    status: "running",
    startedAt: ms(event),
    cancellable: true,
    anchorRowId: existing?.anchorRowId ?? null,
    childSessionId,
  };
  const backgroundWorks = existing
    ? previous.map((work) => (work.workId === agentId ? next : work))
    : [...previous, next];
  return { op: "state.updated", patch: { backgroundWorks } };
}

export function onSubagentMessage(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const payload = event.payload as Record<string, unknown>;
  const row = findSubagentRow(projectionState, subagentAgentId(projectionState, payload, event));
  const append =
    stringPayload(payload, "summaryText") ??
    stringPayload(payload, "text") ??
    stringPayload(payload, "message");
  if (!row || !append) return [];
  return [{ op: "row.delta", rowId: row.rowId, path: "summaryText", append }];
}

export function onSubagentStopped(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const payload = event.payload as Record<string, unknown>;
  const agentId = subagentAgentId(projectionState, payload, event);
  const existing = findSubagentLifecycleRow(projectionState, agentId, payload, event);
  const stoppedChildSessionId =
    stringPayload(payload, "childSessionId") ?? existing?.childSessionId;
  const executionId = stringPayload(payload, "executionId");
  const liveControl = stoppedChildSessionId
    ? projectionState.liveSubagentStopControlByChildId.get(stoppedChildSessionId)
    : undefined;
  // 同一 child 恢复后会复用 row；旧执行的迟到终态不能清除新执行的控制能力。
  if (executionId && liveControl && executionId !== liveControl.executionId) return [];
  if (stoppedChildSessionId)
    projectionState.liveSubagentStopControlByChildId.delete(stoppedChildSessionId);
  const parentToolCallId = stringPayload(payload, "parentToolCallId");
  const status = mapSubagentStatus(stringPayload(payload, "status"));
  const summaryText =
    stringPayload(payload, "summaryText") ??
    stringPayload(payload, "result") ??
    stringPayload(payload, "error") ??
    stringPayload(payload, "description") ??
    existing?.summaryText ??
    "";
  const row: SubagentRow = existing
    ? {
        ...existing,
        status,
        summaryText,
        endedAt: ms(event),
        // resumed child 的终态同样属于原 Agent row，只在旧 row 缺失锚点时补齐。
        ...(!existing.parentToolCallId && parentToolCallId ? { parentToolCallId } : {}),
        ...(stringPayload(payload, "childSessionId")
          ? { childSessionId: stringPayload(payload, "childSessionId") }
          : {}),
      }
    : {
        ...allocateRow(projectionState, event, turnIdOf(projectionState, event), agentId),
        kind: "subagent",
        ...(stringPayload(payload, "parentToolCallId")
          ? {
              parentToolCallId: stringPayload(payload, "parentToolCallId"),
            }
          : {}),
        subagentType: stringPayload(payload, "agentType") ?? "subagent",
        status,
        summaryText,
        ...(stringPayload(payload, "childSessionId")
          ? { childSessionId: stringPayload(payload, "childSessionId") }
          : {}),
        ...(payload.background === true ? { backgrounded: true as const } : {}),
        ...(payload.background === true ? { workId: agentId } : {}),
        endedAt: ms(event),
      };
  projectionState.subagentRowIdByAgentId.set(agentId, row.rowId);
  return [{ op: existing ? "row.upserted" : "row.appended", row }];
}

// cancelBackgroundWork：后台任务生命周期（BackgroundTaskStarted/Updated/Completed）
// → 维护 snapshot.backgroundWorks（后台工作面读它渲染 + cancel 入口）。
// taskId≡workId 无需翻译；status 归一到 summary 的 4 值封闭枚举。
export function onBackgroundTaskLifecycle(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const payload = event.payload as {
    taskId?: string;
    toolName?: string;
    taskKind?: string;
    command?: string;
    description?: string;
    status?: string;
    cancellable?: boolean;
    blocked?: boolean;
    childSessionId?: string;
    outputTail?: string;
    stderrTail?: string;
  };
  const workId = payload.taskId;
  if (!workId) return [];
  const prev = projectionState.snapshot.backgroundWorks;
  const existing = prev.find((work) => work.workId === workId);
  const legacyKind = resolveLingBackgroundTaskControlKind(payload);
  const kind: BackgroundWorkSummary["kind"] =
    payload.taskKind === "subagent"
      ? "subagent"
      : payload.taskKind === "bash"
        ? "bash"
        : legacyKind === "agent"
          ? "subagent"
          : legacyKind === "bash"
            ? "bash"
            : (existing?.kind ?? "bash");
  // 事件 status（running/completed/failed/timed_out/cancelled/spawn_error/lost）
  // → summary status（running/resultPending/failed/cancelled）。
  const rawStatus = payload.status ?? "running";
  const status: "running" | "resultPending" | "failed" | "cancelled" =
    rawStatus === "running"
      ? "running"
      : rawStatus === "cancelled"
        ? "cancelled"
        : rawStatus === "completed"
          ? "resultPending"
          : "failed";
  const title =
    payload.description?.trim() ||
    payload.command?.trim() ||
    existing?.title ||
    payload.toolName ||
    workId;
  const next: BackgroundWorkSummary = {
    ...(status !== "running" && (payload.stderrTail || payload.outputTail)
      ? { resultSummary: (payload.stderrTail || payload.outputTail)!.slice(-4096) }
      : {}),
    workId,
    kind,
    title,
    status,
    startedAt: existing?.startedAt ?? ms(event),
    ...(status === "running" ? {} : { endedAt: ms(event) }),
    ...(typeof payload.cancellable === "boolean"
      ? { cancellable: payload.cancellable }
      : existing?.cancellable !== undefined
        ? { cancellable: existing.cancellable }
        : {}),
    ...(typeof payload.blocked === "boolean"
      ? { blocked: payload.blocked }
      : existing?.blocked !== undefined
        ? { blocked: existing.blocked }
        : {}),
    anchorRowId: existing?.anchorRowId ?? null,
    ...(payload.childSessionId
      ? { childSessionId: payload.childSessionId }
      : existing?.childSessionId
        ? { childSessionId: existing.childSessionId }
        : {}),
  };
  // 幂等：内容无变化不产 delta。
  if (
    existing &&
    existing.status === next.status &&
    existing.title === next.title &&
    existing.kind === next.kind &&
    existing.cancellable === next.cancellable &&
    existing.blocked === next.blocked &&
    existing.childSessionId === next.childSessionId &&
    existing.resultSummary === next.resultSummary
  ) {
    return [];
  }
  const backgroundWorks = existing
    ? prev.map((work) => (work.workId === workId ? next : work))
    : [...prev, next];
  return [
    {
      op: "state.updated",
      patch: {
        backgroundWorks,
        ...(status === "running" &&
        projectionState.snapshot.activitySummaryDismissed?.workIds.includes(workId)
          ? {
              activitySummaryDismissed: {
                ...projectionState.snapshot.activitySummaryDismissed,
                workIds: projectionState.snapshot.activitySummaryDismissed.workIds.filter(
                  (id) => id !== workId,
                ),
              },
            }
          : {}),
      },
    },
  ];
}

// Bug 原因：每条原子进度都复制并重数完整历史，长会话成本随历史线性增长。
// 复用事务索引，只按身份贡献变化更新标量；拒绝候选时标量不被采用，索引按原事务回滚。
export function setSubagentOutcome(
  projectionState: ProjectionState,
  childId: string,
  outcome: { status: string; endedAt: number } | undefined,
): void {
  const prior = projectionState.subagentOutcomeByChildId.get(childId);
  // 相关权限/执行状态可能要求重建摘要，但未变的 outcome 不应再创建事务写入。
  if (prior?.status === outcome?.status && prior?.endedAt === outcome?.endedAt) return;

  projectionState.completedActivityTotal +=
    Number(outcome?.status === "success") - Number(prior?.status === "success");

  if (outcome) projectionState.subagentOutcomeByChildId.set(childId, { ...prior, ...outcome });
  else projectionState.subagentOutcomeByChildId.delete(childId);
}

export function countCompletedActivities(projectionState: ProjectionState): number | null {
  return projectionState.snapshot.completedActivityCount === null
    ? null
    : projectionState.completedActivityTotal;
}

/** 完整 child 种子替换后的批量重建，不在逐事件路径调用。 */
export function recountCompletedActivities(projectionState: ProjectionState): number {
  let count = 0;
  for (const outcome of projectionState.subagentOutcomeByChildId.values()) {
    if (outcome.status === "success") count++;
  }

  return count;
}
