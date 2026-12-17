import { toolSearchNameForMode } from "@ling/contracts";
import { resolveDeferredToolCall } from "../deferred-call.js";
import {
  CoreErrorType,
  createChildTraceContext,
  createCoreError,
  createRootTraceContext,
  getCurrentTraceContext,
  traceContextToLogContext,
  type SessionEvent,
} from "@ling/contracts";
import { prepareInitialToolExecutionInput } from "../input-normalization.js";
import type { ToolExecutionContext, ToolExecutionResult } from "../types.js";
import type { ToolEntry } from "../types.js";
import type { BackgroundTaskTracker } from "./background-tasks.js";
import {
  annotateUnsettledCall,
  createErrorResult,
  createToolHandlerFailureError,
  isToolHandlerFailure,
} from "./errors.js";
import { emitToolCallError, emitToolCallResult, emitToolCallStarted } from "./events.js";
import { resolveToolCallCapabilityFlags } from "./permission-capability.js";
import { resolveToolPermission } from "./permission-flow.js";
import { snapshotPermissionInput } from "./permission-input.js";
import { buildToolInputResolutionContext } from "./permission-input-adjustments.js";
import { createMcpToolDisplay, createToolResultDisplay } from "./result-display.js";
import { serializeOutput } from "./result-serialization.js";
import {
  ToolDeadline,
  createInputPreemptionSlot,
  executeWithTimeout,
  linkAbortSignal,
  observeToolAdmissionClock,
  resolveTimeoutMs,
} from "./timeout.js";
import { createToolModelStatusSink, withDefaultToolModelStatusSink } from "./model-status-sink.js";
import { withAutomationCreateLimitTurnStop, withTerminalToolTurnStop } from "./turn-control.js";
import type { ToolExecuteOptions, ToolExecutorDeps } from "./types.js";
import {
  createUnparsedToolInputError,
  validateInitialModelToolInput,
  validateOutput,
} from "./validation.js";
import type { ExecutableToolCall } from "../types.js";
import { resolveEmbeddedSearchBranchCapability } from "../../embedded-search/capability.js";
import { resolveToolEntryModelContract } from "../model-contract.js";
import { isEmptyToolName, lookupToolEntry, resolveLiveToolEntry } from "./live-entry-resolution.js";
const OFFICIAL_CUA_FRAME_MODEL_CONTENT_PROTECTION = "official-cua-frame" as const;

const UNDISCOVERED_TOOL_SCHEMA_EXPLANATION =
  "\n\nThis tool's schema was not sent to the API — it was not in the discovered-tool set derived from message history. " +
  "Without the schema in your prompt, typed parameters (arrays, numbers, booleans) get emitted as strings and the client-side parser rejects them. ";

export async function executeToolCall(
  deps: ToolExecutorDeps,
  backgroundTasks: BackgroundTaskTracker,
  toolCall: ExecutableToolCall,
  options?: ToolExecuteOptions,
): Promise<ToolExecutionResult> {
  const admission = resolveDeferredToolCall(toolCall, options?.toolSearch, deps.registry);
  if (admission.error) {
    const result = createErrorResult(admission.call, admission.error);
    await emitToolCallError(
      deps,
      toolCall.id,
      options?.traceContext ??
        deps.traceContext ??
        createRootTraceContext({ sessionId: deps.sessionId, turnId: deps.turnId }),
      deps.turnId,
      result.error,
    );
    return result;
  }
  // 历史只保存一份原始目标参数；执行端 可修改的对象在执行入口独立复制。
  toolCall = admission.call.modelCallWrapper
    ? { ...admission.call, input: structuredClone(admission.call.input) }
    : admission.call;
  return executeToolCallImpl(deps, backgroundTasks, toolCall, options);
}

async function executeToolCallImpl(
  deps: ToolExecutorDeps,
  backgroundTasks: BackgroundTaskTracker,
  toolCall: ExecutableToolCall,
  options?: ToolExecuteOptions,
): Promise<ToolExecutionResult> {
  const parentTraceContext =
    options?.traceContext ??
    getCurrentTraceContext() ??
    deps.traceContext ??
    createRootTraceContext({ sessionId: deps.sessionId, turnId: deps.turnId });
  const emptyToolName = isEmptyToolName(toolCall.name);
  const lookup = await lookupToolEntry(deps, toolCall, options, parentTraceContext);
  if (lookup.cancelled) return lookup.cancelled;
  const model = options?.model ?? deps.model;
  const modelContractContext = { model };
  let entry = lookup.entry
    ? resolveToolEntryModelContract(lookup.entry, modelContractContext)
    : undefined;
  const pluginId = entry?.metadata.mcpPresentation?.pluginId;
  const canonicalToolCall =
    entry && toolCall.name !== entry.metadata.name
      ? { ...toolCall, name: entry.metadata.name }
      : toolCall;
  const traceContext = createChildTraceContext(parentTraceContext, {
    sessionId: deps.sessionId,
    turnId: deps.turnId,
    attributes: {
      toolCallId: canonicalToolCall.id,
      toolName: canonicalToolCall.name,
    },
  });
  const traceId = traceContext.traceId;
  const turnId = traceContext.turnId ?? deps.turnId;

  if (!entry) {
    const result = createErrorResult(
      toolCall,
      createCoreError(
        CoreErrorType.ToolNotFound,
        emptyToolName
          ? "Model returned an invalid tool call: tool name is empty."
          : `Tool not found: ${toolCall.name}`,
        {
          context: { toolCallId: toolCall.id, toolName: toolCall.name },
          recoverable: false,
        },
      ),
    );
    // 空名在 admission 阶段停止会让模型永远收不到配对结果。复用
    // registry-miss 生命周期，provider 内容严格保留模型返回的原始名称（含空白名称）。
    // 修复原因：非空的未知工具名只发 `Tool not found: X` 时没有 tool_use_error 包装。
    // 其他后缀（Grep/Glob、未注册的内置工具、大小写）见 docs/model-tool-call-validation.md「未知工具的后缀」。
    const reason = deps.describeUnavailableTool?.(toolCall.name, model) ?? "";
    result.modelContent = `<tool_use_error>Error: No such tool available: ${toolCall.name}${reason}</tool_use_error>`;
    // registry miss 发生在 handler/ToolCallStarted 之前；旧代码只把失败
    // 返回给 provider，没有发布 ToolCallError，V4 tool row 因而永久停在 inputStreaming。
    await emitToolCallError(deps, toolCall.id, traceContext, turnId, result.error, pluginId);
    deps.logger?.warn("Tool call rejected because the tool is not registered", {
      ...traceContextToLogContext(traceContext),
      event: "tool.call.not_found",
      module: "core.tool.executor",
      status: "failed",
      toolCallId: toolCall.id,
      toolName: toolCall.name,
    });
    return result;
  }

  let lifetime: ReturnType<NonNullable<ToolEntry["retainExecution"]>> | undefined;
  try {
    lifetime = entry.retainExecution?.(canonicalToolCall.id);
  } catch (error) {
    const result = createErrorResult(
      canonicalToolCall,
      createCoreError(
        CoreErrorType.ToolCancelled,
        error instanceof Error ? error.message : "Tool instance is unavailable",
      ),
    );
    await emitToolCallError(
      deps,
      canonicalToolCall.id,
      traceContext,
      turnId,
      result.error,
      pluginId,
    );
    return result;
  }
  if (lifetime)
    options = {
      ...options,
      signal: options?.signal
        ? AbortSignal.any([options.signal, lifetime.signal])
        : lifetime.signal,
    };
  try {
    const mode = deps.getMode();

    if (options?.signal?.aborted) {
      const result = createErrorResult(
        canonicalToolCall,
        createCoreError(CoreErrorType.ToolCancelled, "Tool execution cancelled"),
      );
      return result;
    }

    if (entry.resolveForExecution) {
      const resolution = await resolveLiveToolEntry(
        entry.resolveForExecution,
        canonicalToolCall,
        options?.signal,
      );
      if (resolution.status === "failed") {
        const result = createErrorResult(canonicalToolCall, resolution.error);
        const id = canonicalToolCall.id;
        await emitToolCallError(deps, id, traceContext, turnId, result.error, pluginId);
        return result;
      }
      // 切换为 live entry 后必须重新套用本轮模型契约投影，否则会绕过 resolveModelContract。
      entry = resolveToolEntryModelContract(resolution.entry, modelContractContext);
    }

    const preparedInitialInput = prepareInitialToolExecutionInput({
      entry,
      input: canonicalToolCall.input,
      logger: deps.logger,
    });
    let executionInput = preparedInitialInput.input;
    const search = options?.toolSearch;
    const inputSchema = entry.inputSchema;
    // 入参不是合法 JSON 时先返回这个错误，不再按 {} 做 schema 校验（工具存在才到这里，未知工具仍先报未知）。
    const initialInputValidation =
      createUnparsedToolInputError(canonicalToolCall.name, canonicalToolCall.input) ??
      validateInitialModelToolInput(
        executionInput,
        entry,
        preparedInitialInput.runtimeValidationIssues,
        // 延迟 schema 未加载只提供纠错提示，不增加工具执行拒绝条件；只在校验失败时生成。
        // 原提示省略了类型退化原因；完整解释与 schema 一并提供，避免只引导盲目重试。
        // 修复原因：这段提示原来接在 `</tool_use_error>` 之后，落在包装外面；它属于这次校验错误，
        // 现在作为错误正文的一部分放在包装之内。
        () =>
          search?.enabled &&
          !search.discovered.has(canonicalToolCall.name) &&
          search.catalog.some((tool) => tool.name === canonicalToolCall.name && tool.deferred)
            ? UNDISCOVERED_TOOL_SCHEMA_EXPLANATION +
              `Load the tool first: call ${toolSearchNameForMode(search.mode)} with query "select:${canonicalToolCall.name}", then retry this call. ` +
              `For reference, this tool's input schema is: ${JSON.stringify(inputSchema)}` +
              (search.mode === "local"
                ? `\nCall DeferredToolCall with {name: "${canonicalToolCall.name}", input: {...}}.`
                : "")
            : "",
      );
    if (initialInputValidation) {
      const result = createErrorResult(canonicalToolCall, initialInputValidation);
      await emitToolCallError(
        deps,
        canonicalToolCall.id,
        traceContext,
        turnId,
        result.error,
        pluginId,
      );
      return result;
    }

    const toolInputValidation = entry.validateInput?.(executionInput, {
      runtimeTaskRegistry: deps.runtimeTaskRegistry,
      executionPort: deps.executionPort,
      bashShellSelection: deps.getBashShellSelection?.() ?? deps.bashShellSelection,
    });
    if (toolInputValidation && isToolHandlerFailure(toolInputValidation)) {
      // 语义校验提前到权限检查前，避免为无效调用请求授权。
      const result = createErrorResult(
        canonicalToolCall,
        createToolHandlerFailureError(canonicalToolCall, toolInputValidation),
      );
      await emitToolCallError(
        deps,
        canonicalToolCall.id,
        traceContext,
        turnId,
        result.error,
        pluginId,
      );
      // 工具专属校验以普通失败结果返回，不走 handler 执行的 try/catch 失败收口。
      return result;
    }

    // 使用同一份归一化参数检查权限、请求确认并执行。
    if (entry.resolveInput) {
      const resolution = await entry.resolveInput(
        executionInput,
        buildToolInputResolutionContext(deps),
      );
      if (isToolHandlerFailure(resolution)) {
        // 与 validateInput 同一条生命周期出口：解析不出来是模型该立刻拿回去修的东西，
        // 不该先弹一次注定失败的确认窗。
        const result = createErrorResult(
          canonicalToolCall,
          createToolHandlerFailureError(canonicalToolCall, resolution),
        );
        await emitToolCallError(
          deps,
          canonicalToolCall.id,
          traceContext,
          turnId,
          result.error,
          pluginId,
        );
        return result;
      }
      executionInput = resolution.input;
    }

    // Shell 已由 session owner 固定；匹配和执行复用同一选择，不为不存在的热切换再建快照。
    const bashShellSelection = deps.getBashShellSelection?.() ?? deps.bashShellSelection;
    const guardedWorkingDirectory = mode === "guarded" ? deps.getWorkingDirectory() : undefined;
    if (mode === "guarded") executionInput = snapshotPermissionInput(executionInput);
    const permissionResult = await resolveToolPermission(
      deps,
      canonicalToolCall,
      entry,
      executionInput,
      mode,
      traceContext,
      options?.signal,
      {
        mode,
        bashShellSelection,
        ...(guardedWorkingDirectory === undefined
          ? {}
          : { workingDirectory: guardedWorkingDirectory }),
      },
    );
    if (!permissionResult.allowed) {
      return permissionResult.result;
    }
    executionInput = permissionResult.executionInput;
    const inputAdjustments = permissionResult.inputAdjustments;

    const startTime = Date.now();
    await emitToolCallStarted(
      deps,
      canonicalToolCall,
      traceContext,
      turnId,
      startTime,
      createMcpToolDisplay(entry.metadata.mcpPresentation),
      resolveToolCallCapabilityFlags(deps, entry, executionInput),
    );

    deps.logger?.info("Tool call started", {
      ...traceContextToLogContext(traceContext),
      event: "tool.call.started",
      module: "core.tool.executor",
      status: "started",
      toolCallId: canonicalToolCall.id,
      toolName: canonicalToolCall.name,
    });

    const timeoutMs = resolveTimeoutMs(entry, executionInput, deps.defaultTimeoutMs, {
      model,
    });
    const executionAbortController = new AbortController();
    const unlinkParentAbort = linkAbortSignal(options?.signal, executionAbortController);
    // 可暂停的 deadline：本次调用内部的模型请求在准入闸门前排队时暂停计时。排队的两端
    // 以本 toolCallId 的 ModelNetworkStatus 会话事件到达，所以在事件出口拦一层即可，handler 无感。
    const deadline = new ToolDeadline(timeoutMs);
    const emitEvent =
      deps.emitEvent === undefined
        ? undefined
        : async (event: SessionEvent): Promise<void> => {
            observeToolAdmissionClock(event, canonicalToolCall.id, deadline);
            await deps.emitEvent(event);
          };
    let readFileStateMetadata: ToolExecutionResult["readFileStateMetadata"];
    let subagent: ToolExecutionResult["subagent"];

    try {
      const model = options?.model ?? deps.model;
      const embeddedSearchDecision = resolveEmbeddedSearchBranchCapability({
        bashAvailable: deps.registry.has("Bash"),
      });
      // 工具只拿到 register；带 decide 的接管点留在 executor，交给 executeWithTimeout。
      const inputPreemption = createInputPreemptionSlot();
      const context: ToolExecutionContext = {
        toolCallId: canonicalToolCall.id,
        toolSearch: options?.toolSearch,
        logger: deps.logger,
        automationTurn: options?.automationTurn,
        automationId: options?.automationId,
        traceContext,
        traceId,
        spanId: traceContext.spanId,
        parentSpanId: traceContext.parentSpanId,
        abortSignal: executionAbortController.signal,
        inputPreemption,
        backgroundTaskControlPort: deps.backgroundTaskControlPort,
        emitEvent,
        executionPort: deps.executionPort,
        browserControlPort: deps.browserControlPort,
        browserDocumentationRoot: deps.browserDocumentationRoot,
        fileSystemPort: deps.fileSystemPort,
        httpClientPort: deps.httpClientPort,
        imageProcessorPort: deps.imageProcessorPort,
        pdfDocumentPort: deps.pdfDocumentPort,
        // 工具内部的模型请求默认把状态事件发进会话：deadline 暂停与 driver 相位都靠这条流。
        model: withDefaultToolModelStatusSink(
          model,
          createToolModelStatusSink({ emitEvent, sessionId: deps.sessionId, turnId, traceId }),
        ),
        embeddedSearch: {
          ...(deps.embeddedSearchBackend ? { backend: deps.embeddedSearchBackend } : {}),
          enabled: embeddedSearchDecision?.useEmbeddedSearchBranch ?? false,
          ...(deps.nativeSearchEnhancementsEnabled === false ? { findAndGrepEnabled: false } : {}),
        },
        coordinatorResponsePort: deps.coordinatorResponsePort,

        artifactStore: deps.artifactStore,
        sessionControl: deps.sessionControl,
        automationPort: deps.automationPort,
        topicResourcePort: deps.topicResourcePort,
        sessionStore: deps.sessionStore,
        sessionModePort: deps.sessionModePort,

        modelCatalogPort: deps.modelCatalogPort,
        runtimeTaskRegistry: deps.runtimeTaskRegistry,
        readFileState: deps.readFileState,
        recordReadFileStateMetadata: (metadata) => {
          // 修复原因：part 在工具开始前按声明顺序落盘、完成时原地更新；工具结果返回的先后也不等于
          // 写入先后（handler 写入之后还有序列化、结果事件等异步步骤）。冷恢复按这两种顺序重放
          // 快照，并行工具会选错视图。工具写 live 状态后同步调用这里，此刻取号就是 live 的写入顺序。
          readFileStateMetadata = {
            ...metadata,
            snapshotIndex: deps.nextReadFileStateSnapshotIndex(),
          };
        },

        recordSubagent: (facts) => {
          subagent = facts;
        },
        bashShellSelection,
        setWorkingDirectory: deps.setWorkingDirectory,
        workingDirectory: guardedWorkingDirectory ?? deps.getWorkingDirectory(),
        workspaceRoot: deps.getWorkspaceRoot(),
        workspaceIdentity: deps.workspaceIdentity,
        workspaceKey: deps.workspaceKey,
        remoteSessionId: deps.remoteSessionId,
        clientMode: deps.clientMode,
        deliveryKind: deps.deliveryKind,
        runtimeScope: deps.runtimeScope,
        syncSubagent: deps.syncSubagent,
        providerVisibleToolNames: deps.registry
          .list()
          .filter((name) => deps.registry.getMetadata(name)?.providerVisible !== false),
        sessionId: deps.sessionId,
        turnId,
        ...(inputAdjustments === undefined ? {} : { inputAdjustments }),
      };

      const output = await executeWithTimeout(
        entry.handler,
        executionInput,
        context,
        deadline,
        executionAbortController,
        entry,
        inputPreemption,
      );
      const durationMs = Date.now() - startTime;
      if (isToolHandlerFailure(output)) {
        // handler 用返回值表达可预期业务失败；这里只转换到既有异常控制流，
        // 继续复用原来的 事件和日志，不引入第二套执行生命周期。
        throw createToolHandlerFailureError(canonicalToolCall, output);
      }
      validateOutput(output, entry);
      // node_repl 同时承载 Browser Use 与 CUA，不能在注册时把整个 server 标成 official。
      // CUA SDK 结果带 producer integrity metadata 时，才为本次序列化临时打开原子帧保护；
      // 否则通用 resultBudget 会截断/重排 image_ref，或非 authority 路径会把引用剥掉。
      const modelOutputEntry = entry;
      let serialization = await serializeOutput(
        deps,
        output,
        modelOutputEntry,
        traceContext,
        canonicalToolCall.id,
        executionAbortController.signal,
      );
      const display = createToolResultDisplay(canonicalToolCall.name, output, {
        mcp: entry.metadata.mcpPresentation,
        officialCua: entry.modelContentProtection === OFFICIAL_CUA_FRAME_MODEL_CONTENT_PROTECTION,
      });

      const finalModelContent = serialization.modelContent ?? serialization.content;

      const result: ToolExecutionResult = withTerminalToolTurnStop(
        {
          toolCallId: canonicalToolCall.id,
          toolName: canonicalToolCall.name,
          success: true,
          output,
          display,
          modelContent: finalModelContent,
          ...(readFileStateMetadata ? { readFileStateMetadata } : {}),
          ...(subagent ? { subagent } : {}),
          serialization,
          durationMs,
          startedAt: new Date(startTime),
          completedAt: new Date(),
        },
        { entry },
      );

      await emitToolCallResult(
        deps,
        canonicalToolCall,
        traceContext,
        turnId,
        serialization,
        durationMs,
        display,
        pluginId,
      );

      await backgroundTasks.trackBackgroundTask(canonicalToolCall, output, traceContext, turnId);

      deps.logger?.info("Tool call completed", {
        ...traceContextToLogContext(traceContext),
        durationMs,
        event: "tool.call.completed",
        module: "core.tool.executor",
        status: "completed",
        toolCallId: canonicalToolCall.id,
        toolName: canonicalToolCall.name,
      });

      return result;
    } catch (error) {
      const durationMs = Date.now() - startTime;
      // 规格 0.15：超时与执行中取消会在「请求可能已被受理」之后打断 handler，回执送不回来；
      // 让工具把对账身份追加进同一条错误，否则模型只能另起新请求、重复执行。
      const failure = annotateUnsettledCall(
        error instanceof Error ? error : new Error(String(error)),
        entry ?? {},
        executionInput,
        canonicalToolCall.id,
      );
      // 修复原因：同步子代理失败时父模型只收到 provider 原文，拿不到续接用的 agentId。
      // 工具补充的文本只接在模型可见原文之后；UI 摘要、错误事件和日志都不变。
      const errorResult = createErrorResult(canonicalToolCall, failure, durationMs, {
        modelNote: entry?.formatErrorModelContent?.(error),
      });
      let result = withAutomationCreateLimitTurnStop(errorResult, {
        error,
        toolName: canonicalToolCall.name,
      });
      // 修复原因：同步子代理在 child session 就绪之后失败时，父 transcript 里原来没有结构化身份，
      // 冷加载只能从模型可见文本里找 agentId 行；失败结果也带上身份，结算写进 tool part。
      if (subagent) result = { ...result, subagent };

      await emitToolCallError(
        deps,
        canonicalToolCall.id,
        traceContext,
        turnId,
        result.error,
        pluginId,
      );

      deps.logger?.error(
        "Tool call failed",
        error instanceof Error ? error : new Error(String(error)),
        {
          ...traceContextToLogContext(traceContext),
          durationMs,
          event: "tool.call.failed",
          module: "core.tool.executor",
          status: "failed",
          toolCallId: canonicalToolCall.id,
          toolName: canonicalToolCall.name,
        },
      );

      return result;
    } finally {
      unlinkParentAbort();
    }
  } finally {
    lifetime?.release();
  }
}
