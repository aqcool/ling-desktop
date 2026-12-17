import { prepareDelegation } from "./subagent.js";
import {
  CompactPhase,
  CompactReason,
  CompactTimelineStatus,
  CompactTrigger,
  SessionEventType,
  buildCompactSummaryMessage,
  buildManualCompactBoundary,
  createChildTraceContext,
  createCompactBoundaryId,
  createMessageId,
  createPartId,
  getModelUsageTotalTokens,
  type Model,
  type SessionEvent,
  type ToolCallId,
  type TraceContext,
} from "../deps.js";
import {
  ModelRetryReason,
  type ModelNetworkStatusEvent,
  type DesktopPiStream,
  type ModelInputMessage,
  type ModelToolContract,
} from "@ling/contracts";
import type {
  CompactTimelineContext,
  DesktopPiCompaction,
  RuntimeModelStreamSnapshot,
} from "../types.js";
import type { DesktopPiContextWindow, DesktopSession } from "@ling/pi-runtime/contract";
import type { SessionContext } from "../internal.js";
import { buildRuntimeProviderRequestMessages } from "../helpers/runtime-provider-request-messages.js";
import { throwIfTurnAborted } from "../helpers/index.js";
import { recordModelHistoryRound, type RegularTurnLoopState } from "./turn-loop-state.js";
import {
  captureAssistantPersistenceAnchor,
  completeTextTurn,
  finishModelStepWithoutToolCalls,
} from "./turn-stop.js";
import { projectPiToolResults } from "./turn-tools.js";
import {
  commitAssistantToTurnRequest,
  hasAssistantReasoningContent,
} from "./turn-output-token-continuation.js";
import { projectModelMedia, projectModelResponse } from "./model.js";
import { persistTextBlockParts } from "./message-persistence.js";
import { persistCancelledStreamSnapshot } from "./cancelled-stream-persistence.js";
import { recordMainTurnCacheHitUsage, recordMainTurnModelUsage } from "./turn-model-step-usage.js";
import { persistCompactTimelineEvent } from "./compact-active-helpers.js";
import { runCompactSummaryModelRequest } from "./compact-summary-model-request.js";
import { createRefreshRuntimeHeadersBeforeModelAttempt } from "./model-runtime-headers.js";

// Pi 的 maxAttempts 是重试次数，桌面的同名字段还包含首次请求。仅投影状态，不参与调度。
function projectPiRetry(
  runtime: SessionContext,
  trace: TraceContext,
  events: SessionEvent[],
): Parameters<DesktopSession>[0]["onRetry"] {
  return async ({ attempt, maxAttempts, delayMs }) => {
    const last = events.findLast((e) => e.type === SessionEventType.ModelNetworkStatus)?.payload as
      | ModelNetworkStatusEvent
      | undefined;
    if (last?.type !== "model_request_failed") return;
    const reason =
      Object.values(ModelRetryReason).find((value) => value === last.reason) ??
      ModelRetryReason.NetworkError;
    using sink = runtime.createModelStatusSink(trace, events);
    await sink.publish({
      type: "model_retry_scheduled",
      traceId: last.traceId,
      turnId: last.turnId,
      sessionId: last.sessionId,
      requestId: last.requestId,
      providerId: last.providerId,
      modelId: last.modelId,
      transport: last.transport,
      statusCode: last.statusCode,
      message: last.message,
      timestamp: new Date().toISOString(),
      attempt,
      maxAttempts: maxAttempts + 1,
      nextAttempt: attempt + 1,
      delayMs,
      reason,
    });
  };
}

export async function runDesktopTurn(runtime: SessionContext, state: RegularTurnLoopState) {
  const { model, turnTraceContext: trace, turnAbortSignal: signal } = state;
  const cwd = runtime.config.workingDirectory;
  if (!cwd) throw new Error("Desktop session runtime unavailable");
  // Plan 禁用命令。只读沙箱仍可执行隔离命令，文件工具的写入单独拦截。
  const readOnly = () => runtime.getPlanEnabled() || runtime.getMode() === "plan";
  const isReadTool = (name: string) =>
    [
      "update_plan",
      "read",
      "ls",
      "find",
      "grep",
      "browser_list",
      "browser_snapshot",
      "browser_screenshot",
    ].includes(name);
  const { entries } = state.turnRequestState;
  const inputStart = state.desktopInputStart ?? entries.length;
  const incoming = buildRuntimeProviderRequestMessages(runtime, {
    entries: entries.slice(inputStart),
    model,
  });
  const inputContext = await projectModelMedia.call(runtime, {
    messages: incoming.messages,
    model,
    traceContext: trace,
    latestRealUserMessageIndex: incoming.diagnostics.latestRealUserMessageIndex,
  });
  type Exchange = Awaited<ReturnType<typeof projectDesktopResponse>>;
  let pending: Exchange | undefined;
  let finalAssistant: Exchange["assistantMessageId"] | undefined;
  function canUseTool(name: string) {
    return (
      !signal.aborted &&
      (!readOnly() || isReadTool(name)) &&
      !(security.sandbox?.readOnly && (name === "write" || name === "edit")) &&
      (runtime.config.toolAllowlist === undefined ||
        runtime.config.toolAllowlist.some((tool) => tool.toLowerCase() === name.toLowerCase())) &&
      !runtime.config.toolDisallowlist?.some((tool) => tool.toLowerCase() === name.toLowerCase()) &&
      !state.toolDisallowlist?.some((tool) => tool.toLowerCase() === name.toLowerCase())
    );
  }
  const child = runtime.config.taskType === "subagent_child";
  const security = (await runtime.readPiSecurity?.()) ?? { permissionsEnabled: false };
  const mode = runtime.getMode();
  const delegation = await prepareDelegation(
    runtime,
    security,
    state,
    canUseTool,
    () => pending?.assistantMessageId,
  );
  // 协议桥始终存在。只有宿主本轮实际提供浏览器后端时，Pi 才应注册控制工具。
  const browser = child || security.sandbox ? undefined : runtime.browserControlPort;
  const backends = await browser
    ?.list({ sessionId: runtime.sessionId, turnId: state.turnId, traceContext: trace, signal })
    .catch(() => {
      signal.throwIfAborted();
      runtime.logger?.warn("Browser plugin unavailable");
      return [];
    });
  const turn = await runtime.pi.run({
    sandbox: security.sandbox,
    webSearchEnabled: security.webSearchEnabled,
    webSearch: child || readOnly() || security.sandbox ? undefined : security.webSearch,
    permissionMode: security.permissionsEnabled
      ? mode === "guarded" || mode === "yolo"
        ? mode
        : "build"
      : undefined,
    memory:
      !child &&
      state.userMemory &&
      runtime.readPiMemoryEnabled &&
      (!runtime.config.taskType ||
        ["interactive", "fork", "selection_side_chat"].includes(runtime.config.taskType))
        ? {
            enabled: runtime.readPiMemoryEnabled,
            path: runtime.config.projectDirectory ?? runtime.config.workspacePath ?? cwd,
            identity: runtime.config.workspaceIdentity,
            capture: false,
            warn: (action) => runtime.logger?.warn("Pi memory unavailable", { action }),
          }
        : undefined,
    delegation,
    child: child
      ? {
          prompt: runtime.config.subagentContext?.agentPrompt ?? "",
          tools: [...(runtime.config.toolAllowlist ?? [])],
        }
      : undefined,
    cwd,
    sessionId: runtime.sessionId,
    turnId: state.turnId,
    userMessageId: state.userMessageId,
    prompt: state.input,
    model,
    signal,
    inputContext,
    readOnly: readOnly(),
    browserControl: backends?.length ? browser : undefined,
    compactWindow: runtime.config.compact?.contextWindow,
    compactReserve: runtime.config.compact?.bufferTokens,
    onRetry: projectPiRetry(runtime, trace, state.events),
    compaction: desktopCompactionProjection(runtime, model, trace, state.events, { state }),
    async projectRequest(messages, tools, stream, context) {
      throwIfTurnAborted(signal);
      if (child && state.modelStepCount >= (runtime.config.maxTurns ?? 32))
        throw new Error("Pi subagent turn limit exceeded");
      if (pending) throw new Error("Pi requested a model before tool settlement");
      finalAssistant = undefined;
      const exchange = await projectDesktopResponse(
        runtime,
        state,
        messages,
        tools,
        stream,
        context,
      );
      if (exchange.toolCalls.length) {
        state.toolCallCount += exchange.toolCalls.length;
        if (commitAssistantToTurnRequest(runtime, state, exchange.result, exchange.toolCalls))
          recordModelHistoryRound(state);
        pending = exchange;
      } else {
        const next = await finishModelStepWithoutToolCalls.call(runtime, state, {
          ...exchange,
          deferCompletion: true,
        });
        if (next !== "continue") finalAssistant = exchange.assistantMessageId;
      }
      return exchange.assistantMessageId;
    },
    takeSteering() {
      const steering = state.drainedSteerForNextRequest;
      state.drainedSteerForNextRequest = undefined;
      return steering
        ? buildRuntimeProviderRequestMessages(runtime, { entries: steering.runtimeEntries, model })
            .messages
        : [];
    },
    async settle(results) {
      if (
        !pending ||
        results.length !== pending.toolCalls.length ||
        new Set(results.map((r) => r.toolCallId)).size !== results.length ||
        pending.toolCalls.some(
          (call) => !results.some((r) => r.toolCallId === call.id && r.toolName === call.name),
        )
      )
        throw new Error("Desktop tool results do not match the pending model step");
      const exchange = pending;
      pending = undefined;
      await projectPiToolResults.call(runtime, state, {
        ...exchange,
        desktopResults: results,
      });
    },
    canUseTool,
    async confirm(id, name, input, reason, dialogSignal, onSessionAllow) {
      if (dialogSignal.aborted) return false;
      const toolCallId = id as ToolCallId;
      const riskLevel = isReadTool(name) ? "low" : "high";
      const request = {
        requestId: crypto.randomUUID(),
        toolName: name,
        toolCallId,
        input,
        riskLevel,
        reason,
        ...(onSessionAllow
          ? { optionsPolicy: "session-always-allow" as const }
          : { approvalMode: "user-once" as const, optionsPolicy: "no-always-allow" as const }),
      } as const;
      const response = runtime.permissionBroker.requestPermission(
        {
          ...request,
          mode,
          ruleId: "pi.extension.confirm",
          requestedAt: new Date(),
          sessionId: runtime.sessionId,
          turnId: state.turnId,
          traceId: state.traceId,
        },
        { signal: dialogSignal },
      );
      const [result] = await Promise.all([
        // 请求登记后通信仍可能中断。按拒绝结算，避免审批卡片一直停在等待状态。
        response.catch(() => undefined),
        (async () => {
          await response.registered;
          const event = runtime.createEvent(SessionEventType.PermissionRequested, request, trace);
          await runtime.appendEvent(event, trace);
          state.events.push(event);
        })(),
      ]);
      const allowed =
        !dialogSignal.aborted && result?.decision === "allow" && result.modifiedInput === undefined;
      const resolved = runtime.createEvent(
        SessionEventType.PermissionResolved,
        {
          requestId: request.requestId,
          toolCallId,
          decision: allowed ? "allow" : "deny",
          reason: result?.reason,
        },
        trace,
      );
      await runtime.appendEvent(resolved, trace);
      state.events.push(resolved);
      if (!allowed || dialogSignal.aborted) return false;
      if (
        result.sessionPermissionUpdates?.some(
          (update) =>
            update.type === "addRules" &&
            update.behavior === "allow" &&
            update.rules.some((rule) => rule.toolName === name),
        )
      )
        onSessionAllow?.();
      return true;
    },
  });
  throwIfTurnAborted(signal);
  if (pending) throw new Error("Pi ended before tool settlement");
  if (finalAssistant) await completeTextTurn(runtime, state, finalAssistant);
  return turn;
}

// Pi 已经选定这一次请求。这里仅消费流并写桌面事实，错误直接回 SDK 裁决。
async function projectDesktopResponse(
  runtime: SessionContext,
  state: RegularTurnLoopState,
  messages: ModelInputMessage[],
  tools: ModelToolContract[],
  stream: DesktopPiStream,
  context: DesktopPiContextWindow,
) {
  const { model, turnAbortSignal, events } = state;
  const modelTraceContext = createChildTraceContext(state.turnTraceContext, {
    attributes: {
      querySource: "main_turn",
      providerId: String(model.providerId),
      modelId: String(model.modelId),
    },
  });
  const assistantCreatedAt = Date.now();
  const assistantMessageId = createMessageId();
  const assistantPersistenceAnchor = captureAssistantPersistenceAnchor(runtime);
  await runtime.persistAssistantMessage(
    assistantMessageId,
    state.currentUserMessageId,
    assistantCreatedAt,
    undefined,
    modelTraceContext,
    model,
  );
  await runtime.persistPart(
    {
      type: "step-start",
      id: createPartId(),
      sessionID: runtime.sessionId,
      messageID: assistantMessageId,
    },
    modelTraceContext,
  );
  const request = runtime.createEvent(
    SessionEventType.ModelRequest,
    {
      messages,
      providerId: String(model.providerId),
      modelId: String(model.modelId),
      querySource: "main_turn",
      toolCount: tools.length,
      iteration: state.modelStepCount,
    },
    modelTraceContext,
  );
  await runtime.appendEvent(request, modelTraceContext);
  events.push(request);
  const networkEventStartIndex = events.length;
  let snapshot: RuntimeModelStreamSnapshot = { text: "", reasoning: [] };
  const result = await projectModelResponse
    .call(
      runtime,
      {
        assistantMessageId,
        abortSignal: turnAbortSignal,
        events,
        maxOutputTokens: model.optionSpecs.maxOutputTokens.max,
        messages,
        model,
        tools,
        traceContext: modelTraceContext,
        onStreamSnapshot(value) {
          snapshot = value;
        },
      },
      stream,
    )
    .catch(async (error) => {
      await recordMainTurnModelUsage(runtime, state, {
        assistantMessageId,
        error,
        model,
        modelTraceContext,
        networkEventStartIndex,
        startedAt: assistantCreatedAt,
        status: turnAbortSignal.aborted ? "cancelled" : "error",
      });
      if (turnAbortSignal.aborted) {
        await persistCancelledStreamSnapshot(runtime, {
          assistantCreatedAt,
          assistantMessageId,
          snapshot,
          traceContext: modelTraceContext,
        });
      } else {
        await runtime.sessionStore?.removeMessage({
          sessionID: runtime.sessionId,
          messageID: assistantMessageId,
        });
        if (runtime.latestConversationMessageId === assistantMessageId)
          runtime.latestConversationMessageId =
            assistantPersistenceAnchor.latestConversationMessageId;
        if (runtime.latestAssistantMessageId === assistantMessageId) {
          runtime.latestAssistantMessageId = assistantPersistenceAnchor.latestAssistantMessageId;
          runtime.latestAssistantTurnId = assistantPersistenceAnchor.latestAssistantTurnId;
        }
      }
      throw error;
    });

  throwIfTurnAborted(turnAbortSignal);
  const toolCalls = runtime
    .extractToolCallsFromResult(result)
    .filter((call) => !call.providerExecuted);
  state.modelResponse = result.text;
  state.modelStepCount++;
  state.tokenCount += getModelUsageTotalTokens(result.usage);
  const time = { start: assistantCreatedAt, end: Date.now() };
  for (const reasoning of result.reasoning?.filter(hasAssistantReasoningContent) ?? []) {
    await runtime.persistPart(
      {
        type: "reasoning",
        id: createPartId(),
        sessionID: runtime.sessionId,
        messageID: assistantMessageId,
        text: reasoning.text,
        metadata: reasoning.providerOptions,
        blockIndex: reasoning.blockIndex,
        time,
      },
      modelTraceContext,
    );
  }
  await persistTextBlockParts(
    runtime,
    {
      messageId: assistantMessageId,
      textBlocks: result.textBlocks,
      text: result.text,
      time,
    },
    modelTraceContext,
  );
  if (result.usage?.cacheReadTokens)
    runtime.messageHistory.setCacheHit(result.usage.cacheReadTokens);
  const complete = runtime.createEvent(
    SessionEventType.ModelComplete,
    {
      content: result.text,
      // 供应商标称容量可能大于 Pi 本轮有效窗口，容量和压缩线必须来自同一次请求。
      contextWindow: context.contextWindow,
      autoCompactThresholdTokens: context.autoCompactThresholdTokens,
      querySource: "main_turn",
      stopReason: result.finishReason,
      usage: result.usage,
      cacheHit: recordMainTurnCacheHitUsage(runtime, result.usage),
      contextUsageBreakdown: result.contextUsageBreakdown,
      toolCallCount: toolCalls.length,
    },
    modelTraceContext,
  );
  await runtime.appendEvent(complete, modelTraceContext);
  events.push(complete);
  runtime.lastAssistantCompletedAtMs = Date.now();
  await recordMainTurnModelUsage(runtime, state, {
    assistantMessageId,
    model,
    modelTraceContext,
    networkEventStartIndex,
    result,
    startedAt: assistantCreatedAt,
    status: "completed",
    toolCallCount: toolCalls.length,
  });
  return {
    assistantPersistenceAnchor,
    assistantCreatedAt,
    assistantMessageId,
    modelTraceContext,
    result,
    toolCalls,
  };
}

function desktopCompactionProjection(
  runtime: SessionContext,
  model: Model,
  trace: TraceContext,
  events: SessionEvent[],
  options: { sourceCommandId?: string; instructions?: string; state?: RegularTurnLoopState } = {},
): DesktopPiCompaction {
  let current: CompactTimelineContext | undefined;
  return {
    async request(messages, stream, signal) {
      using statusSink = runtime.createModelStatusSink(trace, events);
      await runCompactSummaryModelRequest({
        model,
        logger: runtime.logger,
        request: {
          piStream: stream,
          messages,
          maxOutputTokens: model.optionSpecs.maxOutputTokens.max,
          statusSink,
          traceContext: trace,
          abortSignal: signal,
          modelCall: { operation: "context_compaction", operationId: trace.spanId },
          refreshRuntimeHeadersBeforeAttempt: createRefreshRuntimeHeadersBeforeModelAttempt(
            runtime,
            {
              model,
              abortSignal: signal,
              traceContext: trace,
            },
          ),
        },
      });
    },
    async started(reason) {
      const manual = reason === "manual";
      const trigger = manual
        ? CompactTrigger.Manual
        : reason === "overflow"
          ? CompactTrigger.Reactive
          : CompactTrigger.Auto;
      current = {
        operationId: `cmp_${crypto.randomUUID()}`,
        messageId: createMessageId(),
        partId: createPartId(),
        trigger,
        phase: manual ? CompactPhase.StandaloneTurn : CompactPhase.MidTurn,
        compactReason: manual
          ? CompactReason.UserRequested
          : reason === "overflow"
            ? CompactReason.ProviderOverflow
            : CompactReason.ContextLimit,
        startedAt: Date.now(),
        sourceCommandId: options.sourceCommandId,
      };
      await persistCompactTimelineEvent(
        runtime,
        SessionEventType.CompactStarted,
        runtime.buildCompactTimelinePayload(current, { status: CompactTimelineStatus.Started }),
        trace,
        events,
      );
    },
    async ended(fact) {
      // 开始时即固定行和操作 ID，摘要生成后只更新原行，失败或取消也要解除压缩状态。
      const timeline = current;
      current = undefined;
      if (!timeline) return;
      if (fact.status !== "completed") {
        const skipped = fact.status === "skipped";
        await persistCompactTimelineEvent(
          runtime,
          skipped ? SessionEventType.CompactCompleted : SessionEventType.CompactFailed,
          runtime.buildCompactTimelinePayload(timeline, {
            endedAt: Date.now(),
            replace: true,
            status: skipped
              ? CompactTimelineStatus.Skipped
              : fact.status === "cancelled"
                ? CompactTimelineStatus.Interrupted
                : CompactTimelineStatus.Failed,
          }),
          trace,
          events,
        );
        return;
      }
      timeline.preCompactTokenCount = fact.tokensBefore;
      // 开始提示已经落库，不能让它成为本次压缩的消息边界。
      const rows = (
        (await runtime.sessionStore?.messages({ sessionID: runtime.sessionId })) ?? []
      ).filter((row) => row.info.semantics?.kind !== "timeline_event");
      const keptIndex = rows.findIndex((row) => row.info.id === fact.firstKeptMessageId);
      const head = rows[keptIndex]?.info.id;
      const tail = rows.at(-1)?.info.id;
      const summarized = keptIndex < 0 ? rows.length : keptIndex;
      const summaryId = createMessageId();
      const boundary = buildManualCompactBoundary({
        ...timeline,
        boundaryId: createCompactBoundaryId(),
        traceContext: trace,
        customInstructions: options.instructions,
        lastSummarizedMessageId: tail,
        preCompactTokenCount: fact.tokensBefore,
        postCompactTokenCount: fact.tokensAfter,
        summarizedMessageCount: summarized,
        summaryMessageId: summaryId,
        keptMessageCount: rows.length - summarized,
        preservedSegment:
          head && tail
            ? { headMessageId: head, anchorMessageId: head, tailMessageId: tail }
            : undefined,
      });
      await runtime.persistCompactSummary(
        summaryId,
        buildCompactSummaryMessage(fact.summary, {
          preservedMessagesKept: head !== undefined,
          suppressFollowup: true,
        }),
        fact.summary,
        boundary,
        trace,
        { model, operationId: timeline.operationId },
      );
      const event = runtime.createEvent(SessionEventType.CompactBoundary, boundary, trace);
      await runtime.appendEvent(event, trace);
      events.push(event);
      await persistCompactTimelineEvent(
        runtime,
        SessionEventType.CompactCompleted,
        runtime.buildCompactTimelinePayload(timeline, {
          boundaryId: boundary.boundaryId,
          endedAt: Date.now(),
          postCompactTokenCount: fact.tokensAfter,
          replace: true,
          status: CompactTimelineStatus.Completed,
          summaryMessageId: summaryId,
          tailStartMessageId: tail,
        }),
        trace,
        events,
      );
      runtime.latestConversationMessageId = summaryId;
      if (
        options.state &&
        rows
          .slice(0, summarized)
          .some(({ info }) => info.id === options.state?.currentUserMessageId)
      ) {
        // Pi 超窗压缩可以吸收当前输入，续跑回复的持久化父行必须留在压缩后的分叉路径里。
        options.state.currentUserMessageId = summaryId;
      }
    },
  };
}

export async function compactDesktopSession(
  runtime: SessionContext,
  model: Model,
  trace: TraceContext,
  events: SessionEvent[],
  options: { signal?: AbortSignal; instructions?: string; sourceCommandId?: string },
) {
  const cwd = runtime.config.workingDirectory;
  if (!cwd) throw new Error("Desktop session runtime unavailable");
  const entries = runtime.messageHistory.borrowReadOnlyRuntimeEntries();
  const projection = desktopCompactionProjection(runtime, model, trace, events, options);
  let tokenCount = 0;
  let compacted = false;
  const native = await runtime.pi.run({
    cwd,
    sessionId: runtime.sessionId,
    model,
    signal: options.signal ?? new AbortController().signal,
    readOnly: runtime.getPlanEnabled() || runtime.getMode() === "plan",
    compactWindow: runtime.config.compact?.contextWindow,
    compactReserve: runtime.config.compact?.bufferTokens,
    compact: true,
    onRetry: projectPiRetry(runtime, trace, events),
    instructions: options.instructions,
    compaction: {
      ...projection,
      async ended(result) {
        await projection.ended(result);
        if (result.status === "completed") {
          compacted = true;
          tokenCount = result.tokensAfter ?? 0;
        }
      },
    },
  });
  await native.commit();
  return {
    displayText: compacted ? "Compacted" : "Context is up to date; no compression needed",
    entries,
    outcome: compacted ? ("compacted" as const) : ("skipped" as const),
    tokenCount,
  };
}
