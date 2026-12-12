import type {
  PluginUiAppToolCallRequestedPayload,
  PluginUiResourceListChangedPayload,
  PluginUiResourceUpdatedPayload,
  SessionEvent,
  WorkspaceMcpAdmissionUpdatedPayload,
} from "@ling/contracts";
import { SessionEventType } from "@ling/contracts";
import { isLingModelRetryRecoveryProgressPayload } from "@ling/shared";
import type { ConversationDelta, HookExecutionProjection } from "@ling/shared/ling-protocol-v4";
import { type CanonicalConversationFact } from "./event-normalizer.js";
import { ProjectionState } from "./product-state.js";
import { onTurnStarted, onTurnComplete, onTurnError } from "./product-turns.js";
import { flushPendingSessionHookInvocations, onHookRunLifecycle } from "./product-hooks.js";
import { acceptsActiveModelEvent, ms, findRow } from "./product-rows.js";
import {
  onModelStreaming,
  setApiRetry,
  onModelNetworkStatus,
  onStreamRecoveryStarted,
  onStreamRecoveryTailDiscarded,
  onStreamRecoveryRetryStarted,
} from "./product-stream.js";
import { onModelSelected, onModelComplete, onCompactLifecycle } from "./product-model.js";
import {
  onToolCallScheduled,
  onStreamingToolIdentity,
  onToolCallActivity,
  onToolCallProgress,
  onToolCallResult,
  onToolCallError,
} from "./product-tools.js";
import {
  onPermissionRequested,
  onPluginInstallRequested,
  settlePermission,
  onPermissionResolved,
  onPermissionDenied,
  onUserInputAutoResolutionUpdated,
  onWorkspaceHookReviewRequested,
  onWorkspaceHookReviewSettled,
  onWorkspaceHookReviewSuperseded,
  onWorkspaceHookAdmissionUpdated,
} from "./product-permissions.js";
import {
  onTurnSteerQueued,
  onTurnSteerDeliveryChanged,
  onTurnSteerDispatchChanged,
  onTurnSteerEditLockChanged,
  onTurnSteerDrained,
  onTurnSteerDiscarded,
  onSessionInputPromoted,
  onTurnSteerReordered,
  onQueueAutoDrainChanged,
  onFollowupModeChanged,
  onSessionModeChanged,
} from "./product-queue.js";
import {
  onTargetChanged,
  onTargetVerification,
  onSessionForked,
  onWorktreeCreated,
} from "./product-goals.js";
import {
  onBackgroundTaskLifecycle,
  onSubagentSpawned,
  onSubagentMessage,
  onSubagentStopped,
} from "./product-agents.js";
import { rowIdForMessageId } from "./product-targets.js";

export function reduce(
  projectionState: ProjectionState,
  fact: CanonicalConversationFact,
): ConversationDelta[] {
  const event = fact.event;
  switch (event.type) {
    case SessionEventType.SessionCreated:
      return onSessionCreated(projectionState, event);
    case SessionEventType.SessionResumed:
      return onSessionResumed(projectionState, event);
    case SessionEventType.SessionTitleUpdated:
      return onSessionTitleUpdated(projectionState, event);
    case SessionEventType.TurnStarted:
      if (fact.semanticKind !== "userIntent") return [];
      return [
        ...onTurnStarted(projectionState, fact),
        // model-only 维护 turn（manual /compact、goal continuation）没有资格
        // 承载 SessionStart 摘要；pending 保持到下一条 user-visible 真实 turn。
        ...(projectionState.currentTurnStartedModelOnly
          ? []
          : flushPendingSessionHookInvocations(projectionState, fact.productTurnId)),
      ];
    case SessionEventType.ModelStreaming: {
      if (fact.semanticKind !== "assistantSegment") return [];
      projectionState.guideDrainOpen = false;
      const shouldClearApiRetry =
        acceptsActiveModelEvent(projectionState, event) &&
        isLingModelRetryRecoveryProgressPayload(
          event.payload as unknown as Record<string, unknown>,
        );
      const streamingDeltas = onModelStreaming(projectionState, fact);
      return shouldClearApiRetry
        ? [...streamingDeltas, ...setApiRetry(projectionState, null)]
        : streamingDeltas;
    }
    case SessionEventType.ModelNetworkStatus:
      return onModelNetworkStatus(projectionState, event);
    case SessionEventType.StreamRecoveryStarted:
      return onStreamRecoveryStarted(projectionState, event);
    case SessionEventType.StreamRecoveryTailDiscarded:
      return onStreamRecoveryTailDiscarded(projectionState, event);
    case SessionEventType.StreamRecoveryRetryStarted:
      return onStreamRecoveryRetryStarted(projectionState, event);
    case SessionEventType.ModelSelected:
      return onModelSelected(projectionState, event);
    case SessionEventType.ModelComplete:
      return onModelComplete(projectionState, event);
    case SessionEventType.ToolCallScheduled:
      return onToolCallScheduled(projectionState, event);
    case SessionEventType.StreamingToolLedgerUpdated:
      return onStreamingToolIdentity(projectionState, event);
    case SessionEventType.ToolCallStarted:
      return onToolCallActivity(projectionState, event);
    case SessionEventType.ToolCallProgress:
      return onToolCallProgress(projectionState, event);
    case SessionEventType.ToolCallResult:
      return onToolCallResult(projectionState, event);
    case SessionEventType.ToolCallError:
      return onToolCallError(projectionState, event);
    case SessionEventType.PermissionRequested:
      return onPermissionRequested(projectionState, event);
    case SessionEventType.PluginInstallRequested:
      return onPluginInstallRequested(projectionState, event);
    case SessionEventType.PluginInstallResolved:
      return acceptsActiveModelEvent(projectionState, event)
        ? settlePermission(
            projectionState,
            String((event.payload as { toolCallId: string }).toolCallId),
            "running",
          )
        : [];
    case SessionEventType.PermissionResolved:
      return onPermissionResolved(projectionState, event);
    case SessionEventType.PermissionDenied:
      return onPermissionDenied(projectionState, event);
    case SessionEventType.PluginUiResourceUpdated: {
      // live-only，不改快照；renderer 按 subscribers 派发给沙箱实例。
      const payload = event.payload as PluginUiResourceUpdatedPayload;
      return [
        {
          op: "pluginUi.resourceUpdated",
          pluginId: payload.pluginId,
          serverName: payload.serverName,
          uri: payload.uri,
          subscribers: payload.subscribers,
        },
      ];
    }
    case SessionEventType.PluginUiResourceListChanged: {
      const payload = event.payload as PluginUiResourceListChangedPayload;
      return [
        {
          op: "pluginUi.resourceListChanged",
          pluginId: payload.pluginId,
          serverName: payload.serverName,
          subscribers: payload.subscribers,
        },
      ];
    }
    case SessionEventType.PluginUiInstanceClosed: {
      const payload = event.payload as PluginUiResourceListChangedPayload;
      return [{ op: "pluginUi.instanceClosed", ...payload }];
    }
    case SessionEventType.PluginUiAppToolCallRequested: {
      // App-Provided Tools 信箱：live-only，投递给 subscribers 里唯一的实例。
      const payload = event.payload as PluginUiAppToolCallRequestedPayload;
      return [
        {
          op: "pluginUi.appToolCall",
          activity: payload.activity,
          ...(payload.cancelled ? { cancelled: true } : {}),
          pluginId: payload.pluginId,
          serverName: payload.serverName,
          subscribers: payload.subscribers,
          callId: payload.callId,
          toolName: payload.toolName,
          arguments: payload.arguments,
        },
      ];
    }
    case SessionEventType.UserInputAutoResolutionUpdated:
      return onUserInputAutoResolutionUpdated(projectionState, event);
    case SessionEventType.WorkspaceHookReviewRequested:
      return onWorkspaceHookReviewRequested(projectionState, event);
    case SessionEventType.WorkspaceHookReviewSettled:
      return onWorkspaceHookReviewSettled(projectionState, event);
    case SessionEventType.WorkspaceHookReviewSuperseded:
      return onWorkspaceHookReviewSuperseded(projectionState, event);
    case SessionEventType.WorkspaceHookAdmissionUpdated:
      return onWorkspaceHookAdmissionUpdated(event);
    case SessionEventType.WorkspaceMcpAdmissionUpdated: {
      const payload = event.payload as WorkspaceMcpAdmissionUpdatedPayload;
      const workspaceMcpAdmission = payload.pendingCount > 0 ? payload : null;
      return [{ op: "state.updated", patch: { workspaceMcpAdmission } }];
    }
    case SessionEventType.HookRunStarted:
    case SessionEventType.HookRunProgress:
    case SessionEventType.HookRunCompleted:
    case SessionEventType.HookRunFailed:
    case SessionEventType.HookRunBlocked:
      return onHookRunLifecycle(projectionState, event);
    case SessionEventType.TurnSteerQueued:
      return onTurnSteerQueued(projectionState, event);
    case SessionEventType.TurnSteerDeliveryChanged:
      return onTurnSteerDeliveryChanged(projectionState, event);
    case SessionEventType.TurnSteerDispatchChanged:
      return onTurnSteerDispatchChanged(projectionState, event);
    case SessionEventType.TurnSteerEditLockChanged:
      return onTurnSteerEditLockChanged(projectionState, event);
    case SessionEventType.TurnSteerDrained:
      return onTurnSteerDrained(projectionState, event);
    case SessionEventType.TurnSteerDiscarded:
      return onTurnSteerDiscarded(projectionState, event);
    case SessionEventType.SessionInputPromoted:
      return onSessionInputPromoted(projectionState, event);
    case SessionEventType.TurnSteerReordered:
      return onTurnSteerReordered(projectionState, event);
    case SessionEventType.QueueAutoDrainChanged:
      return onQueueAutoDrainChanged(projectionState, event);
    case SessionEventType.FollowupModeChanged:
      return onFollowupModeChanged(projectionState, event);
    case SessionEventType.SessionModeChanged:
      return onSessionModeChanged(projectionState, event);
    case SessionEventType.TurnComplete:
      return onTurnComplete(projectionState, event);
    case SessionEventType.TurnError:
      return onTurnError(projectionState, event);
    case SessionEventType.CompactStarted:
    case SessionEventType.CompactCompleted:
    case SessionEventType.CompactFailed:
      return onCompactLifecycle(projectionState, event);
    case SessionEventType.TargetChanged:
      return onTargetChanged(projectionState, event);
    case SessionEventType.TargetCompletionVerification:
      return onTargetVerification(projectionState, event);
    case SessionEventType.SessionForked:
      return onSessionForked(projectionState, event);
    case SessionEventType.WorktreeCreated:
      return onWorktreeCreated(projectionState, event);
    case SessionEventType.RewindTriggered:
      return onRewindTriggered(projectionState, event);
    case SessionEventType.BackgroundTaskStarted:
    case SessionEventType.BackgroundTaskUpdated:
    case SessionEventType.BackgroundTaskCompleted:
      return onBackgroundTaskLifecycle(projectionState, event);

    case SessionEventType.SubagentSpawned:
      return onSubagentSpawned(projectionState, event);
    case SessionEventType.SubagentMessage:
      return onSubagentMessage(projectionState, event);
    case SessionEventType.SubagentStopped:
      return onSubagentStopped(projectionState, event);
    default:
      return [];
  }
}

/** A persisted started-only Hook cannot still be running after a real runtime resume. */
export function onSessionResumed(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const endedAt = ms(event);
  const deltas: ConversationDelta[] = [];
  // Runtime epoch 切换前尚未归位的 session Hook 不得附着到新 epoch 的下一轮；
  // 新 Runtime 会重新产生自己的 resume SessionStart lifecycle。
  projectionState.pendingSessionHookInvocations.clear();
  for (const row of projectionState.snapshot.rows.window) {
    if (row.kind !== "hookInvocation" || row.state !== "running") continue;
    const executions = row.executions.map(
      (execution): HookExecutionProjection =>
        execution.state === "running"
          ? {
              ...execution,
              state: "failed",
              outcome: "cancelled",
              endedAt,
              durationMs: Math.max(0, endedAt - execution.startedAt),
            }
          : execution,
    );
    deltas.push({
      op: "row.upserted",
      row: {
        ...row,
        state: "failed",
        executions,
        endedAt,
        durationMs: Math.max(0, endedAt - row.startedAt),
      },
    });
  }
  const pendingInteractions = projectionState.snapshot.pendingInteractions.filter(
    (interaction) =>
      interaction.payload.kind !== "workspaceHookReview" &&
      interaction.payload.kind !== "pluginInstall",
  );
  if (pendingInteractions.length !== projectionState.snapshot.pendingInteractions.length) {
    // reviewFlowId/generation 只在单个 Runtime controller 内单调。
    // Runtime 重启后旧 Requested 会先被 replay，而新 flow 又从 generation=1 开始；
    // SessionResumed 是明确的新 Runtime epoch 边界，必须先淘汰旧 Runtime 无法再解析的审核。
    deltas.push({ op: "state.updated", patch: { pendingInteractions } });
  }
  // 软门禁:resume 后 activate 会重新上报 admission 状态。
  // epoch 清理时置 null,避免旧 Runtime 的提示条残留到新 Runtime 接管前。
  if (projectionState.snapshot.workspaceHookAdmission !== null) {
    deltas.push({ op: "state.updated", patch: { workspaceHookAdmission: null } });
  }
  // 冷恢复的旧提示不是当前授权事实，等新 gate 重读后再显示。
  if (projectionState.snapshot.workspaceMcpAdmission) {
    deltas.push({ op: "state.updated", patch: { workspaceMcpAdmission: null } });
  }
  return deltas;
}

/**
 * rewind/edit/retry 的 live 投影截断（editUserQuery/retryTurn 的
 * `row.removed(target 起)`）。RewindTriggered 带 targetMessageId → 反查 rowId →
 * 从该行所属 turn 的首行（turnHeader）起整段移除，让 live 订阅者即时看到截断，
 * 后续 editRerun 新 turn 走既有事件路径追加。冷订阅/刷新的 truncated transcript
 * 由 transcript 合成 hydration 兜底重建。
 * messageId 反查不到（user 行暂无 messageId、或迟到）时返回空，不误删。
 */
export function onRewindTriggered(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const payload = event.payload as {
    targetMessageId?: string;
    scope?: string;
    branchCutAfterMessageId?: string;
    branchGeneration?: number;
    createdMessageId?: string;
    reason?: string;
  };
  if (payload.scope === "workspace" && payload.reason === "file_summary_rewind") {
    const targetMessageId = payload.targetMessageId;
    if (!targetMessageId) return [];
    const targetRowId = rowIdForMessageId(projectionState, targetMessageId);
    if (targetRowId === null) return [];
    const targetRow = findRow(projectionState, targetRowId);
    if (!targetRow) return [];
    const headerRowId = projectionState.turnHeaderRowIdByTurnId.get(targetRow.turnId);
    const headerRow = headerRowId !== undefined ? findRow(projectionState, headerRowId) : undefined;
    if (headerRow?.kind !== "turnHeader" || !headerRow.fileChanges) return [];
    return [
      {
        op: "row.upserted",
        row: {
          ...headerRow,
          fileChanges: {
            ...headerRow.fileChanges,
            state: "reverted",
          },
        },
      },
    ];
  }
  // 新语义只消费带 branchGeneration/cut 的已提交 conversation rewind；createdMessageId
  // 仅兼容旧 transcript。失败/冲突不发事件，因此不会制造 UI 假截断。
  const applied =
    (payload.branchGeneration !== undefined && payload.branchCutAfterMessageId !== undefined) ||
    payload.createdMessageId !== undefined;
  if ((payload.scope !== "conversation" && payload.scope !== "both") || !applied) return [];
  const targetMessageId = payload.targetMessageId;
  if (!targetMessageId) return [];
  const targetRowId = rowIdForMessageId(projectionState, targetMessageId);
  if (targetRowId === null) return [];
  const targetRow = findRow(projectionState, targetRowId);
  if (!targetRow) return [];
  // 从该行所属 turn 的首行起移除（整段 turn 被 rewind/edit/retry 替换）。
  const turnHeaderRowId =
    projectionState.turnHeaderRowIdByTurnId.get(targetRow.turnId) ?? targetRowId;
  const fromRowId = Math.min(turnHeaderRowId, targetRowId);
  // 清理被移除行的 messageId/tool 索引，避免悬挂映射。
  for (const [rowId] of projectionState.messageIdByRowId) {
    if (rowId >= fromRowId) projectionState.messageIdByRowId.delete(rowId);
  }
  for (const [messageId, rowId] of projectionState.outputContinuationRowIdByMessageId) {
    if (rowId >= fromRowId) projectionState.outputContinuationRowIdByMessageId.delete(messageId);
  }
  for (const [rowId, entityId] of projectionState.entityIdByRowId) {
    if (rowId >= fromRowId) {
      projectionState.entityIdByRowId.delete(rowId);
      projectionState.editTargetByEntityId.delete(entityId);
    }
  }
  for (const [hookInvocationId, rowId] of projectionState.hookRowIdByInvocationId) {
    if (rowId >= fromRowId) {
      projectionState.rewoundHookInvocationIds.add(hookInvocationId);
      projectionState.hookRowIdByInvocationId.delete(hookInvocationId);
    }
  }
  return [{ op: "row.removed", fromRowId }];
}

// ── 生命周期 ──

export function onSessionCreated(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const payload = event.payload as { contextWindow?: number };
  projectionState.contextWindowState.maxTokens = payload.contextWindow ?? null;
  // draft 语义：会话实体已存在、无 row；phase 保持 draft，无可见 delta。
  return [];
}

// renameSession / 自动标题：SessionTitleUpdated(title, source) → 更新 meta。
// custom（用户重命名）优先级最高，已 custom 后不再被 generated 覆盖（与 core titleSource 一致）。
export function onSessionTitleUpdated(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const payload = event.payload as {
    title?: string;
    source?: string;
  };
  const title = payload.title ?? "";
  // core 的 titleSource 有 4 值（default/first_input/generated/custom）；投影 meta 归一为
  // default/generated/custom（first_input 归入 generated：都属"非用户显式"）。
  const source: "default" | "generated" | "custom" =
    payload.source === "custom" ? "custom" : payload.source === "default" ? "default" : "generated";
  const prev = projectionState.snapshot.meta;
  if (prev.titleSource === "custom" && source === "generated") return [];
  if (prev.title === title && prev.titleSource === source) return [];
  return [
    {
      op: "state.updated",
      patch: { meta: { title, titleSource: source } },
    },
  ];
}
