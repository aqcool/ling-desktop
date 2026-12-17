import { sortByCompleteIndex } from "@ling/contracts";
import { createPartId, SessionEventType } from "../deps.js";
import type {
  MessageId,
  ToolCallId,
  TraceContext,
  ToolCall,
  ToolExecutionResult,
} from "../deps.js";
import {
  emitStreamingToolLedgerUpdate,
  stringifyToolResultOutput,
  throwIfTurnAborted,
  toRecordInput,
} from "../helpers/index.js";
import type { RuntimeModelTextResult } from "../types.js";
import type { SessionContext } from "../internal.js";
import { persistPendingToolPart } from "./tool-part-persistence.js";
import { persistToolModelStepFinish } from "./turn-step-finish.js";
import { mcpToolPartMetadata } from "./tool-part-metadata.js";
import { drainInlineGuideForNextRequest } from "./turn-guide-drain.js";
import { handleToolCallAnomalyWarnings } from "./turn-tool-warnings.js";
import type { RegularTurnLoopState } from "./turn-loop-state.js";
import type { ToolCallInput } from "../../agent/message-history.js";
import { settleToolResults, type ToolResultPart } from "./tool-result-settlement.js";
import { withUserStoppedToolResultContent } from "./interrupt-marker.js";

export async function projectPiToolResults(
  this: SessionContext,
  state: RegularTurnLoopState,
  options: {
    assistantCreatedAt: number;
    assistantMessageId: MessageId;
    modelTraceContext: TraceContext;
    result: RuntimeModelTextResult;
    desktopResults: ToolExecutionResult[];
    toolCalls: ToolCallInput[];
  },
): Promise<void> {
  const model = state.model;
  // 按模型块顺序投影 Pi 结果，保证实时展示与重新加载顺序相同。
  const orderedToolCalls =
    sortByCompleteIndex(options.toolCalls, (toolCall) => toolCall.blockIndex) ?? options.toolCalls;
  const coreToolCalls: ToolCall[] = orderedToolCalls.map((tc) => ({
    id: tc.id as ToolCallId,
    name: tc.name,
    input: tc.input,
    ...(tc.modelCallWrapper ? { modelCallWrapper: tc.modelCallWrapper } : {}),
    ...(tc.blockIndex !== undefined ? { blockIndex: tc.blockIndex } : {}),
  }));
  const toolCallById = new Map(coreToolCalls.map((toolCall) => [toolCall.id, toolCall]));
  const toolParts = new Map<string, ToolResultPart>();
  for (const toolCall of coreToolCalls) {
    const partID = createPartId();
    const normalizedInput = toRecordInput(toolCall.input);
    toolParts.set(toolCall.id, {
      partID,
      input: normalizedInput,
      startedAt: Date.now(),
    });
    await persistPendingToolPart(this, {
      assistantMessageId: options.assistantMessageId,
      input: normalizedInput,
      partID,
      toolCall,
      traceContext: options.modelTraceContext,
      model,
      metadata: mcpToolPartMetadata(this.registry.getMetadata(toolCall.name)?.mcpPresentation),
    });
    await emitStreamingToolLedgerUpdate(this, state.events, options.modelTraceContext, {
      assistantMessageId: options.assistantMessageId,
      toolCall,
      status: "tool_call_closed",
      input: normalizedInput,
    });
  }

  // Pi 已经执行完本批工具。这里只投影收到的结果顺序，不能再次按旧注册表规划执行。
  const scheduledEvents = await this.emitToolScheduledEvents(
    coreToolCalls,
    options.desktopResults.map((result) => result.toolCallId as ToolCallId),
    options.assistantMessageId,
    options.modelTraceContext,
  );
  state.events.push(...scheduledEvents);
  // Pi 已执行工具，不会经过旧 executor 的终态回调。按原 ID 收口，否则 V4 在回合结束时会误报失败。
  for (const result of options.desktopResults) {
    const toolCallId = result.toolCallId as ToolCallId;
    const event = result.error
      ? this.createEvent(
          SessionEventType.ToolCallError,
          { toolCallId, error: result.error },
          options.modelTraceContext,
        )
      : this.createEvent(
          SessionEventType.ToolCallResult,
          {
            toolCallId,
            result: { success: result.success, content: stringifyToolResultOutput(result) },
            duration: result.durationMs,
          },
          options.modelTraceContext,
        );
    await this.appendEvent(event, options.modelTraceContext);
    state.events.push(event);
  }
  const resultById = new Map(options.desktopResults.map((result) => [result.toolCallId, result]));
  const results = withUserStoppedToolResultContent(
    this,
    state,
    coreToolCalls
      .map((toolCall) => resultById.get(toolCall.id))
      .filter((result): result is ToolExecutionResult => result !== undefined),
  );
  try {
    await settleToolResults.call(this, state, {
      assistantMessageId: options.assistantMessageId,
      modelTraceContext: options.modelTraceContext,
      results,
      toolParts,
      toolCallById,
    });
  } finally {
    // 工具执行中停止：中断标记用工具阶段的文字。
    // 修复原因：checkpoint 被取消时，结算写完结果后自己抛出取消，走不到下面的分支，
    // 标记会用成模型请求阶段的文字。
    if (state.turnAbortSignal.aborted) state.interruptedDuringToolBatch = true;
  }
  // 工具执行中停止：结算后直接结束本轮。
  // 修复原因：继续往下会把挂起的 guide drain 进已停止的轮次；结束后 guide 由取消路径退回队列。
  if (state.turnAbortSignal.aborted) {
    await persistToolModelStepFinish(this, state, options);
    throwIfTurnAborted(state.turnAbortSignal);
  }

  await handleToolCallAnomalyWarnings(this, state, {
    modelTraceContext: options.modelTraceContext,
    toolCalls: options.toolCalls,
  });
  await persistToolModelStepFinish(this, state, options);
  await drainInlineGuideForNextRequest(this, state);
}
