import type {
  MessageId,
  PartId,
  ToolCall,
  ToolCallId,
  ToolExecutionResult,
  TraceContext,
} from "../deps.js";
import {
  createStreamRecoveryAnchorId,
  emitStreamRecoveryAnchor,
  emitStreamingToolLedgerUpdate,
  isTurnCancellationError,
  modelContentForToolResult,
  stringifyToolResultOutput,
  toolBatchModelEntries,
} from "../helpers/index.js";
import { persistToolResultMediaAttachments } from "../helpers/tool-result-media-persistence.js";
import type { SessionContext } from "../internal.js";
import { recordBrowserTurnToolResult } from "../../repl/browser-turn-state.js";
import { completedToolPartMetadata, mcpToolPartMetadata } from "./tool-part-metadata.js";
import { projectToolNameForNonEmptyBoundary } from "./tool-part-persistence.js";
import type { RegularTurnLoopState } from "./turn-loop-state.js";
import { emitNestedModelUsageEvents } from "./turn-nested-model-usage.js";
import { commitTurnRequestEntries } from "./turn-output-token-continuation.js";
import { persistAnnouncements } from "./context-refresh.js";
import { recordToolUsageFromResult } from "./turn-tool-usage.js";

export interface ToolResultPart {
  partID: PartId;
  input: Record<string, unknown>;
  startedAt: number;
}

export async function settleToolResults(
  this: SessionContext,
  state: RegularTurnLoopState,
  options: {
    assistantMessageId: MessageId;
    modelTraceContext: TraceContext;
    results: ToolExecutionResult[];
    toolParts: ReadonlyMap<string, ToolResultPart>;
    toolCallById: ReadonlyMap<string, ToolCall>;
  },
): Promise<void> {
  const { results, toolParts, toolCallById } = options;
  const batchEntries = toolBatchModelEntries(results, {
    registry: this.registry,
    modelCallWrapperOf: (toolCallId) => toolCallById.get(toolCallId)?.modelCallWrapper,
  });
  // 根因：工具调用已进入历史，但旧逻辑在异步保存之后逐项加入结果；中途失败会
  // 留下缺失结果的调用。整批真实结果必须在任何异步收尾之前同步进入两份模型历史。
  // 这只保证当前进程历史完整，恢复锚点仍以各项持久化成功为前提。
  commitTurnRequestEntries(this, state.turnRequestState, batchEntries.toolResults);
  for (const result of results) {
    recordBrowserTurnToolResult({
      output: result.output,
      sessionId: this.sessionId,
      toolName: result.toolName,
      turnId: state.turnId,
    });
  }
  await emitNestedModelUsageEvents(this, {
    events: state.events,
    results,
    traceContext: options.modelTraceContext,
  });
  this.logger?.debug("Tools executed", {
    resultCount: results.length,
    results: results.map((r) => ({
      toolName: r.toolName,
      success: r.success,
      output: typeof r.output === "string" ? r.output.substring(0, 50) : "[object]",
    })),
  });

  this.logger?.debug("Injecting tool results", { resultCount: results.length });
  let deferredCheckpointCancellation: unknown;
  for (const result of results) {
    await recordToolUsageFromResult(this, result, options.modelTraceContext);
    const content = stringifyToolResultOutput(result);
    const projectedResultToolName = projectToolNameForNonEmptyBoundary(result.toolName);
    const persisted = toolParts.get(result.toolCallId);
    const toolCall = toolCallById.get(result.toolCallId);
    if (persisted) {
      const mediaPersistence = result.success
        ? await persistToolResultMediaAttachments({
            artifactStore: this.artifactStore,
            assistantMessageId: options.assistantMessageId,
            content: modelContentForToolResult(result),
            sessionId: this.sessionId,
            sessionStore: this.sessionStore,
            toolCallId: result.toolCallId,
            toolName: result.toolName,
            traceContext: options.modelTraceContext,
            turnId: state.turnId,
          })
        : undefined;
      await this.persistPart(
        {
          id: persisted.partID,
          sessionID: this.sessionId,
          messageID: options.assistantMessageId,
          type: "tool",
          callID: result.toolCallId,
          ...(toolCall?.blockIndex !== undefined ? { blockIndex: toolCall.blockIndex } : {}),
          tool: projectedResultToolName.toolName,
          metadata: {
            ...projectedResultToolName.metadata,
            ...(toolCall?.modelCallWrapper ? { modelCallWrapper: toolCall.modelCallWrapper } : {}),
            // 修复原因：子代理身份与后台启动事实原来只在模型可见文本里（agentId 行、output_file 行、
            // 启动回执前缀），冷加载、子会话目录与崩溃对账只能用正则从文本里找，error 状态的 part
            // 还找不到；这里写成结构化字段（agentId / childSessionId / background / outputFile），读的一侧直接用。
            ...result.subagent,
          },
          state: result.success
            ? {
                status: "completed",
                input: persisted.input,
                output: content,
                title: projectedResultToolName.toolName,
                metadata: {
                  ...completedToolPartMetadata(result),
                  ...(mediaPersistence
                    ? { modelContentLayout: mediaPersistence.modelContentLayout }
                    : {}),
                },
                time: {
                  start: result.startedAt.getTime(),
                  end: result.completedAt.getTime(),
                },
                ...(mediaPersistence ? { attachments: mediaPersistence.attachments } : {}),
              }
            : {
                status: "error",
                input: persisted.input,
                error: result.error?.message ?? content,
                // 修复原因：state.error 面向 UI / 日志，可能比模型实际收到的
                // modelContent 更笼统；仅附加保存 string 内容供冷恢复精确重放。
                metadata: {
                  ...mcpToolPartMetadata(
                    this.registry.getMetadata(result.toolName)?.mcpPresentation,
                  ),
                  ...(typeof result.modelContent === "string"
                    ? { modelContent: result.modelContent }
                    : {}),
                },
                time: {
                  start: result.startedAt.getTime(),
                  end: result.completedAt.getTime(),
                },
              },
        },
        options.modelTraceContext,
      );
    }
    this.logger?.debug("addToolResult", {
      toolCallId: result.toolCallId,
      toolName: result.toolName,
      success: result.success,
      contentLength: content.length,
    });
    try {
      // 修复原因：checkpoint 是 tool result 闭合后的附加操作。Stop 若在这里
      // 触发，必须先完成所有 sibling 的持久化收尾，不能提前进入 reminder flush。
      await this.emitFileMutationCheckpoint({
        abortSignal: state.turnAbortSignal,
        events: state.events,
        messageId: state.userMessageId,
        result,
        toolMessageId: options.assistantMessageId,
        traceContext: options.modelTraceContext,
      });
    } catch (error) {
      if (!isTurnCancellationError(error, state.turnAbortSignal)) throw error;
      deferredCheckpointCancellation ??= error;
      continue;
    }
    if (toolCall) {
      const resultPartId = persisted?.partID;
      const recoveryAnchorId = createStreamRecoveryAnchorId(
        options.assistantMessageId,
        result.toolCallId as ToolCallId,
      );
      await emitStreamRecoveryAnchor(this, state.events, options.modelTraceContext, {
        assistantMessageId: options.assistantMessageId,
        toolCallId: result.toolCallId as ToolCallId,
        toolName: projectedResultToolName.toolName,
        success: result.success,
        resultPartId,
        committedAt: result.completedAt,
      });
      await emitStreamingToolLedgerUpdate(this, state.events, options.modelTraceContext, {
        assistantMessageId: options.assistantMessageId,
        toolCall,
        status: "tool_result_committed",
        executionTiming: "end_of_stream",
        input: persisted?.input,
        startedAt: result.startedAt,
        committedAt: result.completedAt,
        resultPartId,
        recoveryAnchorId,
      });
    }
  }

  // 工具 Hook 的附加上下文与工具声明的批次提示（例如 Read 部分视图提示）紧跟在这批 tool result 之后
  // （顺序见 toolBatchModelEntries）。持久化后进入历史，resume 后位置不变。
  // 它们属于这批结果，Stop 打断 checkpoint 时也先写入再抛出：结果 → 附件 → 中断标记。
  // 先抛出会丢附件：tool result 已在历史里，模型之后只看到被截断的正文。
  await persistAnnouncements(
    this,
    state.turnRequestState,
    batchEntries.attachments,
    options.modelTraceContext,
  );
  if (deferredCheckpointCancellation) {
    throw deferredCheckpointCancellation;
  }
}
