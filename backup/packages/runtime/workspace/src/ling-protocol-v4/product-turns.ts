import type { SessionEvent, TurnCompletePayload, TurnErrorPayload } from "@ling/contracts";
import {
  parseLingBackgroundTaskNotifications,
  lingBackgroundTaskNotificationToolUpdateStatus,
  type LingParsedBackgroundTaskNotification,
} from "@ling/shared";
import type {
  ConversationDelta,
  GoalState,
  SessionControl,
  ToolCallRow,
  TurnHeaderRow,
  UserInputRow,
} from "@ling/shared/ling-protocol-v4";
import { type CanonicalUserIntentFact } from "./event-normalizer.js";
import {
  buildToolOutput,
  mapTurnResultToHeaderState,
  userInputSubmittedConfig,
} from "./projection-rows.js";
import { ProjectionState } from "./product-state.js";
import {
  ms,
  allocateRow,
  controlPatch,
  findToolRow,
  turnHeaderForEvent,
  upsertTurnHeader,
  markStableForkAssistant,
} from "./product-rows.js";
import { worktreeCreatedRow } from "./product-goals.js";
import { registerCanonicalUserRowTarget } from "./product-targets.js";
import { activeMsForCompletion } from "./product-queue.js";
import { closeStreamingRows } from "./product-stream.js";
import { closeOpenToolRows } from "./product-tools.js";
import { LEGACY_TURN_ERROR_RECOVERABLE_FALLBACK } from "./product-shared.js";

export function onTurnStarted(
  projectionState: ProjectionState,
  fact: CanonicalUserIntentFact,
): ConversationDelta[] {
  const event = fact.event;
  const runtimeTurnId = fact.runtimeTurnId;
  const turnId = fact.productTurnId;
  projectionState.currentTurnId = runtimeTurnId;
  projectionState.currentTurnStartedModelOnly = fact.visibility === "modelOnly";
  // 新 runtimeTurn：product turn 映射归零（1:1），工时基准 = 本轮起点。
  projectionState.productTurnIdByRuntimeTurnId.delete(runtimeTurnId);
  if (turnId !== runtimeTurnId)
    projectionState.productTurnIdByRuntimeTurnId.set(runtimeTurnId, turnId);
  projectionState.runtimeTurnIdByProductTurnId.set(turnId, runtimeTurnId);
  projectionState.productTurnSplitOrdinalByRuntimeTurnId.delete(runtimeTurnId);
  projectionState.currentProductTurnStartedAtMs = ms(event);
  projectionState.streamingTextRowId = null;
  projectionState.streamingReasoningRowId = null;
  projectionState.outputContinuationTextRowId = null;
  projectionState.guideDrainOpen = false;

  // background Agent 的 ToolCallResult 只是 launch ACK，先把工具行收口成
  // success；子 Agent 的真实终态随后只作为 model-only task-notification 开新轮。
  // V4 过去没有按 tool-use-id 消费这条权威事实，因此 429 后卡片会永久停在 completed。
  const deltas: ConversationDelta[] = applyBackgroundTaskNotification(projectionState, fact);
  const prior = projectionState.snapshot.plan;
  if (prior && fact.visibility === "visible" && fact.executionKind === "agent") {
    // 普通输入不能继承旧清单。回放与实时都只认用户提交时绑定的轮次和工具调用。
    const carry =
      fact.source?.kind === "plan" &&
      fact.source.turnId === prior.turnId &&
      fact.source.toolCallId === prior.toolCallId &&
      prior.items.some((item) => item.status !== "completed");
    deltas.push({
      op: "state.updated",
      patch: {
        plan: carry ? { ...prior, turnId, updatedAt: ms(event) } : null,
        ...(carry && prior.toolCallId && fact.planEnabled === false
          ? {
              config: {
                ...projectionState.snapshot.config,
                planEnabled: false,
                planTransition: { turnId, toolCallId: prior.toolCallId, planEnabled: false },
              },
            }
          : {}),
      },
    });
  }
  const sharedContextRef = fact.sharedContextRefs?.[0];
  if (
    sharedContextRef &&
    projectionState.snapshot.sharedContextImport &&
    "contextId" in projectionState.snapshot.sharedContextImport &&
    projectionState.snapshot.sharedContextImport.contextId === sharedContextRef.context_id &&
    (projectionState.snapshot.sharedContextImport.status === "pending" ||
      projectionState.snapshot.sharedContextImport.status === "reserved")
  ) {
    const sharedContextImport = {
      ...projectionState.snapshot.sharedContextImport,
      status: "attached" as const,
    };
    projectionState.snapshot = { ...projectionState.snapshot, sharedContextImport };
    deltas.push({ op: "state.updated", patch: { sharedContextImport } });
  }
  // marker 时机：只有当
  // 本轮实际使用的 provider/model 身份与上一轮不同时，才在 turnHeader 之前落
  // modelChange marker。普通首轮 silentInitial 不产 marker；显式 sourceLess 边界
  // 生成“正在使用”marker。思考深度变化只更新 config.thought，不是模型身份变化。
  // Bug 背景：旧实现在 onModelSelected（切换动作时）即落 marker，草稿态预热会话
  // 切一次模型就会在首条消息上方挂出 [modelChange]。
  if (projectionState.pendingWorktreeCreated) {
    const pending = projectionState.pendingWorktreeCreated;
    projectionState.pendingWorktreeCreated = null;
    deltas.push({
      op: "row.appended",
      row: worktreeCreatedRow(
        projectionState,
        pending.event,
        turnId,
        pending.payload,
        "lightBoundary",
      ),
    });
  }
  const config = projectionState.snapshot.config;
  const hasModel = config.provider !== "" && config.model !== "";
  if (hasModel && projectionState.lastTurnModel.kind === "sourceLess") {
    deltas.push({
      op: "row.appended",
      row: {
        ...allocateRow(
          projectionState,
          event,
          turnId,
          `model-initial:${turnId}:${config.provider}/${config.model}`,
        ),
        kind: "timelineMarker",
        lane: "lightBoundary",
        marker: {
          type: "modelChange",
          toProvider: config.provider,
          toModel: config.model,
          toThought: config.thought,
        },
      },
    });
  } else if (
    hasModel &&
    projectionState.lastTurnModel.kind === "known" &&
    (projectionState.lastTurnModel.provider !== config.provider ||
      projectionState.lastTurnModel.model !== config.model)
  ) {
    deltas.push({
      op: "row.appended",
      row: {
        ...allocateRow(
          projectionState,
          event,
          turnId,
          `model-change:${turnId}:${projectionState.lastTurnModel.provider}/${projectionState.lastTurnModel.model}->${config.provider}/${config.model}`,
        ),
        kind: "timelineMarker",
        // lane 由投影裁决（UI 不得按 marker type 自行推断落位语义）。
        lane: "lightBoundary",
        marker: {
          type: "modelChange",
          fromProvider: projectionState.lastTurnModel.provider,
          fromModel: projectionState.lastTurnModel.model,
          toProvider: config.provider,
          toModel: config.model,
          toThought: config.thought,
        },
      },
    });
  }
  if (hasModel) {
    projectionState.lastTurnModel = {
      kind: "known",
      provider: config.provider,
      model: config.model,
      thought: config.thought,
    };
  }
  const headerBase = allocateRow(projectionState, event, turnId, turnId);
  const header: TurnHeaderRow = {
    ...headerBase,
    kind: "turnHeader",
    origin: fact.turnHeaderOrigin,
    executionKind: fact.executionKind,
    ...(fact.sourceCommandId ? { sourceCommandId: fact.sourceCommandId } : {}),
    ...(fact.originMeta ? { originMeta: fact.originMeta } : {}),

    state: "running",
    startedAt: headerBase.createdAt,
  };
  projectionState.turnHeaderRowIdByTurnId.set(turnId, header.rowId);
  deltas.push({ op: "row.appended", row: header });

  // model-only 输入（goal continuation 等）不产生可见 userInput row。
  if (fact.visibility === "visible") {
    const rowBase = allocateRow(projectionState, event, turnId, fact.entityId);
    const rootSourceCommandId = fact.provenance?.sourceCommandId ?? fact.sourceCommandId;
    const attachments = fact.attachments?.map((attachment, index) => ({
      ...attachment,
      ref: attachment.ref ?? `turn-attachment/${rowBase.rowId}/${index}`,
    }));
    const row: UserInputRow = {
      ...rowBase,
      kind: "userInput",
      text:
        fact.conversationQuotes || fact.botGroupSource
          ? (fact.intentText ?? fact.input)
          : fact.input,
      origin: fact.origin,
      ...(fact.sourceCommandId ? { sourceCommandId: fact.sourceCommandId } : {}),
      ...(rootSourceCommandId ? { rootSourceCommandId } : {}),
      ...(fact.inputOrigin ? { inputOrigin: fact.inputOrigin } : {}),
      ...(fact.conversationQuotes ? { conversationQuotes: fact.conversationQuotes } : {}),
      ...userInputSubmittedConfig(fact),
      ...(fact.botGroupSource ? { botGroupSource: fact.botGroupSource } : {}),
      ...(fact.clientId ? { clientId: fact.clientId } : {}),

      ...(attachments && attachments.length > 0 ? { attachments } : {}),
      ...(fact.source ? { source: fact.source } : {}),
    };
    // workspace checkpoint 以 user messageId 为 targetMessageId。
    // 普通 TurnStarted 也要登记 userInput row 的内部锚点，否则文件摘要 query
    // 只能找到 assistant messageId，展开列表会查不到该轮 checkpoint。
    registerCanonicalUserRowTarget(
      projectionState,
      row.rowId,
      fact.entityId,
      fact.transcriptMessageId
        ? {
            entityId: fact.entityId,
            productTurnId: fact.productTurnId,
            transcriptMessageId: fact.transcriptMessageId,
            coveredByStableCompact: false,
            intent: {
              kind: fact.intentKind,
              text: fact.intentText,
              genUiContext: fact.genUiContext,
              ...(fact.sourceCommandId ? { sourceCommandId: fact.sourceCommandId } : {}),
              ...(fact.inputOrigin ? { inputOrigin: fact.inputOrigin } : {}),
              ...(fact.conversationQuotes ? { conversationQuotes: fact.conversationQuotes } : {}),
              ...(fact.botGroupSource ? { botGroupSource: fact.botGroupSource } : {}),
              ...(fact.clientId ? { clientId: fact.clientId } : {}),
              ...(fact.attachments ? { attachments: fact.attachments } : {}),
              ...(fact.queueItemId ? { queueItemId: fact.queueItemId } : {}),
              ...(fact.admissionSeq !== undefined ? { admissionSeq: fact.admissionSeq } : {}),
              ...(fact.admittedAt !== undefined ? { admittedAt: fact.admittedAt } : {}),
              ...(fact.requestedDelivery ? { requestedDelivery: fact.requestedDelivery } : {}),
              ...(fact.admittedDelivery ? { admittedDelivery: fact.admittedDelivery } : {}),
              ...(fact.fallbackReasonCode ? { fallbackReasonCode: fact.fallbackReasonCode } : {}),
              ...(fact.modelSelection ? { modelSelection: fact.modelSelection } : {}),
              ...(fact.mode ? { mode: fact.mode } : {}),
              ...(fact.planEnabled !== undefined ? { planEnabled: fact.planEnabled } : {}),
              ...(fact.provenance ? { provenance: fact.provenance } : {}),
            },
          }
        : undefined,
    );
    deltas.push({
      op: "row.appended",
      row,
    });
  }

  if (fact.executionKind === "agent") {
    deltas.push({
      op: "state.updated",
      patch: controlPatch(projectionState, {
        phase: "running",
        sessionEnded: false,
        canStop: true,
        stopState: "stoppable",
        stopTargetKind: "assistant",
        activeWorks: [
          {
            kind: fact.origin === "goalContinuation" ? "goalContinuation" : "primaryTurn",
            ...(fact.foregroundExecutionId
              ? { foregroundExecutionId: fact.foregroundExecutionId }
              : {}),
            // 自动中断必须关联实际执行输入，不能由客户端按最后一条消息猜测。
            ...(fact.sourceCommandId ? { sourceCommandId: fact.sourceCommandId } : {}),
            startedAt: ms(event),
          },
        ],
        // 新一轮被接受后，旧错误不再是当前事实（与旧 reducer 同一裁决）。
        lastError: null,
        apiRetry: null,
      }),
    });
  }
  // /goal 的可见 query 用 controlOnly turn 建立 live 时间线身份，
  // 但真实执行属于紧随其后的 goalContinuation。若控制轮也推进 running，连续链路
  // 会短暂生成第二份 activeWorks，恢复投影也会出现伪造的工作生命周期。
  return deltas;
}

export function applyBackgroundTaskNotification(
  projectionState: ProjectionState,
  fact: CanonicalUserIntentFact,
): ConversationDelta[] {
  // 终态与失败原文优先取本轮 originMeta 的结构化结果，不解析 summary 文本。
  // 合并轮的每条通知各自更新自己的工具行。
  return parseLingBackgroundTaskNotifications(fact.input, fact.originMeta).flatMap((parsed) =>
    applyBackgroundTaskNotificationBlock(projectionState, fact, parsed),
  );
}

export function applyBackgroundTaskNotificationBlock(
  projectionState: ProjectionState,
  fact: CanonicalUserIntentFact,
  parsed: LingParsedBackgroundTaskNotification,
): ConversationDelta[] {
  const row = findToolRow(projectionState, parsed.toolUseId);
  if (!row) return [];

  const notificationStatus = lingBackgroundTaskNotificationToolUpdateStatus(
    parsed.notification.status,
  );
  const status: ToolCallRow["status"] =
    notificationStatus === "failed"
      ? "error"
      : notificationStatus === "stopped"
        ? "cancelled"
        : "success";
  const content =
    parsed.notification.result ?? parsed.notification.summary ?? parsed.notification.error;
  const next: ToolCallRow = {
    ...row,
    status,
    ...(content
      ? {
          output: buildToolOutput({ success: status === "success", content }, parsed.toolUseId),
        }
      : {}),
    endedAt: ms(fact.event),
  };
  if (status === "error") {
    next.error = {
      code: "fault.runtime.backgroundTaskFailed",
      message: parsed.notification.error ?? content ?? "Background task failed.",
    };
  } else {
    delete next.error;
  }
  return [{ op: "row.upserted", row: next }];
}

export function onTurnComplete(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const payload = event.payload as TurnCompletePayload;
  projectionState.outputContinuationTextRowId = null;
  const headerState = mapTurnResultToHeaderState(payload.resultType);
  const header = turnHeaderForEvent(projectionState, event);
  if (header?.executionKind === "controlOnly") {
    // controlOnly 没有 Agent 工时；尤其不能把 duration=0 下发给旧 UI，后者会为了
    // 可读性把 0 秒格式化成“已工作 1 秒”。这里只收口可见轮次，不碰 session control——
    // 除了 draft 的离场（见 leaveDraftAfterControlOnlyTurn）。
    const deltas = [
      ...upsertTurnHeader(
        projectionState,
        event,
        headerState,
        undefined,
        payload.historyRoundCount,
      ),
      ...leaveDraftAfterControlOnlyTurn(
        projectionState,
        payload.resultType === "success" ? "completedSuccess" : "completedInterrupted",
      ),
    ];
    projectionState.currentTurnId = null;
    // turn 收口后 model-only 标记随之失效，避免影响下一次归属判断。
    projectionState.currentTurnStartedModelOnly = false;
    return deltas;
  }
  const phase: SessionControl["phase"] =
    payload.resultType === "success"
      ? "completedSuccess"
      : payload.resultType === "cancelled"
        ? "completedInterrupted"
        : "error";
  const streamClose = payload.resultType === "success" ? "complete" : "interrupted";
  const activeMs = activeMsForCompletion(projectionState, event, payload.duration);

  // stopPausesActiveGoalTarget：stop 作用于任何 foreground work 时，
  // active/verifying 的 goal 强制进入 paused，等待显式 resumeGoal。
  const goal = projectionState.snapshot.goal;
  const pausedGoal: GoalState | undefined =
    payload.resultType === "cancelled" &&
    (goal?.status === "active" || goal?.status === "verifying")
      ? { ...goal, status: "paused" }
      : undefined;

  // stopKeepsQueueAndDisablesAutoDrain（stop 效果）：中断后 queue 原样保留
  // 且不自动消费 → 形成暂停队列；pauseReason 只用于 UI 解释原因，不参与路由裁决。
  const heldQueue =
    payload.resultType === "cancelled" &&
    payload.preserveQueueAutoDrainOnCancel !== true &&
    projectionState.snapshot.queue.items.length > 0 &&
    (projectionState.snapshot.queue.autoDrain ||
      projectionState.snapshot.queue.pauseReason !== "stopped")
      ? {
          ...projectionState.snapshot.queue,
          autoDrain: false,
          pauseReason: "stopped" as const,
        }
      : undefined;

  const deltas: ConversationDelta[] = [
    ...closeStreamingRows(projectionState, streamClose),
    // turn 终态一并收口在飞的 foreground tool row（收口不变量：被 profile
    // 过滤的 inputText 流必须被不可过滤的 row.upserted 蕴含，见 profiles.ts）。
    ...closeOpenToolRows(
      projectionState,
      event,
      payload.resultType === "cancelled" ? "cancelled" : "error",
    ),
    ...upsertTurnHeader(projectionState, event, headerState, activeMs, payload.historyRoundCount),
    ...(payload.resultType === "success" ? markStableForkAssistant(projectionState, event) : []),
    {
      op: "state.updated",
      patch: controlPatch(
        projectionState,
        {
          phase,
          sessionEnded: phase !== "error",
          canStop: false,
          stopState: "idle",
          stopTargetKind: "unknown",
          activeWorks: [],
          // 旧 V4 reducer 没有消费 ModelNetworkStatus，补投影后若 turn
          // 直接进入终态仍不清理，会让“重新连接中”残留到下一轮。
          apiRetry: null,
        },
        pausedGoal,
        heldQueue,
      ),
    },
  ];
  projectionState.currentTurnId = null;
  // turn 收口后 model-only 标记随之失效，避免影响下一次归属判断。
  projectionState.currentTurnStartedModelOnly = false;
  return deltas;
}

/**
 * draft 只有一种离场方式：第一轮收口。phase `draft` 的定义是「纯内存、从未有过真实内容、CLI 重启即
 * 消失」；一条 controlOnly 轮一旦收口，会话已有一段持久化的可见历史，再叫 draft 就与
 * 冷恢复矛盾——store 种子会给它一个终态 phase，而活投影却停在 draft。中枢直接启动
 * 的会话只有一条 controlOnly 启动轮，活投影 phase 恒为 draft，sessions-index 摘要因此被 task-index
 * syncer 当 draft 丢弃，侧栏要等重启才出现。所以 controlOnly 收口只在**会话仍是 draft**时推进 phase
 * （成功 → completedSuccess，取消 → completedInterrupted，失败 → error）；非 draft 会话上的控制轮
 * 照旧不碰 session control（goal 的可见 query 轮不得伪造 running / 工时，见 onTurnStarted）。
 */
export function leaveDraftAfterControlOnlyTurn(
  projectionState: ProjectionState,
  phase: Exclude<SessionControl["phase"], "draft" | "prewarming" | "running">,
): ConversationDelta[] {
  if (projectionState.snapshot.control.phase !== "draft") return [];
  return [
    {
      op: "state.updated",
      patch: controlPatch(projectionState, {
        phase,
        sessionEnded: phase !== "error",
        canStop: false,
        stopState: "idle",
        stopTargetKind: "unknown",
        activeWorks: [],
      }),
    },
  ];
}

export function onTurnError(
  projectionState: ProjectionState,
  event: SessionEvent,
): ConversationDelta[] {
  const payload = event.payload as TurnErrorPayload;
  projectionState.outputContinuationTextRowId = null;
  if (turnHeaderForEvent(projectionState, event)?.executionKind === "controlOnly") {
    const deltas = [
      ...upsertTurnHeader(projectionState, event, "failed"),
      ...leaveDraftAfterControlOnlyTurn(projectionState, "error"),
    ];
    projectionState.currentTurnId = null;
    // turn 收口后 model-only 标记随之失效，避免影响下一次归属判断。
    projectionState.currentTurnStartedModelOnly = false;
    return deltas;
  }
  // TurnError 结束的是当前 turn，
  // 不是已经 accepted 的 future input。旧 reducer 没有 terminal queue patch，core 为了
  // 防止 error 后悬挂只能先发 TurnSteerDiscarded，造成用户消息丢失；现在把现有 queue
  // 原样转成 error-paused，等待显式 setAutoDrain(true) 恢复 FIFO。
  const heldQueue =
    projectionState.snapshot.queue.items.length > 0
      ? {
          ...projectionState.snapshot.queue,
          autoDrain: false,
          pauseReason: "error" as const,
        }
      : undefined;
  return [
    ...closeStreamingRows(projectionState, "interrupted"),
    ...closeOpenToolRows(projectionState, event, "error"),
    ...upsertTurnHeader(projectionState, event, "failed", undefined, undefined),
    {
      op: "state.updated",
      patch: controlPatch(
        projectionState,
        {
          phase: "error",
          sessionEnded: false,
          canStop: false,
          stopState: "idle",
          stopTargetKind: "unknown",
          activeWorks: [],
          // 事件侧尚未携带 fault.* 分类，先透传错误类型，待补齐分类后再细化映射。
          lastError: {
            code: payload.error.code ?? payload.error.type ?? "fault.runtime.unknown",
            message: payload.error.message,
            recoverable: payload.error.retryable ?? LEGACY_TURN_ERROR_RECOVERABLE_FALLBACK,
            at: ms(event),
            // 旧投影把所有 TurnError 都写成 runtime，丢失 adapter 已识别的 provider/network 事实。
            source: payload.error.attribution?.source ?? "runtime",
            traceId: String(event.traceId),
            ...(payload.error.detail ? { detail: payload.error.detail } : {}),
            ...(payload.error.underlyingErrorMessage
              ? { underlyingErrorMessage: payload.error.underlyingErrorMessage }
              : {}),
            ...(payload.error.underlyingErrorDetail
              ? { underlyingErrorDetail: payload.error.underlyingErrorDetail }
              : {}),
            ...(payload.error.attribution ? { attribution: payload.error.attribution } : {}),
          },
          // 同 onTurnComplete：终态是重试生命周期的兜底清理边界。
          apiRetry: null,
        },
        undefined,
        heldQueue,
      ),
    },
  ];
}
