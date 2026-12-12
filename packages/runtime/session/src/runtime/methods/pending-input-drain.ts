import { PLUGIN_DISCOVERY_INPUT } from "@ling/contracts";
import { parseRuntimeInputPresentation } from "@ling/contracts";
import {
  unpublishedPermissionGrants,
  recoverPendingPermissionGrant,
} from "../permission-grant-recovery.js";
import { runtimeInputMetadata } from "../../agent/runtime-input-presentation.js";
import { refreshWorkspaceTrustAdmission } from "./mcp.js";
import { withConversationQuotes } from "../helpers/conversation-quotes.js";
import {
  SessionEventType,
  createMessageId,
  createSessionEvent,
  traceContextToLogContext,
} from "../deps.js";
import type {
  MessageId,
  PendingSteerInputInfo,
  PendingTurnInput,
  QueryId,
  SessionEvent,
  TraceContext,
  TurnId,
} from "../deps.js";
import {
  buildUserContentFromTurn,
  measureUtf8Bytes,
  previewInput,
  resolveTurnAttachments,
} from "../helpers/index.js";
import type { ActiveTurnSteeringState, DrainedPendingInputDiagnostics } from "../types.js";
import {
  attachGenUiContext,
  createRuntimeUserEntry,
  realUserRuntimeMetadata,
  type RuntimeMessageEntry,
} from "../../agent/message-history.js";
import type { SessionContext } from "../internal.js";

function pendingInputDelivery(pendingInput: PendingTurnInput | undefined): "guide" | "queue" {
  const delivery = pendingInput?.delivery ?? pendingInput?.intent?.admittedDelivery;
  return delivery === "guide" ? "guide" : "queue";
}

function isInlineGuide(pendingInput: PendingTurnInput): boolean {
  return (
    pendingInput.commandKind !== "sendGoalCommand" &&
    pendingInput.commandKind !== "compact" &&
    pendingInputDelivery(pendingInput) === "guide"
  );
}

/**
 * 用户亲手 steer 进来的输入（App、远控、bot 都标 `user_steer`）。协调者、信箱、工具跟进也走 steer，
 * 它们不算。入队时和取出时共用这一个判据；取出后写进历史的 metadata 在带附件或 source 时不留标记，
 * 所以不能从历史反推。
 */
export function isUserSteer(input: Pick<PendingTurnInput, "inputPresentation">): boolean {
  return input.inputPresentation === "user_steer";
}

function firstInlineGuideIndex(activeTurn: ActiveTurnSteeringState): number {
  // pendingInputs 同时承载 future queue 与 current-turn guide，只检查
  // 数组队首，导致先入队的普通消息把后续显式 guide 永久挡住。delivery 才是消费车道；
  // 这里只在 guide 子序列内保持 admission FIFO，普通 queue 留在原位等待外层提升。
  return activeTurn.pendingInputs.findIndex(isInlineGuide);
}

function withQueryId(traceContext: TraceContext, queryId: QueryId | undefined): TraceContext {
  return queryId ? { ...traceContext, queryId } : traceContext;
}

export function hasInlineGuidePendingInput(
  this: SessionContext,
  activeTurn: ActiveTurnSteeringState,
): boolean {
  const guideIndex = firstInlineGuideIndex(activeTurn);
  const pendingInput = guideIndex >= 0 ? activeTurn.pendingInputs[guideIndex] : undefined;
  return (
    this.activeTurn === activeTurn &&
    !this.permissionFullAccessPending &&
    !this.queueExternalDrainActive &&
    !this.pendingInputReservations.has(pendingInput?.id ?? "") &&
    pendingInput?.commandKind !== "sendGoalCommand" &&
    pendingInput?.commandKind !== "compact" &&
    pendingInputDelivery(pendingInput) === "guide"
  );
}

/**
 * 当前 product turn 被 stop/interrupted，或 FIFO barrier 阻止安全 inline 时，把尚未消费的
 * guide 原地改投普通 queue。正常可消费的 text-only guide 仍在当前 active turn 内续跑。
 */
export async function fallbackPendingGuidesToQueue(
  this: SessionContext,
  options: {
    activeTurn: ActiveTurnSteeringState;
    events?: SessionEvent[];
    reasonCode: "guide.noToolBoundary" | "guide.turnInterrupted";
    traceContext: TraceContext;
  },
): Promise<number> {
  if (this.activeTurn !== options.activeTurn) return 0;
  let changed = 0;
  for (const pendingInput of options.activeTurn.pendingInputs) {
    if (pendingInputDelivery(pendingInput) !== "guide") continue;
    const intent = pendingInput.intent
      ? {
          ...pendingInput.intent,
          admittedDelivery: "queue" as const,
          fallbackReasonCode: options.reasonCode,
        }
      : undefined;
    const event = this.createEvent(
      SessionEventType.TurnSteerDeliveryChanged,
      {
        admittedDelivery: "queue",
        fallbackReasonCode: options.reasonCode,
        ...(intent ? { intent } : {}),
        pendingInputId: pendingInput.id,
        requestedDelivery: "guide",
        targetTurnId: options.activeTurn.turnId,
      },
      options.traceContext,
    );
    await this.appendEvent(event, options.traceContext);
    options.events?.push(event);
    pendingInput.delivery = "queue";
    if (intent) pendingInput.intent = intent;
    changed += 1;
    this.logger?.debug("Guide input fell back to ordinary queue", {
      ...traceContextToLogContext(options.traceContext),
      event: "turn.guide.fell_back",
      fallbackReasonCode: options.reasonCode,
      module: "core.runtime",
      pendingInputId: pendingInput.id,
      status: "completed",
      targetTurnId: options.activeTurn.turnId,
    });
  }
  return changed;
}

export async function drainPendingInput(
  this: SessionContext,
  options: {
    activeTurn: ActiveTurnSteeringState;
    events: SessionEvent[];
    traceContext: TraceContext;
  },
): Promise<DrainedPendingInputDiagnostics | undefined> {
  if (this.permissionFullAccessPending || this.activeTurn !== options.activeTurn) return undefined;
  if (unpublishedPermissionGrants.has(this)) await recoverPendingPermissionGrant(this);
  if (this.permissionFullAccessPending || this.activeTurn !== options.activeTurn) return undefined;
  // Guide 出队先移除内存、后落事件；完整消费期间不能从旧投影捕获授权目标。
  this.pendingInputDrains = (this.pendingInputDrains ?? 0) + 1;
  try {
    return await drainPendingInputUnlocked.call(this, options);
  } finally {
    this.pendingInputDrains -= 1;
  }
}

async function drainPendingInputUnlocked(
  this: SessionContext,
  options: Parameters<typeof drainPendingInput>[0],
): Promise<DrainedPendingInputDiagnostics | undefined> {
  // 同一边界按 admission FIFO 取出全部已等待的 guide。普通 queue 只能由 bootstrap 在
  // session-ready + goal gate 后提升，留在原位，不能偷跑，也不能阻塞当前轮引导。
  // sendQueuedNow 已 reserve 的 guide 只能由 reservation owner 提升；取到它为止，避免
  // stop barrier 期间同一输入又被当前 turn 消费一次，后面的 guide 也不越过它。
  const pendingInputs: PendingTurnInput[] = [];
  for (const pendingInput of options.activeTurn.pendingInputs) {
    if (!isInlineGuide(pendingInput)) continue;
    if (this.pendingInputReservations.has(pendingInput.id)) break;
    pendingInputs.push(pendingInput);
  }
  if (pendingInputs.length === 0) return undefined;
  for (const pendingInput of pendingInputs) {
    options.activeTurn.pendingInputs.splice(
      options.activeTurn.pendingInputs.indexOf(pendingInput),
      1,
    );
  }
  const drainedQueryIds = pendingInputs.flatMap((pendingInput) =>
    pendingInput.queryId ? [pendingInput.queryId] : [],
  );
  const queryIds = drainedQueryIds.length > 0 ? drainedQueryIds : undefined;

  const drainedAt = Date.now();
  const messageIds: MessageId[] = [];
  const runtimeEntries: RuntimeMessageEntry[] = [];
  // 每条 guide 的记录、移出队列（promote）与显示（drained 事件）按条完成，组装请求时才合并。
  // 修复原因：整批提交后才发 drained 事件时，后一条写库失败会让前一条已保存、已移出队列，
  // 却没有生成正式的 user 行，实时界面上看不到它。
  for (const pendingInput of pendingInputs) {
    const messageId = createMessageId();
    // 投递语义缺省按 queue（排队消费=独立轮）；guide 由 v4 命令面
    // 按 inputRouting 显式标注。落到持久 metadata 供冷恢复还原同一切分。
    const delivery = pendingInput.delivery ?? "queue";
    // 每条输入记自己的 query；一起取出时不能都归到最后一条。
    const inputTraceContext = withQueryId(options.traceContext, pendingInput.queryId);
    const resolvedAttachments = await resolveTurnAttachments(pendingInput.attachments, {
      artifactStore: this.artifactStore,
      fileSystemPort: this.fileSystemPort,
      imageProcessorPort: this.imageProcessorPort,
      sessionId: this.sessionId,
      traceContext: inputTraceContext,
      turnId: options.activeTurn.turnId,
      workingDirectory: this.workingDirectory,
    });
    // 只在实际 guide 消费且无附件时固化新标记；审批反馈仍走原合同。
    const inputPresentation =
      delivery === "guide" && !pendingInput.source && !pendingInput.attachments?.length
        ? parseRuntimeInputPresentation(pendingInput.inputPresentation)
        : undefined;
    const runtimeEntry = createRuntimeUserEntry(
      buildUserContentFromTurn(
        withConversationQuotes(
          pendingInput.input,
          pendingInput.intent?.conversationQuotes,
          pendingInput.intent?.botGroupSource,
        ),
        resolvedAttachments,
      ),
      runtimeInputMetadata(inputPresentation) ?? realUserRuntimeMetadata(),
    );
    await this.persistUserPrompt(
      messageId,
      pendingInput.input,
      resolvedAttachments,
      inputTraceContext,
      {
        steerDelivery: delivery,
        inputPresentation,
        sessionInputId: pendingInput.id,
        sourceCommandId:
          pendingInput.intent?.sourceCommandId ?? String(pendingInput.queryId ?? pendingInput.id),
        clientId: pendingInput.intent?.clientId,
        intent: pendingInput.intent,
      },
    );
    // 写库成功后才进入内存历史。
    // 修复原因：先进内存历史时，写库失败的 guide 仍在队列里，下一轮请求却已经带着它；
    // 用户继续队列后，模型会看到它两次，冷恢复后又只剩一次。
    // 修复原因：历史只给自己的副本记时间，交给本轮请求的这一份没有时间；不带展示标记的 Guide
    // 是静默段的锚点，没有时间时本轮再也不发静默提醒，冷恢复后却会发。先记时间，两边同一份。
    const entry = {
      ...attachGenUiContext(runtimeEntry, pendingInput.intent?.genUiContext),
      time: this.now().getTime(),
    };
    this.messageHistory.addEntries([entry]);
    runtimeEntries.push(entry);
    // 按原始来源判断；附件会省略展示标记，不能把合成消息误当成用户输入。
    if (
      this.mcpTrustAdmissionRead &&
      runtimeInputMetadata(pendingInput.inputPresentation)?.source !== "legacy_synthetic"
    ) {
      await refreshWorkspaceTrustAdmission(this, inputTraceContext);
    }
    messageIds.push(messageId);
    const event = this.createEvent(
      SessionEventType.TurnSteerDrained,
      {
        injectedMessageIds: [messageId],
        pendingInputIds: [pendingInput.id],
        drainedInputs: [
          {
            pendingInputId: pendingInput.id,
            messageId,
            text: pendingInput.input,
            delivery,
            ...(pendingInput.intent ? { intent: pendingInput.intent } : {}),
            ...(pendingInput.toolDisallowlist
              ? { toolDisallowlist: pendingInput.toolDisallowlist }
              : {}),
          },
        ],
        ...(pendingInput.queryId ? { queryIds: [pendingInput.queryId] } : {}),
        targetTurnId: options.activeTurn.turnId,
      },
      inputTraceContext,
    );
    await this.appendEvent(event, inputTraceContext);
    options.events.push(event);
    this.logger?.debug("Turn steer drained", {
      ...traceContextToLogContext(inputTraceContext),
      drainedCount: 1,
      event: "turn.steer.drained",
      injectedMessageIds: [messageId],
      inputPreviews: [previewInput(pendingInput.input)],
      inputSizes: [measureUtf8Bytes(pendingInput.input)],
      module: "core.runtime",
      pendingInputIds: [pendingInput.id],
      queryIds: pendingInput.queryId ? [pendingInput.queryId] : undefined,
      queuedDurationsMs: [drainedAt - pendingInput.queuedAt.getTime()],
      status: "completed",
      targetTurnId: options.activeTurn.turnId,
    });
  }

  const pendingInputIds = pendingInputs.map((pendingInput) => pendingInput.id);
  const toolDisallowlist = [
    ...new Set(pendingInputs.flatMap((pendingInput) => pendingInput.toolDisallowlist ?? [])),
  ];
  // 同一边界取出多条时，最后一条带意图的输入决定下一 step 的模型、权限与 Plan。
  const intent = pendingInputs.findLast((pendingInput) => pendingInput.intent)?.intent;
  return {
    injectedMessageIds: messageIds,
    ...(intent ? { intent } : {}),
    pluginDiscoveryUi: pendingInputs.every(
      (item) => item.intent?.[PLUGIN_DISCOVERY_INPUT] === true,
    ),
    latestMessageId: messageIds.at(-1),
    pendingInputIds,
    queryIds,
    runtimeEntries,
    ...(toolDisallowlist.length > 0 ? { toolDisallowlist } : {}),
    userSteered: pendingInputs.some(isUserSteer),
  };
}

export async function discardPendingInput(
  this: SessionContext,
  options: {
    activeTurn: ActiveTurnSteeringState;
    events?: SessionEvent[];
    reason: "turn_cancelled" | "turn_failed" | "session_resumed";
    traceContext: TraceContext;
  },
): Promise<void> {
  if (this.activeTurn !== options.activeTurn) return;
  const pendingInputs = options.activeTurn.pendingInputs.splice(0);
  if (pendingInputs.length === 0) return;
  const pendingInputIds = pendingInputs.map((pendingInput) => pendingInput.id);

  const event = createSessionEvent(
    SessionEventType.TurnSteerDiscarded,
    this.sessionId,
    {
      pendingInputIds,
      reason: options.reason,
      targetTurnId: options.activeTurn.turnId,
    },
    {
      traceId: options.activeTurn.traceContext.traceId,
      turnId: options.activeTurn.turnId,
    },
  );
  await this.appendEvent(event, options.traceContext);
  options.events?.push(event);
  this.logger?.debug("Turn steer discarded", {
    ...traceContextToLogContext(options.traceContext),
    discardedCount: pendingInputs.length,
    event: "turn.steer.discarded",
    module: "core.runtime",
    pendingInputIds,
    reason: options.reason,
    status: "completed",
    targetTurnId: options.activeTurn.turnId,
  });
}

export async function discardPersistedPendingSteerInputs(
  this: SessionContext,
  traceContext: TraceContext,
): Promise<number> {
  // （重启不保留队列）：先清扫账本残留 admitted——事件日志是
  // 内存的，崩溃后投影里什么都没有，账本是唯一痕迹（含 background wake：后台
  // 子进程随 CLI 重启已死，其未消费通知不可恢复）。留痕（discarded/session_resumed）
  // 不静默，用户/诊断可查「这条输入去哪了」。
  try {
    const admitted =
      (await this.sessionStore?.listSessionInputs?.({
        sessionID: this.sessionId,
        status: "admitted",
      })) ?? [];
    for (const record of admitted) {
      await this.sessionStore?.settleSessionInput?.({
        id: record.id,
        sessionID: this.sessionId,
        status: "discarded",
        reason: "session_resumed",
      });
    }
  } catch (error) {
    this.logger?.warn("Failed to sweep admitted session inputs on resume", {
      ...traceContextToLogContext(traceContext),
      errorMessage: error instanceof Error ? error.message : String(error),
      event: "session_input.resume_sweep_failed",
      module: "core.runtime",
      status: "failed",
    });
  }

  const projection = await this.rebuildProjection();
  const pendingInputs = projection.pendingSteerInputs;
  if (pendingInputs.length === 0) return 0;

  const pendingByTurn = new Map<TurnId, PendingSteerInputInfo[]>();
  for (const pendingInput of pendingInputs) {
    const group = pendingByTurn.get(pendingInput.targetTurnId) ?? [];
    group.push(pendingInput);
    pendingByTurn.set(pendingInput.targetTurnId, group);
  }

  for (const [targetTurnId, group] of pendingByTurn) {
    const pendingInputIds = group.map((item) => item.pendingInputId);
    const event = createSessionEvent(
      SessionEventType.TurnSteerDiscarded,
      this.sessionId,
      {
        pendingInputIds,
        reason: "session_resumed",
        targetTurnId,
      },
      {
        traceId: traceContext.traceId,
        turnId: targetTurnId,
      },
    );
    await this.appendEvent(event, traceContext);
    this.logger?.debug("Turn steer discarded", {
      ...traceContextToLogContext(traceContext),
      discardedCount: group.length,
      event: "turn.steer.discarded",
      module: "core.runtime",
      pendingInputIds,
      reason: "session_resumed",
      status: "completed",
      targetTurnId,
    });
  }

  return pendingInputs.length;
}
