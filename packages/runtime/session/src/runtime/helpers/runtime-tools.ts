import { createToolExecutor, getCurrentTraceContext, traceContextToLogContext } from "../deps.js";
import type { ToolExecutor, TraceContext } from "../deps.js";
import type { SessionContext } from "../internal.js";
import type { SessionDependencies } from "../types.js";
import { getSessionShellSelectionFromConfig } from "../methods/session-shell-environment.js";
import { createRuntimeSessionModePort } from "../session-mode-port.js";
import { shouldSuppressSealedSubagentBashNotification } from "../../runtime-task/notification-policy.js";

import { resolveEnabledProjectMemoryRoot } from "./project-memory.js";
import { sessionControlForRuntime } from "../../tool/session-control/contract.js";
import {
  createMcpServerWaitPort,
  describeUnavailableMcpTool,
  resolveUnregisteredMcpTool,
} from "../methods/mcp.js";

const DEFAULT_SUBAGENT_BACKGROUND_BASH_MAX_MS = 3_600_000;
export function initializeRuntimeTooling(
  runtime: SessionContext,
  deps: SessionDependencies,
): { executor: ToolExecutor } {
  // 仅保留桌面外部工作需要的工具上下文。模型可见的工具、扩展与钩子由 Pi 注册。
  return { executor: deps.toolExecutor ?? createRuntimeToolExecutor(runtime, deps) };
}

function createRuntimeToolExecutor(
  runtime: SessionContext,
  deps: SessionDependencies,
): ToolExecutor {
  const browserUseEnabled = resolveRuntimeBrowserUseEnabled(runtime, deps);
  return createToolExecutor({
    registry: runtime.registry,
    permissionService: runtime.permissionService,
    permissionBroker: runtime.permissionBroker,
    emitEvent: async (event) => {
      await runtime.appendEvent(event, getCurrentTraceContext() ?? runtime.rootTraceContext);
    },
    enqueueBackgroundTaskNotification: (notification) => {
      runtime.enqueueBackgroundTaskNotification(notification);
    },
    shouldEnqueueBackgroundTaskNotification: (input) =>
      shouldEnqueueRuntimeBackgroundTaskNotification(runtime, input),
    logger: runtime.logger,
    backgroundTaskControlPort: {
      stopBackgroundTask: runtime.stopBackgroundTask.bind(runtime),
    },
    executionPort: deps.executionPort,
    browserControlPort: browserUseEnabled ? deps.browserControlPort : undefined,
    browserDocumentationRoot: browserUseEnabled
      ? runtime.config.runtimeFeatures?.browserDocumentationRoot
      : undefined,
    fileSystemPort: deps.fileSystemPort,
    httpClientPort: deps.httpClientPort,
    imageProcessorPort: deps.imageProcessorPort,
    // 合并删除旧模型连接时曾漏掉此端口；Read 分页渲染与整份 PDF 页数检查仍依赖宿主注入。
    pdfDocumentPort: deps.pdfDocumentPort,
    embeddedSearchBackend: runtime.config.embeddedSearchBackend,
    nativeSearchEnhancementsEnabled: runtime.config.nativeSearchEnhancementsEnabled,
    skillPort: deps.skillPort,
    subagentPort: runtime.subagentPort,
    coordinatorResponsePort: deps.coordinatorResponsePort,

    artifactStore: deps.artifactStore,
    sessionControl: sessionControlForRuntime(
      deps.sessionControl,
      runtime.config.taskType,
      runtime.sessionId,
    ),
    automationPort: deps.automationPort,
    topicResourcePort: deps.topicResourcePort,
    pluginDiscoveryPort: deps.pluginDiscoveryPort,
    sessionStore: deps.sessionStore,
    sessionModePort: createRuntimeSessionModePort(runtime),

    modelCatalogPort: deps.modelCatalogPort,
    runtimeTaskRegistry: runtime.runtimeTaskRegistry,
    registerResidencyBlockingWork: (work) => {
      void runtime.trackResidencyBlockingWork(work).catch(() => undefined);
    },
    readFileState: runtime.readFileState,
    describeUnavailableTool: (toolName, model) =>
      describeUnavailableMcpTool(runtime, toolName, model) ||
      describeUnavailableBuiltInTool(runtime, toolName),
    ...(deps.mcpPort === undefined
      ? {}
      : {
          mcpServerWaitPort: createMcpServerWaitPort(runtime),
          resolveUnregisteredTool: (toolName, options) =>
            resolveUnregisteredMcpTool(runtime, toolName, options),
        }),
    subagentBackgroundBashMaxMs:
      runtime.config.taskType === "subagent_child"
        ? normalizeSubagentBackgroundBashMaxMs(runtime.config.subagents?.backgroundBashMaxMs)
        : undefined,
    getBashShellSelection: () => getSessionShellSelectionFromConfig(runtime.config),
    getWorkingDirectory: () => runtime.workingDirectory,
    setWorkingDirectory: runtime.setWorkingDirectory.bind(runtime),
    getWorkspaceRoot: () => runtime.workspaceRoot,
    workspaceIdentity: runtime.config.workspaceIdentity?.toString(),
    workspaceKey: runtime.config.workspaceKey,
    remoteSessionId: runtime.config.remoteSessionId,
    clientMode: runtime.config.clientMode,
    deliveryKind: runtime.config.deliveryKind,
    getMemoryRoot: () =>
      deps.memoryRoot ?? resolveEnabledProjectMemoryRoot(runtime.config, runtime.workspaceRoot),
    runtimeScope: runtime.config.taskType === "subagent_child" ? "subagent" : "main",
    syncSubagent:
      runtime.config.taskType === "subagent_child" &&
      runtime.config.subagents?.startedInForeground === true,
    permissionTimeoutMs: runtime.config.permissionTimeoutMs,
    sessionId: runtime.sessionId,
    traceContext: runtime.rootTraceContext,
    getMode: () => runtime.config.mode ?? "build",
    maxConcurrency: runtime.config.toolConcurrency?.maxConcurrency,
  });
}

/**
 * MCP 之外的未注册工具报错后缀，判定顺序见 docs/model-tool-call-validation.md「未知工具的后缀」。
 * 修复原因：原来只有 MCP 工具有后缀。大小写写错、调用已移除的 Grep/Glob、子代理里调用没有提供的内置工具时，
 * 模型只看到 "No such tool available"，不知道该换哪个工具，容易重复同一个调用。
 */
function describeUnavailableBuiltInTool(runtime: SessionContext, toolName: string): string {
  // embedded search 不注册 Grep/Glob，但它们仍在 builtInTools 里，所以排在内置工具判定之前。
  if (toolName === "Grep" || toolName === "Glob") {
    if (!runtime.registry.has("Bash")) return `. ${toolName} is disabled for this session.`;
    return toolName === "Grep"
      ? ". Grep is not available in this session — search file contents with `grep` via the Bash tool instead."
      : ". Glob is not available in this session — find files with `find` via the Bash tool instead.";
  }
  const lowerName = toolName.toLowerCase();
  const matches = runtime.registry.list().filter((name) => name.toLowerCase() === lowerName);
  return matches.length === 1 ? `. Tool names are case-sensitive: call ${matches[0]} instead.` : "";
}

function resolveRuntimeBrowserUseEnabled(
  runtime: SessionContext,
  deps: SessionDependencies,
): boolean {
  return (
    runtime.config.runtimeFeatures?.browserUse === true && deps.browserControlPort !== undefined
  );
}

function shouldEnqueueRuntimeBackgroundTaskNotification(
  runtime: SessionContext,
  input: {
    status: string;
    taskId: string;
    toolName: string;
    traceContext: TraceContext;
  },
): boolean {
  if (runtime.shuttingDown) {
    runtime.logger?.info?.("Suppressed background task notification during runtime shutdown", {
      ...traceContextToLogContext(input.traceContext),
      event: "runtime.background_task_notification.shutdown_suppressed",
      module: "core.runtime",
      taskId: input.taskId,
      taskStatus: input.status,
      toolName: input.toolName,
    });
    return false;
  }
  const registryTask = runtime.runtimeTaskRegistry.get(input.taskId);
  if (
    !shouldSuppressSealedSubagentBashNotification({
      isSubagentChildRuntime: runtime.config.taskType === "subagent_child",
      notificationSealed: runtime.backgroundTaskNotificationsSealed,
      registryTask,
      toolName: input.toolName,
    })
  ) {
    return true;
  }
  runtime.logger?.info?.("Suppressed sealed subagent background Bash notification", {
    ...traceContextToLogContext(input.traceContext),
    event: "runtime.background_task_notification.suppressed",
    module: "core.runtime",
    reason: runtime.backgroundTaskNotificationSealReason,
    taskId: input.taskId,
    taskStatus: input.status,
    toolName: input.toolName,
  });
  return false;
}

function normalizeSubagentBackgroundBashMaxMs(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return DEFAULT_SUBAGENT_BACKGROUND_BASH_MAX_MS;
  }
  return Math.trunc(value);
}
