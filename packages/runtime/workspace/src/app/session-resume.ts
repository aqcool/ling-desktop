import type { McpPort } from "@ling/contracts";
import { CliDefaultSelection } from "./cli-default-selection.js";
import { resolveEffectiveBashShellSelection } from "@ling/adapters/exec";
import { SessionCoordinator, type ResumeSessionResult } from "@ling/session-runtime";
import { type TraceContext, type ExecutionShellSelection } from "@ling/contracts";
import type { PrepareUserExecutionBoundary, ResumeOptions, LingAppOptions } from "./types.js";
import { readSessionModelSelection } from "./session-store.js";
import type { Logger } from "@ling/contracts";
export function createSessionResume({
  options,
  logger,
  sessionId,
  sessionStore,
  traceContext,
  cliDefaultSelection,
  getRuntime,
  mcpPort,
}: {
  options: LingAppOptions;
  logger: Logger;
  sessionId: NonNullable<LingAppOptions["sessionId"]>;
  sessionStore: NonNullable<LingAppOptions["sessionStore"]>;
  traceContext: TraceContext;
  cliDefaultSelection: CliDefaultSelection | undefined;
  getRuntime: () => SessionCoordinator;
  mcpPort: McpPort | undefined;
}) {
  let resumePrepared = false;
  const resolveDefaultShellSelection = async (): Promise<ExecutionShellSelection> =>
    (
      await resolveEffectiveBashShellSelection({
        env: options.env ?? process.env,
        platform: options.platform ?? process.platform,
      })
    ).selection;
  let initialShellSelectionPromise: Promise<ExecutionShellSelection> | undefined;
  const resolveInitialShellSelection = (): Promise<ExecutionShellSelection> => {
    initialShellSelectionPromise ??= (async () =>
      (await options.resolveInitialBashShellSelection?.()) ??
      (await resolveDefaultShellSelection()))();
    return initialShellSelectionPromise;
  };
  const initializeSessionShellEnvironment = async (): Promise<void> => {
    getRuntime().initializeSessionShellEnvironmentIfNeeded(await resolveInitialShellSelection());
  };

  const restorePersistedModelSelection = async (): Promise<
    ResumeSessionResult["modelSelection"]
  > => {
    const registry = options.providerRegistry;
    let selection: ResumeSessionResult["modelSelection"];
    try {
      // 数据库启动已完成版本化迁移；恢复只读新字段，不按会话重复补迁。
      selection = await readSessionModelSelection(sessionStore, sessionId);
    } catch (error) {
      // 选择 entry 的读取/解析故障不能拖垮独立的历史恢复；留下真实存储错误，
      // 不读取旧消息或默认模型来掩盖失败。
      logger.warn("Session model selection restore failed", {
        error: error instanceof Error ? error.message : String(error),
        event: "session.model_selection.restore_failed",
        sessionId,
      });
    }
    const validation = selection && registry.validateSelection(selection);
    if (selection && validation && !validation.ok) {
      // 观测：校验失败只影响运行绑定、不影响保存意图；但一旦不绑定，之后若只发送 execution 作用域的
      // 加速轮就没有机会重新绑定。曾在 Registry 刚就绪、账号权益未解析的 600ms 窗口内静默置空，
      // 直到加速卡过期降级找不到退回目标才暴露，日志里却看不到这一步。
      logger.warn("Session model selection restored but not bound to the runtime", {
        event: "session.model_selection.restore_unbound",
        modelId: selection.modelId,
        providerId: selection.providerId,
        sessionId,
        validationCode: validation.code,
      });
    }
    // 只查模型是否存在会把缺档位/已删除的选择重新绑定进 Runtime，
    // 抵消了未绑定初始化。历史恢复不要求可执行模型，只有完整选择可以绑定。
    getRuntime().setSessionModelSelection(validation?.ok ? selection : undefined);
    cliDefaultSelection?.set(validation?.ok ? selection : undefined);
    // 恢复结果是保存意图，不是执行绑定。过去在这里置空/删档位，Host 的
    // Selection View 就再也拿不到原意图，账号切换和配置恢复后也无法重新解析。
    return selection;
  };

  const resumeFromStore = async (resumeOptions?: ResumeOptions): Promise<ResumeSessionResult> => {
    const runtime = getRuntime();
    const unsubscribe = resumeOptions?.onEvent
      ? runtime.subscribeEvents({ onSessionEvent: resumeOptions.onEvent })
      : undefined;

    try {
      const resumeTraceContext = resumeOptions?.traceContext ?? traceContext;
      const modelSelection = await restorePersistedModelSelection();
      await initializeSessionShellEnvironment();
      const result = await runtime.resumeFromStore({
        ...(resumeOptions?.abortSignal ? { abortSignal: resumeOptions.abortSignal } : {}),
        // 只传调用方原始 mode；项目/全局默认值不能伪装成 invocation override，
        // 否则交互式 resume 将无法恢复真正持久化的 session mode。
        modeOverride: options.runtimeConfig?.mode,
        persistedMessages: resumeOptions?.persistedMessages,
        traceContext: resumeTraceContext,
      });
      await runtime.activatePausedTargetAfterResume(resumeTraceContext);
      // SessionResumed 已清理旧投影；即使声明未变也要重新发布当前准入。
      try {
        await mcpPort?.refreshWorkspaceTrustAdmission?.(true);
      } catch (error) {
        logger.warn("MCP trust admission publication failed after resume", {
          event: "mcp.trust.admission.failed",
          sessionId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
      resumePrepared = true;
      return { ...result, modelSelection };
    } finally {
      unsubscribe?.();
    }
  };

  const prepareResume = async (
    submitTraceContext?: TraceContext,
    abortSignal?: AbortSignal,
  ): Promise<void> => {
    if (!options.resume || resumePrepared) return;
    await resumeFromStore({
      ...(abortSignal ? { abortSignal } : {}),
      traceContext: submitTraceContext ?? traceContext,
    });
    resumePrepared = true;
  };

  const prepareUserExecutionBoundary: PrepareUserExecutionBoundary = async (boundaryOptions) => {
    await initializeSessionShellEnvironment();
    await prepareResume(boundaryOptions?.traceContext, boundaryOptions?.abortSignal);
  };

  return { prepareUserExecutionBoundary, prepareResume, resumeFromStore };
}
