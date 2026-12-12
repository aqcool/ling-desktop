import type { SessionEvent } from "@ling/contracts";
import { SessionEventType } from "@ling/contracts";
import { clearSettledOutputPreviews } from "./product-projection-bash-progress.js";
import type { ConversationDelta, ConversationSnapshot } from "@ling/shared/ling-protocol-v4";
import {
  applyConversationDeltas,
  applyConversationDeltasMutable,
  createMutableConversationSnapshotAccumulator,
} from "@ling/shared/ling-protocol-v4";
import { normalizeConversationEvent } from "./event-normalizer.js";
import { deltaBumpsRevision } from "./projection-state.js";
import { ProjectionState } from "./product-state.js";
import {
  materializeCommandRowActions,
  shouldMaterializeCommandRowActions,
} from "./product-targets.js";
import { TransactionalMap, settleTransactions, shareForTransaction } from "./product-shared.js";
import {
  stringPayload,
  openAssistantSegments,
  ms,
  updateRowIndexAfterImmutableApply,
} from "./product-rows.js";
import { establishedStreamingAppend } from "./product-seed.js";
import {
  onAssistantFeedbackUpdated,
  onHighspeedMetricsUpdated,
  onTurnExecutionModelFallback,
} from "./product-stream.js";
import { reduce } from "./product-events.js";
import {
  shouldMaterializeSubagentProjection,
  materializeSubagentProjection,
  countCompletedActivities,
} from "./product-agents.js";
import { updateToolIndexesAfterDeltas } from "./product-tools.js";

export function applyEvent(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  return applyEventInternal(projectionState, event, true);
}

export function beginHydrationReplay(projectionState: ProjectionState): void {
  if (projectionState.hydrationAccumulator) throw new Error("hydration replay already active");
  // 冷恢复只能重建展示，历史 spawn 不能重新授予内存执行的停止能力。
  projectionState.liveSubagentStopControlByChildId.clear();
  projectionState.hydrationAccumulator = createMutableConversationSnapshotAccumulator(
    projectionState.snapshot,
  );
  projectionState.snapshot = projectionState.hydrationAccumulator.snapshot;
  projectionState.rowIndexById = projectionState.hydrationAccumulator.rowIndexById;
}

export function applyHydrationEvent(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  if (!projectionState.hydrationAccumulator) throw new Error("hydration replay is not active");
  return applyEventInternal(projectionState, event, false);
}

export function completeHydrationReplay(projectionState: ProjectionState): ConversationDelta[] {
  if (!projectionState.hydrationAccumulator) throw new Error("hydration replay is not active");
  const deltas = materializeCommandRowActions(projectionState, []);
  applyConversationDeltasMutable(projectionState.hydrationAccumulator, deltas);
  projectionState.hydrationAccumulator = null;
  // 批量回放期间 rowIndexById 与 accumulator 共用同一个普通 Map（mutable apply 直接改它）。结束后换成
  // TransactionalMap，保持“hydration 之外共享表始终是 TransactionalMap”（02-projection「原子事件事务」）。
  projectionState.rowIndexById = new TransactionalMap(projectionState.rowIndexById);
  return deltas;
}

export function applyEventInternal(
  projectionState: ProjectionState,
  event: SessionEvent,
  materializeActions: boolean,
): ConversationDelta[] {
  if (event.type === SessionEventType.SubagentSpawned) {
    const childSessionId = stringPayload(
      event.payload as Record<string, unknown>,
      "childSessionId",
    );
    // live spawn 已经过 core persist-before-publish 闸门；若它是旧 ghost 的合法 resume，
    // 以新事件恢复资格。hydration 期间 seed 尚未建立排除集合，不会误放历史引用。
    if (childSessionId) projectionState.invalidSubagentChildSessionIds.delete(childSessionId);
  }
  const runtimeTurnId = String(event.turnId ?? projectionState.currentTurnId ?? "turn-unknown");
  const productTurnId =
    event.type === SessionEventType.TurnStarted
      ? undefined
      : (projectionState.productTurnIdByRuntimeTurnId.get(runtimeTurnId) ?? runtimeTurnId);
  // 在归约前取，与 publisher 快路径（ingest）对同一状态判定“是否为已打开流式行的追加”。
  const streamingAppend =
    materializeActions && establishedStreamingAppend(projectionState, event) !== null;
  const firstNewRowId = projectionState.nextRowId;
  const reduced =
    event.type === SessionEventType.AssistantFeedbackUpdated
      ? onAssistantFeedbackUpdated(projectionState, event)
      : event.type === SessionEventType.HighspeedMetricsUpdated
        ? onHighspeedMetricsUpdated(projectionState, event)
        : event.type === SessionEventType.TurnExecutionModelFallback
          ? onTurnExecutionModelFallback(projectionState, event)
          : (() => {
              const fact = normalizeConversationEvent(event, {
                productTurnId,
                openAssistantSegments: openAssistantSegments(projectionState),
              });
              projectionState.normalizationDiagnostics.push(...fact.diagnostics);
              return reduce(projectionState, fact);
            })();
  // 只有真实输入已接纳才收起上一轮结束明细；保留权威记录和运行项，供目录与冷恢复使用。
  // Goal/Todo 属于会话常驻状态，不随 Activity 的展示阶段变化。
  const hasNewUserInput = reduced.some(
    (delta) =>
      (delta.op === "row.upserted" || delta.op === "row.appended") &&
      delta.row.kind === "userInput" &&
      delta.row.origin === "realUser" &&
      delta.row.rowId >= firstNewRowId,
  );
  if (hasNewUserInput) {
    const runningChildren = new Set(
      projectionState.snapshot.subagents?.running.map((item) => item.childSessionId),
    );
    reduced.push({
      op: "state.updated",
      patch: {
        activitySummaryDismissed: {
          at: ms(event),
          workIds: projectionState.snapshot.backgroundWorks
            .filter((work) => work.status !== "running")
            .map((work) => work.workId),
          subagentIds: (projectionState.snapshot.subagents?.childSessionIds ?? []).filter(
            (id) => !runningChildren.has(id),
          ),
        },
      },
    });
  }
  // child 生命周期还会修改持久身份校验/停止控制侧表；重复行可无 delta，但合法 spawn
  // 仍须解除 cold seed 的幽灵排除，不能仅按可见行变化判断。
  const rewind = event.payload as {
    scope?: string;
    branchGeneration?: number;
    branchCutAfterMessageId?: string;
    removedMessageIds?: string[];
  };
  const removedMessageIds =
    event.type === SessionEventType.RewindTriggered &&
    (rewind.scope === "conversation" || rewind.scope === "both") &&
    rewind.branchGeneration !== undefined &&
    rewind.branchCutAfterMessageId !== undefined
      ? rewind.removedMessageIds
      : undefined;
  const subagentDeltas =
    removedMessageIds !== undefined ||
    event.type === SessionEventType.SubagentSpawned ||
    event.type === SessionEventType.SubagentStopped ||
    shouldMaterializeSubagentProjection(projectionState, reduced)
      ? materializeSubagentProjection(projectionState, reduced, removedMessageIds)
      : [];
  // 接纳先于 TurnStarted；只在同一归约事务已有执行/队列事实或明确失败时移除，
  // 不能在 ACK 后补 pending，否则快速完成会留下永久幽灵条目。
  const payload = event.payload as {
    inputId?: string;
    sourceCommandId?: string;
    intent?: { sourceCommandId?: string };
  };
  const pendingCommandId =
    payload.inputId ?? payload.sourceCommandId ?? payload.intent?.sourceCommandId;
  const resolvesPending =
    event.type === SessionEventType.TurnStarted ||
    event.type === SessionEventType.TurnSteerQueued ||
    event.type === SessionEventType.TurnError ||
    event.type === SessionEventType.TurnComplete ||
    event.type === SessionEventType.CompactStarted ||
    event.type === SessionEventType.CompactCompleted ||
    event.type === SessionEventType.CompactFailed;
  const pendingCommands =
    resolvesPending && pendingCommandId
      ? projectionState.snapshot.pendingCommands.filter(
          (command) => command.commandId !== pendingCommandId,
        )
      : projectionState.snapshot.pendingCommands;
  const pendingDeltas: ConversationDelta[] =
    pendingCommands.length !== projectionState.snapshot.pendingCommands.length
      ? [{ op: "state.updated", patch: { pendingCommands } }]
      : [];
  const reducedWithSubagents = [...reduced, ...subagentDeltas, ...pendingDeltas];
  // row、命令 target 与 actions 必须属于同一个 materialization transaction。
  // 旧实现只维护 side-map/最新行判断，UI action 由别处推断，cold/tool-only/failed
  // 轮会出现“入口可见但 target 不可解析”，新目标出现后旧入口也不会撤销。
  const deltas =
    materializeActions && shouldMaterializeCommandRowActions(streamingAppend, reducedWithSubagents)
      ? [
          ...reducedWithSubagents,
          ...materializeCommandRowActions(projectionState, reducedWithSubagents),
        ]
      : reducedWithSubagents;
  // 预览外 child 的结果也会改变完整数，不能用有界预览是否变化决定是否发布。
  // 派生标量读取为常数成本，并与索引一起在当前候选事务中提交或回滚。
  const completedActivityCount = countCompletedActivities(projectionState);
  if (completedActivityCount !== projectionState.snapshot.completedActivityCount) {
    deltas.push({ op: "state.updated", patch: { completedActivityCount } });
  }
  const finalDeltas = attachRevision(projectionState, clearSettledOutputPreviews(deltas));
  if (projectionState.hydrationAccumulator) {
    applyConversationDeltasMutable(projectionState.hydrationAccumulator, finalDeltas);
    projectionState.snapshot.seq = event.sequenceNumber;
  } else {
    const previousRowsLength = projectionState.snapshot.rows.window.length;
    projectionState.snapshot = {
      ...applyConversationDeltas(projectionState.snapshot, finalDeltas),
      seq: event.sequenceNumber,
    };
    updateRowIndexAfterImmutableApply(projectionState, previousRowsLength, finalDeltas);
  }
  updateToolIndexesAfterDeltas(projectionState, finalDeltas);
  return finalDeltas;
}

export function applyEventAtomically(
  projectionState: ProjectionState,
  event: SessionEvent,
  accept: (snapshot: ConversationSnapshot, deltas: readonly ConversationDelta[]) => boolean,
): ConversationDelta[] | null {
  const transactions: TransactionalMap<unknown, unknown>[] = [];
  let accepted = false;
  let failure: { error: unknown } | null = null;
  try {
    const candidate = cloneProjection(projectionState, transactions);
    const deltas = applyEvent(candidate, event);
    if (!accept(candidate.snapshot, deltas)) return null;
    adoptProjection(projectionState, candidate);
    accepted = true;
    return deltas;
  } catch (error) {
    failure = { error };
    throw error;
  } finally {
    settleTransactions(transactions, accepted, failure);
  }
}

export function cloneProjection(
  projectionState: ProjectionState,
  transactions: TransactionalMap<unknown, unknown>[],
): ProjectionState {
  const share = <K, V>(map: Map<K, V>): Map<K, V> => shareForTransaction(map, transactions);
  const clone = Object.create(ProjectionState.prototype) as ProjectionState;
  clone.snapshot = projectionState.snapshot;
  clone.rowIndexById = share(projectionState.rowIndexById);
  clone.hydrationAccumulator = null;
  clone.nextRowId = projectionState.nextRowId;
  clone.streamingTextRowId = projectionState.streamingTextRowId;
  clone.streamingReasoningRowId = projectionState.streamingReasoningRowId;
  clone.outputContinuationTextRowId = projectionState.outputContinuationTextRowId;
  clone.guideDrainOpen = projectionState.guideDrainOpen;
  clone.toolRowIdByCallId = share(projectionState.toolRowIdByCallId);
  // 实时发布逐事件走原子 clone；遗漏该侧表会让成功的 list_apps 快照在提交时丢失。
  clone.latestListAppsSnapshot = new Map(projectionState.latestListAppsSnapshot);
  clone.openForegroundToolCallIds = new Set(projectionState.openForegroundToolCallIds);
  clone.fileToolInputPreviewByCallId = new Map(
    [...projectionState.fileToolInputPreviewByCallId].map(([toolCallId, state]) => [
      toolCallId,
      { ...state },
    ]),
  );
  clone.subagentRowIdByAgentId = new Map(projectionState.subagentRowIdByAgentId);
  clone.subagentOutcomeByChildId = share(projectionState.subagentOutcomeByChildId);

  clone.completedActivityTotal = projectionState.completedActivityTotal;
  clone.liveSubagentStopControlByChildId = new Map(
    projectionState.liveSubagentStopControlByChildId,
  );
  clone.hookRowIdByInvocationId = new Map(projectionState.hookRowIdByInvocationId);
  clone.pendingSessionHookInvocations = new Map(
    [...projectionState.pendingSessionHookInvocations].map(([invocationId, pending]) => [
      invocationId,
      {
        firstEvent: pending.firstEvent,
        content: {
          ...pending.content,
          executions: pending.content.executions.map((execution) => ({ ...execution })),
        },
      },
    ]),
  );
  clone.rewoundHookInvocationIds = new Set(projectionState.rewoundHookInvocationIds);
  clone.invalidSubagentChildSessionIds = new Set(projectionState.invalidSubagentChildSessionIds);
  clone.messageIdByRowId = share(projectionState.messageIdByRowId);
  clone.outputContinuationRowIdByMessageId = new Map(
    projectionState.outputContinuationRowIdByMessageId,
  );
  clone.entityIdByRowId = share(projectionState.entityIdByRowId);
  clone.editTargetByEntityId = share(projectionState.editTargetByEntityId);
  clone.currentEditableEntityId = projectionState.currentEditableEntityId;
  clone.stableCompactCoverageBoundaryRowId = projectionState.stableCompactCoverageBoundaryRowId;
  clone.turnHeaderRowIdByTurnId = share(projectionState.turnHeaderRowIdByTurnId);
  clone.compactMarkerRowIdByOperationId = new Map(projectionState.compactMarkerRowIdByOperationId);
  clone.goalVerifyMarkerRowIdByLifecycleKey = new Map(
    projectionState.goalVerifyMarkerRowIdByLifecycleKey,
  );
  clone.productTurnIdByRuntimeTurnId = share(projectionState.productTurnIdByRuntimeTurnId);
  clone.runtimeTurnIdByProductTurnId = share(projectionState.runtimeTurnIdByProductTurnId);
  clone.productTurnSplitOrdinalByRuntimeTurnId = new Map(
    projectionState.productTurnSplitOrdinalByRuntimeTurnId,
  );
  clone.currentProductTurnStartedAtMs = projectionState.currentProductTurnStartedAtMs;
  clone.highspeedModelDurationByTurnId = new Map(projectionState.highspeedModelDurationByTurnId);
  clone.highspeedToolIntervalsByTurnId = new Map(
    [...projectionState.highspeedToolIntervalsByTurnId].map(([turnId, intervals]) => [
      turnId,
      new Map([...intervals].map(([toolCallId, interval]) => [toolCallId, { ...interval }])),
    ]),
  );
  clone.deliveryByPendingInputId = new Map(projectionState.deliveryByPendingInputId);
  clone.currentTurnId = projectionState.currentTurnId;
  clone.currentTurnStartedModelOnly = projectionState.currentTurnStartedModelOnly;
  clone.contextWindowState = { ...projectionState.contextWindowState };
  clone.lastTurnModel = { ...projectionState.lastTurnModel };
  clone.pendingWorktreeCreated = projectionState.pendingWorktreeCreated;
  clone.configModelTouchedByEvent = projectionState.configModelTouchedByEvent;
  clone.configThoughtLevelsTouchedByEvent = projectionState.configThoughtLevelsTouchedByEvent;
  clone.configModeTouchedByEvent = projectionState.configModeTouchedByEvent;
  clone.droppedContentStreamEventCount = projectionState.droppedContentStreamEventCount;
  clone.normalizationDiagnostics = [...projectionState.normalizationDiagnostics];
  return clone;
}

export function adoptProjection(
  projectionState: ProjectionState,
  candidate: ProjectionState,
): void {
  projectionState.snapshot = candidate.snapshot;
  projectionState.rowIndexById = candidate.rowIndexById;
  projectionState.hydrationAccumulator = null;
  projectionState.nextRowId = candidate.nextRowId;
  projectionState.streamingTextRowId = candidate.streamingTextRowId;
  projectionState.streamingReasoningRowId = candidate.streamingReasoningRowId;
  projectionState.outputContinuationTextRowId = candidate.outputContinuationTextRowId;
  projectionState.guideDrainOpen = candidate.guideDrainOpen;
  projectionState.toolRowIdByCallId = candidate.toolRowIdByCallId;
  projectionState.latestListAppsSnapshot = candidate.latestListAppsSnapshot;
  projectionState.openForegroundToolCallIds = candidate.openForegroundToolCallIds;
  projectionState.fileToolInputPreviewByCallId = candidate.fileToolInputPreviewByCallId;
  projectionState.subagentRowIdByAgentId = candidate.subagentRowIdByAgentId;
  projectionState.subagentOutcomeByChildId = candidate.subagentOutcomeByChildId;

  projectionState.completedActivityTotal = candidate.completedActivityTotal;
  projectionState.liveSubagentStopControlByChildId = candidate.liveSubagentStopControlByChildId;
  projectionState.hookRowIdByInvocationId = candidate.hookRowIdByInvocationId;
  projectionState.pendingSessionHookInvocations = candidate.pendingSessionHookInvocations;
  projectionState.rewoundHookInvocationIds = candidate.rewoundHookInvocationIds;
  projectionState.invalidSubagentChildSessionIds = candidate.invalidSubagentChildSessionIds;
  projectionState.messageIdByRowId = candidate.messageIdByRowId;
  projectionState.outputContinuationRowIdByMessageId = candidate.outputContinuationRowIdByMessageId;
  projectionState.entityIdByRowId = candidate.entityIdByRowId;
  projectionState.editTargetByEntityId = candidate.editTargetByEntityId;
  projectionState.currentEditableEntityId = candidate.currentEditableEntityId;
  projectionState.stableCompactCoverageBoundaryRowId = candidate.stableCompactCoverageBoundaryRowId;
  projectionState.turnHeaderRowIdByTurnId = candidate.turnHeaderRowIdByTurnId;
  projectionState.compactMarkerRowIdByOperationId = candidate.compactMarkerRowIdByOperationId;
  projectionState.goalVerifyMarkerRowIdByLifecycleKey =
    candidate.goalVerifyMarkerRowIdByLifecycleKey;
  projectionState.productTurnIdByRuntimeTurnId = candidate.productTurnIdByRuntimeTurnId;
  projectionState.runtimeTurnIdByProductTurnId = candidate.runtimeTurnIdByProductTurnId;
  projectionState.productTurnSplitOrdinalByRuntimeTurnId =
    candidate.productTurnSplitOrdinalByRuntimeTurnId;
  projectionState.currentProductTurnStartedAtMs = candidate.currentProductTurnStartedAtMs;
  projectionState.highspeedModelDurationByTurnId = candidate.highspeedModelDurationByTurnId;
  projectionState.highspeedToolIntervalsByTurnId = candidate.highspeedToolIntervalsByTurnId;
  projectionState.deliveryByPendingInputId = candidate.deliveryByPendingInputId;
  projectionState.currentTurnId = candidate.currentTurnId;
  projectionState.currentTurnStartedModelOnly = candidate.currentTurnStartedModelOnly;
  projectionState.contextWindowState = candidate.contextWindowState;
  projectionState.lastTurnModel = candidate.lastTurnModel;
  projectionState.pendingWorktreeCreated = candidate.pendingWorktreeCreated;
  projectionState.configModelTouchedByEvent = candidate.configModelTouchedByEvent;
  projectionState.configThoughtLevelsTouchedByEvent = candidate.configThoughtLevelsTouchedByEvent;
  projectionState.configModeTouchedByEvent = candidate.configModeTouchedByEvent;
  projectionState.droppedContentStreamEventCount = candidate.droppedContentStreamEventCount;
  projectionState.normalizationDiagnostics = candidate.normalizationDiagnostics;
}

// revision 递进：本事件含任一结构性 delta → revision +1，
// 且携带规则要求 deltas 中必含 state.updated.revision。
export function attachRevision(
  projectionState: ProjectionState,
  deltas: ConversationDelta[],
): ConversationDelta[] {
  if (!deltas.some(deltaBumpsRevision)) return deltas;
  const revision = projectionState.snapshot.revision + 1;
  const last = deltas[deltas.length - 1];
  if (last?.op === "state.updated") {
    return [...deltas.slice(0, -1), { op: "state.updated", patch: { ...last.patch, revision } }];
  }
  return [...deltas, { op: "state.updated", patch: { revision } }];
}
