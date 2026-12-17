import type { ModelStreamingPayload, SessionEvent } from "@ling/contracts";
import { SessionEventType } from "@ling/contracts";
import { LING_FILE_STREAMING_TOOL_INPUT_PREVIEW_MIN_INTERVAL_MS } from "@ling/shared";
import type { ConversationDelta, ConversationSnapshot } from "@ling/shared/ling-protocol-v4";
import { type ConversationNormalizationDiagnostic } from "./event-normalizer.js";
import { ProjectionState } from "./product-state.js";
import { isRunning, ms } from "./product-rows.js";
import {
  type SessionConfigSeed,
  sameSparseModelSelection,
  cloneSparseModelSelection,
  type SessionUsageSeed,
  type SessionSubagentsSeed,
  TransactionalMap,
  boundEndedSubagentPreviews,
} from "./product-shared.js";
import { countCompletedActivities, recountCompletedActivities } from "./product-agents.js";

export function getSnapshot(projectionState: ProjectionState): ConversationSnapshot {
  return projectionState.snapshot;
}

export function setRuntimeInitialization(
  projectionState: ProjectionState,
  state: NonNullable<ConversationSnapshot["runtimeInitialization"]>,
  minimumSeq = projectionState.snapshot.seq + 1,
  minimumRevision = projectionState.snapshot.revision + 1,
): void {
  projectionState.snapshot = {
    ...projectionState.snapshot,
    runtimeInitialization: state,
    seq: Math.max(projectionState.snapshot.seq, minimumSeq),
    revision: Math.max(projectionState.snapshot.revision, minimumRevision),
  };
}

export function setPendingCommands(
  projectionState: ProjectionState,
  pendingCommands: ConversationSnapshot["pendingCommands"],
  minimumSeq = 0,
): ConversationDelta[] {
  projectionState.snapshot = {
    ...projectionState.snapshot,
    pendingCommands,
    seq: Math.max(projectionState.snapshot.seq + 1, minimumSeq),
  };
  return [{ op: "state.updated", patch: { pendingCommands } }];
}

export function getDroppedContentStreamEventCount(projectionState: ProjectionState): number {
  return projectionState.droppedContentStreamEventCount;
}

export function getNormalizationDiagnostics(
  projectionState: ProjectionState,
): readonly ConversationNormalizationDiagnostic[] {
  return projectionState.normalizationDiagnostics;
}

export function establishedStreamingAppend(
  projectionState: ProjectionState,
  event: SessionEvent,
): string | null {
  if (event.type !== SessionEventType.ModelStreaming || !isRunning(projectionState)) return null;
  const payload = event.payload as ModelStreamingPayload;
  if (payload.kind === "text_delta" && projectionState.streamingTextRowId !== null)
    return payload.delta;
  if (payload.kind === "reasoning_delta" && projectionState.streamingReasoningRowId !== null) {
    return payload.delta;
  }
  if (
    payload.kind === "tool_input_delta" &&
    projectionState.toolRowIdByCallId.has(String(payload.toolCallId))
  ) {
    const state = projectionState.fileToolInputPreviewByCallId.get(String(payload.toolCallId));
    if (state) {
      if (
        state.lastPublishedAt !== null &&
        ms(event) - state.lastPublishedAt < LING_FILE_STREAMING_TOOL_INPUT_PREVIEW_MIN_INTERVAL_MS
      ) {
        return "";
      }
      // 上界估算必须包含窗口内累计 suffix；只算当前 delta 会低估下一份 wire snapshot。
      return `${state.pendingAppend}${payload.delta}`;
    }
    return payload.delta;
  }
  return null;
}

export function seedConfig(projectionState: ProjectionState, seed: SessionConfigSeed): void {
  const config = { ...projectionState.snapshot.config };
  let changed = false;
  if (!config.permissionGrant && seed.permissionGrant) {
    config.permissionGrant = seed.permissionGrant;
    changed = true;
  }
  if (!projectionState.configModelTouchedByEvent) {
    if (
      Object.hasOwn(seed, "modelSelection") &&
      !sameSparseModelSelection(config.modelSelection, seed.modelSelection)
    ) {
      // 恢复的空选择也有明确语义，不能因为 falsy 而保留历史事件里的旧选型。
      config.modelSelection = seed.modelSelection
        ? cloneSparseModelSelection(seed.modelSelection)
        : undefined;
      changed = true;
    }
    if (seed.provider !== undefined && config.provider !== seed.provider) {
      config.provider = seed.provider;
      changed = true;
    }
    if (seed.model !== undefined && config.model !== seed.model) {
      config.model = seed.model;
      changed = true;
    }
    if (seed.thought !== undefined && config.thought !== seed.thought) {
      config.thought = seed.thought;
      changed = true;
    }
  }
  const seedThoughtLevels = seed.thoughtLevels;
  if (
    !projectionState.configThoughtLevelsTouchedByEvent &&
    seedThoughtLevels !== undefined &&
    (config.thoughtLevels.length !== seedThoughtLevels.length ||
      config.thoughtLevels.some((value, index) => value !== seedThoughtLevels[index]))
  ) {
    config.thoughtLevels = [...seedThoughtLevels];
    changed = true;
  }
  if (!projectionState.configModeTouchedByEvent && seed.mode && config.mode !== seed.mode) {
    config.mode = seed.mode;
    changed = true;
  }
  if (
    !projectionState.configModeTouchedByEvent &&
    seed.planEnabled !== undefined &&
    config.planEnabled !== seed.planEnabled
  ) {
    config.planEnabled = seed.planEnabled;
    changed = true;
  }
  if (changed) {
    projectionState.snapshot = { ...projectionState.snapshot, config };
  }
}

export function seedSharedContextImport(
  projectionState: ProjectionState,
  source: ConversationSnapshot["sharedContextImport"] | null | undefined,
): void {
  const title = source?.title.trim();
  if (!title) return;
  if (
    projectionState.snapshot.sharedContextImport?.title === title &&
    (source as { contextId?: string }).contextId ===
      (projectionState.snapshot.sharedContextImport as { contextId?: string }).contextId &&
    (source as { status?: string }).status ===
      (projectionState.snapshot.sharedContextImport as { status?: string }).status
  ) {
    return;
  }
  projectionState.snapshot = {
    ...projectionState.snapshot,
    sharedContextImport: {
      ...source,
      title,
    },
  };
}

export function seedUsage(projectionState: ProjectionState, seed: SessionUsageSeed): void {
  const current = projectionState.snapshot.usage;
  const currentContextWindow = current.contextWindow;
  if (currentContextWindow) {
    projectionState.contextWindowState.usedTokens = currentContextWindow.usedTokens;
  }
  // 未知容量也有内部用量事实；迟到的恢复种子不能覆盖真实 ModelComplete/Compact 水位。
  if (projectionState.contextWindowState.usedTokens > 0) {
    return;
  }
  const seededContextWindow = seed.contextWindow;
  if (!Number.isFinite(seededContextWindow.usedTokens) || seededContextWindow.usedTokens <= 0) {
    return;
  }
  const cumulative = {
    inputTokens: seed.cumulative?.inputTokens ?? current.cumulative.inputTokens,
    outputTokens: seed.cumulative?.outputTokens ?? current.cumulative.outputTokens,
    cacheReadTokens: seed.cumulative?.cacheReadTokens ?? current.cumulative.cacheReadTokens,
    cacheWriteTokens: seed.cumulative?.cacheWriteTokens ?? current.cumulative.cacheWriteTokens,
  };
  if (projectionState.contextWindowState.touchedByEvent) {
    // 同类守卫：显式 ModelSelected.contextWindow（含 null）是日志权威容量，
    // hydration seed 只能补回更准确的 token 事实，不得覆盖 maxTokens 或重新显示 null。
    projectionState.contextWindowState.usedTokens = seededContextWindow.usedTokens;
    projectionState.snapshot = {
      ...projectionState.snapshot,
      usage: {
        contextWindow: currentContextWindow
          ? {
              ...(seededContextWindow.maxTokens === currentContextWindow.maxTokens
                ? seededContextWindow
                : currentContextWindow),
              maxTokens: currentContextWindow.maxTokens,
              usedTokens: seededContextWindow.usedTokens,
            }
          : null,
        cumulative,
      },
    };
    return;
  }
  if (
    seededContextWindow.maxTokens !== null &&
    (!Number.isFinite(seededContextWindow.maxTokens) || seededContextWindow.maxTokens <= 0)
  ) {
    return;
  }

  // 合成历史事件只有零用量占位；种子补真实水位，未知容量不妨碍内部保留 token。
  projectionState.contextWindowState.usedTokens = seededContextWindow.usedTokens;
  projectionState.contextWindowState.maxTokens = seededContextWindow.maxTokens;
  projectionState.snapshot = {
    ...projectionState.snapshot,
    usage: {
      contextWindow:
        seededContextWindow.maxTokens === null
          ? null
          : { ...seededContextWindow, maxTokens: seededContextWindow.maxTokens },
      cumulative,
    },
  };
}

export function seedSubagents(projectionState: ProjectionState, seed: SessionSubagentsSeed): void {
  const childSessionIds = [...new Set(seed.childSessionIds)];
  const allowed = new Set(childSessionIds);
  projectionState.invalidSubagentChildSessionIds = new Set(
    projectionState.snapshot.rows.window.flatMap((row) =>
      row.kind === "subagent" && row.childSessionId && !allowed.has(row.childSessionId)
        ? [row.childSessionId]
        : [],
    ),
  );
  const running = seed.running
    .filter((item) => allowed.has(item.childSessionId))
    .map((item) => {
      const { stopControl: _stopControl, ...display } = item;
      return display;
    });
  const runningIds = new Set(running.map((item) => item.childSessionId));
  const endedById = new Map(
    (projectionState.snapshot.subagents?.ended ?? []).map((item) => [item.childSessionId, item]),
  );
  // SendMessage 的新终态不在父会话 Agent tool part 内；用同一持久化 child 查询补齐。
  for (const item of seed.ended ?? []) {
    const prior = endedById.get(item.childSessionId);
    if (!prior || (item.endedAt ?? 0) > (prior.endedAt ?? 0))
      endedById.set(item.childSessionId, item);
  }
  projectionState.subagentOutcomeByChildId = new TransactionalMap(
    childSessionIds.map((childSessionId) => {
      const item = endedById.get(childSessionId);
      return [
        childSessionId,
        {
          status: runningIds.has(childSessionId) ? "running" : (item?.status ?? "lost"),
          endedAt: runningIds.has(childSessionId) ? 0 : (item?.endedAt ?? 0),
          ...(seed.parentMessageIdsByChildId?.[childSessionId]
            ? { parentMessageIds: [...seed.parentMessageIdsByChildId[childSessionId]] }
            : {}),
        },
      ];
    }),
  );
  const dismissed = projectionState.snapshot.activitySummaryDismissed;
  // 冷恢复先回放输入，再补目录；旧 child 未出现在回放中时也必须归入历史，不能复活本轮结果。
  const archivedSeedIds = (seed.ended ?? [])
    .filter(
      (item) =>
        dismissed &&
        allowed.has(item.childSessionId) &&
        !runningIds.has(item.childSessionId) &&
        (item.endedAt ?? 0) <= dismissed.at,
    )
    .map((item) => item.childSessionId);
  projectionState.snapshot = {
    ...projectionState.snapshot,
    ...(dismissed && archivedSeedIds.length > 0
      ? {
          activitySummaryDismissed: {
            ...dismissed,
            subagentIds: [...new Set([...dismissed.subagentIds, ...archivedSeedIds])],
          },
        }
      : {}),
    subagents: {
      // 非空 cold manifest 必须至少从 1 开始；renderer 用 0 区分尚未建立权威态，
      // 否则旧 session 的 stateRevision=0 会让 child tab 失效同步被永久跳过。
      revision: Math.max(childSessionIds.length > 0 ? 1 : 0, Math.floor(seed.revision)),
      childSessionIds,
      running,
      endedTotal: Math.max(0, childSessionIds.length - running.length),
      // 冷恢复先回放结束事件，再校验持久化目录；整体替换曾丢掉有效的 ended 摘要。
      // 只保留合法且未重新运行的 child，会话内结束记录继续可见。
      ended: boundEndedSubagentPreviews(
        [...endedById.values()].filter(
          (item) => allowed.has(item.childSessionId) && !runningIds.has(item.childSessionId),
        ),
      ),
    },
  };
  projectionState.completedActivityTotal = recountCompletedActivities(projectionState);
  projectionState.snapshot = {
    ...projectionState.snapshot,
    completedActivityCount: countCompletedActivities(projectionState),
  };
}
