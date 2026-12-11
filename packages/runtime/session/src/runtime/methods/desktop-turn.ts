import {
  CompactPhase,
  CompactReason,
  CompactTimelineStatus,
  CompactTrigger,
  SessionEventType,
  TurnMachineImpl,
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
import type { DesktopPiStream, ModelInputMessage, ModelToolContract } from "@zcode/contracts";
import type {
  CompactTimelineContext,
  DesktopPiCompaction,
  RuntimeModelStreamSnapshot,
} from "../types.js";
import type { AgentRuntimeInternal } from "../internal.js";
import { buildRuntimeProviderRequestMessages } from "../helpers/runtime-provider-request-messages.js";
import { throwIfTurnAborted } from "../helpers/index.js";
import { recordModelHistoryRound, type RegularTurnLoopState } from "./turn-loop-state.js";
import {
  captureAssistantPersistenceAnchor,
  completeTextTurn,
  finishModelStepWithoutToolCalls,
} from "./turn-stop.js";
import { executeToolCallsForModelStep } from "./turn-tools.js";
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

export async function runDesktopTurn(runtime: AgentRuntimeInternal, state: RegularTurnLoopState) {
  const { model, turnTraceContext: trace, turnAbortSignal: signal } = state;
  const cwd = runtime.config.workingDirectory;
  if (!runtime.runDesktopSession || !cwd) throw new Error("Desktop session runtime unavailable");
  // guarded 是普通 Agent 的权限档位，只有 Plan 限制 Pi 工具集。
  const readOnly = () => runtime.getPlanEnabled() || runtime.getMode() === "plan";
  const isReadTool = (name: string) => ["read", "ls", "find", "grep"].includes(name);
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
  state.desktopEntries = await runtime.runDesktopSession({
    cwd,
    sessionId: runtime.sessionId,
    userMessageId: state.userMessageId,
    prompt: state.input,
    model,
    signal,
    history: entries
      .slice(0, inputStart)
      .flatMap((entry) =>
        entry.kind === "attachment" || entry.message.role === "system" ? [] : [entry.message],
      ),
    inputContext,
    readOnly: readOnly(),
    compactWindow: runtime.config.compact?.contextWindow,
    compactReserve: runtime.config.compact?.bufferTokens,
    compaction: desktopCompactionProjection(runtime, model, trace, state.events, { state }),
    async projectRequest(messages, tools, stream, autoCompactThresholdTokens) {
      throwIfTurnAborted(signal);
      if (pending) throw new Error("Pi requested a model before tool settlement");
      if (finalAssistant) {
        state.turnMachine = new TurnMachineImpl(state.turnMachine.aggregateResults());
        finalAssistant = undefined;
      }
      state.turnMachine = new TurnMachineImpl(
        state.turnMachine.startModelRequest(`${model.providerId}/${model.modelId}`, messages),
      );
      const exchange = await projectDesktopResponse(
        runtime,
        state,
        messages,
        tools,
        stream,
        autoCompactThresholdTokens,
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
      await executeToolCallsForModelStep.call(runtime, state, {
        ...exchange,
        desktopResults: results,
      });
    },
    canUseTool(name) {
      return (
        !signal.aborted &&
        (!readOnly() || isReadTool(name)) &&
        !state.toolDisallowlist?.some((tool) => tool.toLowerCase() === name.toLowerCase())
      );
    },
    async confirm(id, name, input, reason, dialogSignal) {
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
        approvalMode: "user-once",
        optionsPolicy: "no-always-allow",
      } as const;
      const response = runtime.permissionBroker.requestPermission(
        {
          ...request,
          mode: runtime.getMode(),
          ruleId: "pi.extension.confirm",
          requestedAt: new Date(),
          sessionId: runtime.sessionId,
          turnId: state.turnId,
          traceId: state.traceId,
        },
        { signal: dialogSignal },
      );
      const [result] = await Promise.all([
        response,
        (async () => {
          await response.registered;
          const event = runtime.createEvent(SessionEventType.PermissionRequested, request, trace);
          await runtime.appendEvent(event, trace);
          state.events.push(event);
        })(),
      ]);
      const resolved = runtime.createEvent(
        SessionEventType.PermissionResolved,
        {
          requestId: request.requestId,
          toolCallId,
          decision: result.decision,
          reason: result.reason,
        },
        trace,
      );
      await runtime.appendEvent(resolved, trace);
      state.events.push(resolved);
      return (
        !dialogSignal.aborted && result.decision === "allow" && result.modifiedInput === undefined
      );
    },
  });
  throwIfTurnAborted(signal);
  if (pending) throw new Error("Pi ended before tool settlement");
  if (finalAssistant) await completeTextTurn(runtime, state, finalAssistant);
}

// Pi 已经选定这一次请求。这里仅消费流并写桌面事实，错误直接回 SDK 裁决。
async function projectDesktopResponse(
  runtime: AgentRuntimeInternal,
  state: RegularTurnLoopState,
  messages: ModelInputMessage[],
  tools: ModelToolContract[],
  stream: DesktopPiStream,
  autoCompactThresholdTokens: number | null,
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
          runtime.latestConversationMessageId = assistantPersistenceAnchor.latestConversationMessageId;
        if (runtime.latestAssistantMessageId === assistantMessageId) {
          runtime.latestAssistantMessageId = assistantPersistenceAnchor.latestAssistantMessageId;
          runtime.latestAssistantTurnId = assistantPersistenceAnchor.latestAssistantTurnId;
        }
        // Pi 可以在超窗后重试。旧投影状态不能继续停在已经废弃的请求上。
        state.turnMachine = new TurnMachineImpl(state.turnMachine.receiveModelResponse(""));
        state.turnMachine = new TurnMachineImpl(state.turnMachine.aggregateResults());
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
  state.turnMachine = new TurnMachineImpl(state.turnMachine.receiveModelResponse(result.text));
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
      contextWindow: model.properties.contextWindow,
      autoCompactThresholdTokens,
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
  runtime: AgentRuntimeInternal,
  model: Model,
  trace: TraceContext,
  events: SessionEvent[],
  options: { sourceCommandId?: string; instructions?: string; state?: RegularTurnLoopState } = {},
): DesktopPiCompaction {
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
    async completed(fact) {
      const manual = fact.reason === "manual";
      const trigger = manual
        ? CompactTrigger.Manual
        : fact.reason === "overflow"
          ? CompactTrigger.Reactive
          : CompactTrigger.Auto;
      const timeline: CompactTimelineContext = {
        operationId: `cmp_${crypto.randomUUID()}`,
        messageId: createMessageId(),
        partId: createPartId(),
        trigger,
        phase: manual ? CompactPhase.StandaloneTurn : CompactPhase.MidTurn,
        compactReason: manual
          ? CompactReason.UserRequested
          : fact.reason === "overflow"
            ? CompactReason.ProviderOverflow
            : CompactReason.ContextLimit,
        startedAt: Date.now(),
        preCompactTokenCount: fact.tokensBefore,
        sourceCommandId: options.sourceCommandId,
      };
      const rows = (await runtime.sessionStore?.messages({ sessionID: runtime.sessionId })) ?? [];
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
        postCompactTokenCount: fact.tokensAfter ?? 0,
        summarizedMessageCount: summarized,
        summaryMessageId: summaryId,
        keptMessageCount: rows.length - summarized,
        preservedSegment:
          head && tail
            ? { headMessageId: head, anchorMessageId: head, tailMessageId: tail }
            : undefined,
      });
      await persistCompactTimelineEvent(
        runtime,
        SessionEventType.CompactStarted,
        runtime.buildCompactTimelinePayload(timeline, { status: CompactTimelineStatus.Started }),
        trace,
        events,
      );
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
  runtime: AgentRuntimeInternal,
  model: Model,
  trace: TraceContext,
  events: SessionEvent[],
  options: { signal?: AbortSignal; instructions?: string; sourceCommandId?: string },
) {
  const run = runtime.runDesktopSession;
  const cwd = runtime.config.workingDirectory;
  if (!run || !cwd) throw new Error("Desktop session runtime unavailable");
  const entries = runtime.messageHistory.borrowReadOnlyRuntimeEntries();
  const projection = desktopCompactionProjection(runtime, model, trace, events, options);
  let tokenCount = 0;
  let compacted = false;
  const native = await run({
    cwd,
    sessionId: runtime.sessionId,
    model,
    signal: options.signal ?? new AbortController().signal,
    history: entries.flatMap((entry) => (entry.kind === "attachment" ? [] : [entry.message])),
    readOnly: runtime.getPlanEnabled() || runtime.getMode() === "plan",
    compactWindow: runtime.config.compact?.contextWindow,
    compactReserve: runtime.config.compact?.bufferTokens,
    compact: true,
    instructions: options.instructions,
    compaction: {
      request: projection.request,
      async completed(result) {
        await projection.completed(result);
        compacted = true;
        tokenCount = result.tokensAfter ?? 0;
      },
    },
  });
  await runtime.sessionStore?.flushPiHistory?.(runtime.sessionId, native);
  return {
    displayText: compacted ? "Compacted" : "Context is up to date; no compression needed",
    entries,
    outcome: compacted ? ("compacted" as const) : ("skipped" as const),
    tokenCount,
  };
}
