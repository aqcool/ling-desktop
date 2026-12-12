import {
  prepareTurn,
  injectReferencedSessionContextReminderIntoMessageHistory,
} from "./turn-admission.js";
export { executeTurn } from "./turn-admission.js";
import { runDesktopTurn } from "./desktop-turn.js";
import { PLUGIN_DISCOVERY_INPUT } from "@ling/contracts";
import { runtimeInputMetadata } from "../../agent/runtime-input-presentation.js";
import { refreshWorkspaceTrustAdmission } from "./mcp.js";
import { withConversationQuotes } from "../helpers/conversation-quotes.js";
import {
  ensureGroupTaskPermissionScope,
  readFirstMessageAttribution,
} from "./input-intent-persistence.js";
import {
  CoreErrorType,
  SessionEventType,
  createModelUsageSummaryFromEvents,
  createMessageId,
  runWithContextAsync,
  traceContextToLogContext,
} from "../deps.js";
import type {
  MessageId,
  MessagePart,
  Model,
  ModelSelection,
  SessionGoal,
  TurnAttachment,
} from "../deps.js";
import {
  throwIfTurnAborted,
  createTurnFailureError,
  isExternalTurnFault,
  isTurnCancellationError,
  appendTurnOutcomeEvent,
  buildRuntimeUserEntriesFromTurn,
  buildUserContentFromTurn,
  logResolvedTurnAttachments,
  resolveTurnAttachments,
  summarizeTurnAttachmentsForEvent,
  runtimeMetadataForSyntheticUserMessageSource,
} from "../helpers/index.js";
import type { ActiveTurnSteeringState, ExecuteTurnOptions, TurnResult } from "../types.js";
import type { ActiveTurnStartReservation } from "../types.js";
import type { SessionContext } from "../internal.js";
import { appendInterruptMarker } from "./interrupt-marker.js";
import type { RegularTurnLoopState } from "./turn-loop-state.js";
import { finishOutputTokenRecovery } from "./turn-output-token-continuation.js";
import { recordTurnUsageFact } from "./usage-observability.js";
import { persistStableForkCompletionBoundary } from "./stable-fork-boundary.js";
import {
  closeGoalStateChangeReminderDeferral,
  openGoalStateChangeReminderDeferral,
} from "./goal-state-reminder.js";
import { appendBrowserTurnScreenshot } from "./browser-turn-screenshot.js";
import { clearBrowserTurnState } from "../../repl/browser-turn-state.js";
import {
  applySubmissionExecutionState,
  createTurnModel,
  resolveExecutionModelRetryBudget,
} from "./turn-model.js";
import { rebuildContextPrefix } from "./context-refresh.js";
import {
  matchExecutionSelectionCreationFallback,
  resolveExecutionFallbackCandidates,
} from "./turn-execution-fallback.js";

const TARGET_RUN_HEARTBEAT_MS = 15_000;
const MODEL_CREATION_FAILED_MESSAGE = "Model creation failed";
const MODEL_CREATION_TURN_PHASE = "model_creation";
const TURN_EXECUTION_FAILED_MESSAGE = "Turn execution failed";

export async function executeTurnCommand(
  this: SessionContext,
  input: string,
  attachments?: TurnAttachment[],
  options?: ExecuteTurnOptions,
  startReservation?: ActiveTurnStartReservation,
): Promise<TurnResult> {
  const {
    admittedModelSelection,
    highspeedFallbackSelection,
    compactInstructions,
    rewindCommand,
    turnId,
    queryId,
    displayInput,
    inputOrigin,
    turnTraceContext,
    traceId,
    turnStartedAtMs,
    targetRunInputID,
    events,
    turnAbortScope,
    turnAbortSignal,
    startTurnPhase,
    completeTurnPhase,
    currentPhase,
  } = prepareTurn.call(this, input, options, startReservation);
  let activeTurn: ActiveTurnSteeringState | undefined;
  let startedTarget: SessionGoal | null = null;
  let targetRunHeartbeat: ReturnType<typeof setInterval> | undefined;
  let userMessageId: MessageId | undefined;
  let loopState: RegularTurnLoopState | undefined;
  let turnFailureHandled = false;
  const execute = () =>
    runWithContextAsync(turnTraceContext, async () => {
      const executionStartedAt = performance.timeOrigin + performance.now();
      throwIfTurnAborted(turnAbortSignal);
      let admittedModel: Model | undefined;
      let creationFallback:
        | {
            reason: "highspeed_selection_unavailable";
            fromModelSelection: ModelSelection;
            toModelSelection: ModelSelection;
          }
        | undefined;
      // 普通轮创建模型失败后仍要保留已接纳输入；这里只记下原始错误，由主生命周期落库并收尾。
      let creationFailure: { error: unknown } | undefined;
      // 创建期退回声明命中但所有候选都无法创建：TurnError 归因要带上该事实，Renderer 才能作废匹配卡。
      let creationFallbackUnavailable = false;
      try {
        admittedModel =
          rewindCommand === null
            ? createTurnModel(this, {
                requestDependencies: options?.modelExecution?.requestDependencies,
                selection: admittedModelSelection,
                // 带退回声明的执行句柄 0 次重试：失败立刻交给 turn step 退回会话模型。
                retryBudget: resolveExecutionModelRetryBudget({
                  selection: admittedModelSelection,
                  selectionFallback: options?.modelExecution?.selectionFallback,
                }),
              })
            : undefined;
      } catch (error) {
        let reportedCreationError = error;
        const creationFallbackMatch = matchExecutionSelectionCreationFallback({
          error,
          selection: admittedModelSelection,
          selectionFallback: options?.modelExecution?.selectionFallback,
          selectionScope: options?.modelExecution?.selectionScope,
        });
        const selectionFallback = options?.modelExecution?.selectionFallback;
        if (creationFallbackMatch && admittedModelSelection && selectionFallback) {
          const skippedCandidates: Array<{
            source: string;
            providerId: string;
            modelId: string;
            error: string;
          }> = [];
          const candidates = resolveExecutionFallbackCandidates({
            declaredTarget: selectionFallback.target,
            executionProviderId: admittedModelSelection.providerId,
            sessionSelection: highspeedFallbackSelection,
          });
          for (const candidate of candidates) {
            try {
              admittedModel = createTurnModel(this, { selection: candidate.selection });
              creationFallback = {
                reason: creationFallbackMatch.reason,
                fromModelSelection: admittedModelSelection,
                toModelSelection: candidate.selection,
              };
              this.logger?.warn(
                "Execution model selection was unavailable; falling back before the request",
                {
                  ...traceContextToLogContext(turnTraceContext),
                  event: "model.execution_selection.creation_fallback",
                  module: "core.runtime",
                  status: "completed",
                  reason: creationFallbackMatch.reason,
                  fromProviderId: admittedModelSelection.providerId,
                  fromModelId: admittedModelSelection.modelId,
                  toProviderId: candidate.selection.providerId,
                  toModelId: candidate.selection.modelId,
                  toSource: candidate.source,
                  ...(skippedCandidates.length > 0 ? { skippedCandidates } : {}),
                  errorMessage: error instanceof Error ? error.message : String(error),
                },
              );
              break;
            } catch (fallbackError) {
              // Highspeed 已确认不可用后，若普通模型也无法创建，用户应看到可操作的普通模型错误，
              // 不能继续暴露隐藏执行 Provider 的 Registry 错误。
              reportedCreationError = fallbackError;
              skippedCandidates.push({
                source: candidate.source,
                providerId: candidate.selection.providerId,
                modelId: candidate.selection.modelId,
                error:
                  fallbackError instanceof Error ? fallbackError.message : String(fallbackError),
              });
            }
          }
          if (!creationFallback) {
            creationFallbackUnavailable = true;
            this.logger?.warn(
              "Execution model selection was unavailable and no fallback model could be created",
              {
                ...traceContextToLogContext(turnTraceContext),
                event: "model.execution_selection.creation_fallback_unavailable",
                module: "core.runtime",
                status: "failed",
                reason: creationFallbackMatch.reason,
                fromProviderId: admittedModelSelection.providerId,
                fromModelId: admittedModelSelection.modelId,
                skippedCandidates,
                errorMessage: error instanceof Error ? error.message : String(error),
              },
            );
          }
        }
        // Bug 根因：Provider/Model 在 Registry 中短暂缺失时，旧逻辑在请求前直接结束 Turn，
        // 请求期 selectionFallback 永远没有机会运行。成功创建声明目标后继续既有 Turn 主链。
        if (!admittedModel) {
          if (compactInstructions === null) {
            // Bug 根因：edit/retry 的 branch cut 已提交后，Registry 仍可能在 Core 创建模型前变化；
            // 已接纳输入必须提升为 TurnStarted + 持久消息，否则只剩历史截断，重启也无法恢复文本。
            // CR-01：上一版复制了一份落库流程并在主 try 外执行，附件、取消或存储失败会直接穿出，
            // TurnStarted 之后没有终态，原始创建错误也被覆盖。这里只记下错误，落库与终态交给主链。
            creationFailure = { error: reportedCreationError };
          } else {
            // /compact 不产生用户消息，创建失败直接写终态。
            turnFailureHandled = true;
            const coreError = createTurnFailureError(
              reportedCreationError,
              turnAbortSignal,
              MODEL_CREATION_FAILED_MESSAGE,
            );
            await appendTurnOutcomeEvent(this, {
              coreError,
              events,
              durationMs: Date.now() - turnStartedAtMs,
              turnPhase: MODEL_CREATION_TURN_PHASE,
              inputId: options?.inputId,
              // 卡身份仍以接纳时冻结的 intent 为准，不能依赖分页窗口中的 userInput 反查。
              highspeedCardId: options?.intent?.highspeed?.cardId,
              highspeedFallbackUnavailable: creationFallbackUnavailable,
              traceContext: turnTraceContext,
              fallbackMessage: MODEL_CREATION_FAILED_MESSAGE,
              logEvent: "turn.failed",
              logLabel: "Turn",
            });
            throw coreError;
          }
        }
      }
      let phaseStartedAt: number;
      // Bug 根因：创建错误确定后仍执行 Context/SessionStart，会在 TurnStarted 前被二次 I/O 错误覆盖，
      // 并提前消费一次性 SessionStart。失败轮跳过它们，只复用后续输入持久化与终态主链。
      if (!creationFailure) {
        phaseStartedAt = startTurnPhase("context_initialization");
        if (this.contextInitialized) {
          // 每个后续 model step 都按该步骤实际持有的 Model 重新投影 Context；
          // Session Selection 只决定未来创建哪个 Model，不能充当执行事实。
          rebuildContextPrefix(this, { model: admittedModel });
        } else {
          // 首轮初始化已经用 admitted Model 构造并安装完整 Context，随后再 rebuild
          // 会把同一 Prefix 连续构造两次。未初始化与已初始化分支互斥，每个 model step 只构造一次。
          await this.ensureContextInitialized(turnTraceContext, admittedModel);
        }
        completeTurnPhase("context_initialization", phaseStartedAt);
        throwIfTurnAborted(turnAbortSignal);
      }

      if (compactInstructions !== null) {
        const compactModel = await applySubmissionExecutionState(
          this,
          options?.intent,
          turnTraceContext,
          options?.modelExecution,
          admittedModel,
        );
        return this.executeManualCompact(
          input,
          compactInstructions,
          turnId,
          turnTraceContext,
          turnAbortSignal,
          options?.inputId,
          compactModel,
        );
      }
      if (rewindCommand !== null) {
        return this.executeRewindCommand(
          input,
          rewindCommand,
          turnId,
          turnTraceContext,
          turnAbortSignal,
          options?.inputId,
        );
      }
      // 创建失败轮不会进入 model step，guide 无法被消费；不可 steer 时调用方会改走队列。
      activeTurn = this.beginActiveTurn(
        turnId,
        turnTraceContext,
        "regular",
        creationFailure === undefined,
        options?.inputId === undefined ? {} : { inputId: options.inputId },
      );
      this.logger?.info("Turn started", {
        ...traceContextToLogContext(turnTraceContext),
        event: "turn.started",
        inputLength: input.length,
        module: "core.runtime",
        status: "started",
      });

      phaseStartedAt = startTurnPhase("session_persistence");
      await this.ensureSessionPersisted(displayInput, turnTraceContext);
      await this.persistPendingWorktreeCreationTimeline(turnTraceContext);
      await ensureGroupTaskPermissionScope(this.sessionStore, this.sessionId, options?.intent);
      // execution-scoped 临时 Provider拥有本轮自己的模型，不改写
      // Session Selection；普通 Submission 才在真正开跑时应用其原子选择。
      // 创建失败轮不再应用：重复建模会在主 try 之外再次抛错；也不改写选择、mode、plan，
      // 不占用目标轮次。
      const submissionModel = creationFailure
        ? undefined
        : await applySubmissionExecutionState(
            this,
            options?.intent,
            turnTraceContext,
            options?.modelExecution,
            admittedModel,
          );
      startedTarget = creationFailure
        ? null
        : await this.readSessionTargetForContext(turnTraceContext);
      completeTurnPhase("target_read", phaseStartedAt);
      if (startedTarget?.status !== "active") {
        startedTarget = null;
      }
      userMessageId =
        options?.skipInputRecord === true
          ? (options.recordedInputMessageId ?? createMessageId())
          : createMessageId();
      // 附件展示元信息随 TurnStarted 下发（v4 投影 → userInput row.attachments）。
      // workspace checkpoint 挂在 user messageId 上；先生成 id 再发 TurnStarted，
      // v4 投影才能用 turn rowId 找回该轮文件 checkpoint，避免摘要有计数但展开查空。
      const attachmentMetas = summarizeTurnAttachmentsForEvent(attachments);
      const isFirstMessage = await readFirstMessageAttribution(
        this.sessionStore,
        this.sessionId,
        options?.intent?.queueItemId ?? options?.inputId,
        this.turnNumber,
      ).catch((error: unknown) => {
        this.logger?.warn("First message telemetry attribution unavailable", {
          ...traceContextToLogContext(turnTraceContext),
          event: "telemetry.first_message.unavailable",
          module: "core.runtime",
          errorMessage: error instanceof Error ? error.message : String(error),
        });
        return undefined;
      });
      const turnStartedEvent = this.createEvent(
        SessionEventType.TurnStarted,
        {
          isFirstMessage,
          executionStartedAt,
          turnNumber: this.turnNumber,
          input: displayInput,
          messageId: userMessageId,
          inputId: options?.inputId,
          ...(options?.automationId ? { automationId: options.automationId } : {}),
          foregroundExecutionId: this.activeForegroundExecution?.foregroundExecutionId,
          queryId,
          inputSource: options?.inputSource,
          ...(inputOrigin ? { inputOrigin } : {}),
          inputVisibility: options?.inputVisibility,
          originMeta: options?.originMeta,

          ...(options?.backgroundSource ? { backgroundSource: options.backgroundSource } : {}),
          targetId: options?.targetId,
          ...(options?.intent ? { intent: options.intent } : {}),
          ...(attachmentMetas ? { attachments: attachmentMetas } : {}),
        },
        turnTraceContext,
      );
      phaseStartedAt = startTurnPhase("turn_started_event");
      await this.appendEvent(turnStartedEvent, turnTraceContext);
      completeTurnPhase("turn_started_event", phaseStartedAt);
      events.push(turnStartedEvent);
      phaseStartedAt = startTurnPhase("target_accounting");
      startedTarget = await this.startTargetTurnAccounting({
        inputID: targetRunInputID,
        startedAtMs: turnStartedAtMs,
        startedTarget,
        traceContext: turnTraceContext,
      });
      completeTurnPhase("target_accounting", phaseStartedAt);
      if (startedTarget && this.sessionStore?.heartbeatTargetRun) {
        targetRunHeartbeat = setInterval(() => {
          void this.trackResidencyBlockingWork(
            this.heartbeatTargetTurnAccounting({
              inputID: targetRunInputID,
              seenAtMs: Date.now(),
              startedTarget,
              traceContext: turnTraceContext,
            }),
          );
        }, TARGET_RUN_HEARTBEAT_MS);
        if (typeof targetRunHeartbeat === "object" && "unref" in targetRunHeartbeat) {
          targetRunHeartbeat.unref();
        }
      }

      try {
        const inputStart = this.messageHistory.borrowReadOnlyRuntimeEntries().length;
        injectReferencedSessionContextReminderIntoMessageHistory.call(this, input, options);
        // 话题原文由标准文本附件按需读取，可信来源归档不能再次生成隐藏上下文。
        const resolvedAttachments = await resolveTurnAttachments(attachments, {
          abortSignal: turnAbortSignal,
          artifactStore: this.artifactStore,
          fileSystemPort: this.fileSystemPort,
          imageProcessorPort: this.imageProcessorPort,
          sessionId: this.sessionId,
          traceContext: turnTraceContext,
          turnId,
          workingDirectory: this.workingDirectory,
        });
        logResolvedTurnAttachments(this.logger, turnTraceContext, resolvedAttachments);
        const sharedContextRefs = options?.sharedContextRefs ?? options?.intent?.sharedContextRefs;
        if (sharedContextRefs && sharedContextRefs.length > 0) {
          const [reference] = sharedContextRefs;
          if (!reference || reference.kind !== "shared_context_import") {
            throw new Error("invalid shared context reference");
          }
          if (!this.sessionStore) throw new Error("shared context import storage is unavailable");
          const alreadyHydrated = this.messageHistory
            .borrowReadOnlyRuntimeEntries()
            .some(
              (entry) => entry.kind !== "attachment" && entry.metadata?.source === "shared_context",
            );
          if (!alreadyHydrated) {
            const importedMessages = await this.sessionStore.messages({
              sessionID: this.sessionId,
            });
            const contextMessage = importedMessages.find(
              (message) =>
                message.info.role === "user" &&
                message.info.source === "shared_context" &&
                message.info.metadata &&
                typeof message.info.metadata === "object" &&
                (message.info.metadata as Record<string, unknown>).contextId ===
                  reference.context_id,
            );
            const contextText = contextMessage?.parts
              .filter(
                (part): part is Extract<MessagePart, { type: "text" }> => part.type === "text",
              )
              .map((part) => part.text)
              .join("\n")
              .trim();
            if (!contextText) throw new Error("shared context content is unavailable");
            this.messageHistory.addUser(
              contextText,
              runtimeMetadataForSyntheticUserMessageSource("shared_context"),
            );
          }
        }
        await this.persistPendingModelChangeTimeline(turnTraceContext);
        if (options?.skipInputRecord !== true && options?.inputVisibility === "model-only") {
          const inputSource = options.inputSource ?? "goal-continuation";
          const userContent = buildUserContentFromTurn(input, resolvedAttachments);
          this.messageHistory.addUser(
            userContent,
            runtimeInputMetadata(options.inputPresentation) ??
              runtimeMetadataForSyntheticUserMessageSource(inputSource),
          );
          // /goal 自动续跑是 runtime 注入给模型的内部 user-role 输入，
          // 不是用户在聊天里新发的一条消息。持久化时保留 raw 输入供恢复/排查使用，
          // 但用 model-only 语义阻止 UI-facing snapshot 把它渲染成用户气泡。
          await this.persistSyntheticUserNoticeForSession({
            messageID: userMessageId,
            metadata: {
              ...(options.targetId ? { targetId: options.targetId } : {}),
              ...(options.inputPresentation
                ? { inputPresentation: options.inputPresentation }
                : {}),
              visibility: "model-only",
            },
            sessionId: this.sessionId,
            source: inputSource,
            text: input,
            traceContext: turnTraceContext,
            visibility: "model-only",
          });
        } else if (options?.skipInputRecord !== true) {
          this.messageHistory.addEntries(
            buildRuntimeUserEntriesFromTurn(
              withConversationQuotes(
                input,
                options?.intent?.conversationQuotes,
                options?.intent?.botGroupSource,
              ),
              resolvedAttachments,
              {
                browserAmbientContext: options?.browserAmbientContext,
                genUiContext: options?.intent?.genUiContext,
                // 设计模式能力信号只认 Host 在 v4 命令里可信注入的 intent.inputOrigin，不用 trace 属性兜底：
                // 旧版 session/send（Bot 带附件时的回退路径）没有 intent.inputOrigin，也没有 Bot clientId，
                // 将来即使有人往 trace 里写 telemetry.inputOrigin，也不会对 IM 用户声明设计模式。
                ...(options?.intent?.inputOrigin
                  ? { inputOrigin: options.intent.inputOrigin }
                  : {}),
                ...(options?.intent?.clientId ? { inputClientId: options.intent.clientId } : {}),
              },
            ).map((entry) => {
              const metadata = runtimeInputMetadata(options?.inputPresentation);
              // 合并而不是替换：输入 entry 上还挂着页面状态（genUiState）。
              // 修复原因：整体替换会删掉它，抢占运行中轮次的立即发送在热态请求里丢失页面状态，
              // 冷恢复按合并恢复又带上，前后请求不一致。写法与冷恢复相同。
              return entry.kind !== "attachment" && metadata
                ? { ...entry, metadata: { ...entry.metadata, ...metadata } }
                : entry;
            }),
          );
          // /init 和自定义 slash command 会把模型输入展开成较长的内部
          // prompt。模型可见的历史必须使用展开后的 input，但 UI 展示、会话标题和
          // 恢复快照只能展示用户真实提交的原始 query。
          await this.persistUserPrompt(
            userMessageId,
            displayInput,
            resolvedAttachments,
            turnTraceContext,
            {
              intent: options?.intent,
              inputPresentation: options?.inputPresentation,
              sessionInputId: options?.intent?.queueItemId,
              sourceCommandId: options?.inputId,
            },
          );
          // 提示读取跟随真实新输入，不随模型续步重复；首输入复用 MCP 初始化的读取。
          if (
            this.mcpTrustAdmissionRead &&
            options?.inputSource === undefined &&
            runtimeInputMetadata(options?.inputPresentation)?.source !== "legacy_synthetic"
          ) {
            await refreshWorkspaceTrustAdmission(this, turnTraceContext);
          }
        }
        if (creationFailure) {
          // 已接纳输入已随 TurnStarted 和用户消息落库；不准备 Agent、不生成标题、不请求模型，
          // 终态由下方 catch 统一写入。
          throw creationFailure.error;
        }
        if (creationFallback) {
          // TurnStarted 与用户消息已先落库，continuous/replayable 投影都能把退回事实关联到同一输入行。
          const fallbackEvent = this.createEvent(
            SessionEventType.TurnExecutionModelFallback,
            {
              ...(options?.inputId ? { inputId: options.inputId } : {}),
              reason: creationFallback.reason,
              fromModelSelection: creationFallback.fromModelSelection,
              toModelSelection: creationFallback.toModelSelection,
            },
            turnTraceContext,
          );
          await this.appendEvent(fallbackEvent, turnTraceContext);
          events.push(fallbackEvent);
        }
        throwIfTurnAborted(turnAbortSignal);
        this.messageHistory.setCacheMiss();
        const loopModel = submissionModel ?? admittedModel;
        if (!loopModel) {
          throw new Error("Turn model was not created before execution");
        }
        loopState = {
          activeTurn,
          desktopInputStart: inputStart,
          anomalyWarningsInjected: 0,
          backgroundSubagentResultConsumed: options?.backgroundSubagentResultConsumed === true,

          currentUserMessageId: userMessageId,
          events,
          input,
          ...(options?.inputId ? { inputId: options.inputId } : {}),
          modelResponse: "",
          model: loopModel,
          ...(options?.modelExecution?.selectionScope === "execution"
            ? { modelSelectionScope: "execution" as const }
            : {}),
          modelStepCount: 0,
          historyRoundCount: 0,
          repeatedToolCallSignature: undefined,
          repeatedToolCallStreakCount: 0,
          tokenCount: 0,
          toolCallCount: 0,
          turnRequestState: {
            // Turn 只借一次 canonical 成员集合，之后由显式 commit 推进；entry 本身
            // 遵循 MessageHistory 的不可变约定。
            entries: [...this.messageHistory.borrowReadOnlyRuntimeEntries()],
            outputTokenContinuationCount: 0,
          },
          pluginDiscoveryUi: options?.intent?.[PLUGIN_DISCOVERY_INPUT] === true,
          toolDisallowlist: options?.toolDisallowlist,
          traceId,
          turnAbortSignal,
          turnId,
          turnTraceContext,
          userMessageId,
        };

        openGoalStateChangeReminderDeferral(activeTurn);
        const loopPhase = "pi_session";
        phaseStartedAt = startTurnPhase(loopPhase);
        let piTurn: Awaited<ReturnType<typeof runDesktopTurn>>;
        try {
          piTurn = await runDesktopTurn(this, loopState);
          completeTurnPhase(loopPhase, phaseStartedAt);
        } finally {
          finishOutputTokenRecovery(loopState.turnRequestState);
          await closeGoalStateChangeReminderDeferral.call(this, activeTurn, turnTraceContext);
        }

        const turnUsage = createModelUsageSummaryFromEvents(events);
        // goal usage/active-run 先结算，再固定 exact goal/verifier boundary；只有两者都
        // 已持久化，TurnComplete 才能让 projection/UI 开放最终 assistant fork。
        await this.accountTargetTurnCompletion({
          inputID: targetRunInputID,
          startedAtMs: turnStartedAtMs,
          startedTarget,
          traceContext: turnTraceContext,
          usage: turnUsage,
        });
        if (loopState.stableProductStartMessageId && loopState.stableBoundaryAssistantMessageId) {
          await persistStableForkCompletionBoundary(this, {
            boundaryMessageId: loopState.stableBoundaryAssistantMessageId,
            startMessageId: loopState.stableProductStartMessageId,
            historyRoundCount: loopState.historyRoundCount,
            traceContext: turnTraceContext,
          });
        }
        if (loopState.stableBoundaryAssistantMessageId) {
          await appendBrowserTurnScreenshot(
            this,
            loopState,
            loopState.stableBoundaryAssistantMessageId,
          );
        }
        await piTurn.commit();
        const completeEvent = this.createEvent(
          SessionEventType.TurnComplete,
          {
            response: loopState.modelResponse,
            tokenCount: loopState.tokenCount,
            usage: turnUsage,
            toolCallCount: loopState.toolCallCount,
            historyRoundCount: loopState.historyRoundCount,
            duration: Date.now() - turnStartedAtMs,
            resultType: "success",
            ...(loopState.backgroundSubagentResultConsumed
              ? { backgroundSubagentResultConsumed: true }
              : {}),

            cacheStats: this.messageHistory.getCacheStats(),
            inputId: options?.inputId,
          },
          turnTraceContext,
        );
        await this.appendEvent(completeEvent, turnTraceContext);
        events.push(completeEvent);
        await recordTurnUsageFact(this, {
          completedAt: Date.now(),
          events,
          startedAt: turnStartedAtMs,
          status: "completed",
          traceContext: turnTraceContext,
          turnId,
          userMessageId,
        });
        this.turnNumber++;

        const projection = await this.rebuildProjection();
        this.logger?.info("Turn completed", {
          ...traceContextToLogContext(turnTraceContext),
          durationMs: Date.now() - turnStartedAtMs,
          event: "turn.completed",
          module: "core.runtime",
          status: "completed",
          toolCallCount: loopState.toolCallCount,
        });
        const result: TurnResult = {
          response: loopState.modelResponse,
          turnId,
          traceId,
          usage: turnUsage,
          events,
          projection,
        };
        return result;
      } catch (error) {
        turnFailureHandled = true;
        // CR-01：创建失败轮进入主链只为保留已接纳输入。落库中的普通失败不能覆盖模型创建错误，
        // 只记 warn。用户取消仍收口为 cancelled；宿主 fault 只经 abort signal 传入，
        // createTurnFailureError 会先于创建错误识别它。
        const reportedCreationFailure =
          creationFailure && !isTurnCancellationError(error, turnAbortSignal)
            ? creationFailure
            : undefined;
        if (reportedCreationFailure && error !== reportedCreationFailure.error) {
          this.logger?.warn("Accepted input persistence failed after model creation failed", {
            ...traceContextToLogContext(turnTraceContext),
            errorMessage: error instanceof Error ? error.message : String(error),
            event: "turn.model_creation.input_persistence_failed",
            module: "core.runtime",
            status: "failed",
          });
        }
        const fallbackMessage = reportedCreationFailure
          ? MODEL_CREATION_FAILED_MESSAGE
          : TURN_EXECUTION_FAILED_MESSAGE;
        const coreError = createTurnFailureError(
          reportedCreationFailure ? reportedCreationFailure.error : error,
          turnAbortSignal,
          fallbackMessage,
        );
        const preserveQueueAutoDrainOnCancel =
          coreError.type === CoreErrorType.TurnCancelled &&
          this.activeForegroundExecution?.preserveQueueAutoDrainOnCancel === true;
        const finishedTarget = await this.finishTargetTurnAccounting({
          endedAtMs: Date.now(),
          inputID: targetRunInputID,
          startedTarget,
          status: coreError.type === CoreErrorType.TurnCancelled ? "paused" : undefined,
          traceContext: turnTraceContext,
        });
        if (finishedTarget?.targetID === startedTarget?.targetID) {
          startedTarget = finishedTarget;
        }
        // 停止的轮次给模型留中断标记；send-now 抢占是为了交付下一条输入，不加标记。
        // 修复原因：宿主外部故障中止本轮时，被取消的工具结果已写成停止文字，却没有标记；
        // 它同样是中止，与用户停止一样留标记。
        const abortedTurn =
          coreError.type === CoreErrorType.TurnCancelled ||
          isExternalTurnFault(turnAbortSignal?.reason);
        if (loopState && abortedTurn && !preserveQueueAutoDrainOnCancel) {
          await appendInterruptMarker(this, loopState, turnTraceContext);
        }
        if (abortedTurn && loopState) {
          await this.sessionStore?.flushPiHistory(this.sessionId).catch((error) => {
            this.logger?.warn("Pi interrupted history remains staged", {
              errorMessage: error instanceof Error ? error.message : String(error),
            });
          });
        }
        if (coreError.type === CoreErrorType.TurnCancelled) {
          await this.pauseActiveTargetForCancellation(turnTraceContext);
          if (activeTurn) {
            await this.fallbackPendingGuidesToQueue({
              activeTurn,
              events,
              reasonCode: "guide.turnInterrupted",
              traceContext: turnTraceContext,
            });
          }
        }
        // 普通 TurnError 只结束当前 turn，不撤销已经 accepted 的 future input。
        // V4 TurnError 投影将队列切成 error-paused，runtime 同步关闭行内 drain，
        // 保留排队输入，等待用户显式继续。
        if (activeTurn && coreError.type !== CoreErrorType.TurnCancelled) {
          const pendingInputs = (await this.rebuildProjection()).pendingSteerInputs;
          if (pendingInputs.length > 0) {
            this.queueAutoDrain = false;
            this.queueExternalDrainActive = false;
          }
        } else if (
          activeTurn &&
          coreError.type === CoreErrorType.TurnCancelled &&
          !preserveQueueAutoDrainOnCancel &&
          activeTurn.pendingInputs.length > 0
        ) {
          // runtime 授权位与投影同步：投影在 TurnComplete(cancelled)+queue>0 时把
          // queue.autoDrain 置 false（held），runtime 的 drain 门也必须同步翻转，
          // 否则 held 期间新起的 turn 会把后续入队项 drain 掉，与投影语义分叉。
          this.queueAutoDrain = false;
          this.queueExternalDrainActive = false;
        }

        // background wake 可能在 loopState 初始化前取消；此时仍要保留已 dequeue 的结果事实。
        const backgroundSubagentResultConsumed =
          options?.backgroundSubagentResultConsumed === true ||
          loopState?.backgroundSubagentResultConsumed === true;

        await appendTurnOutcomeEvent(this, {
          coreError,
          events,
          durationMs: Date.now() - turnStartedAtMs,
          turnPhase: reportedCreationFailure ? MODEL_CREATION_TURN_PHASE : currentPhase(),
          inputId: options?.inputId,
          highspeedCardId: options?.intent?.highspeed?.cardId,
          highspeedFallbackUnavailable: creationFallbackUnavailable,
          traceContext: turnTraceContext,
          fallbackMessage,
          logEvent: "turn.failed",
          logLabel: "Turn",
          preserveQueueAutoDrainOnCancel,
          backgroundSubagentResultConsumed,

          historyRoundCount: loopState?.historyRoundCount,
        });
        await recordTurnUsageFact(this, {
          completedAt: Date.now(),
          error: coreError,
          events,
          startedAt: turnStartedAtMs,
          status: coreError.type === CoreErrorType.TurnCancelled ? "cancelled" : "error",
          traceContext: turnTraceContext,
          turnId,
          userMessageId,
        });
        throw coreError;
      }
    }).then(undefined, (error: unknown) => {
      if (!turnFailureHandled) {
        this.logger?.warn("Turn execution escaped lifecycle handler", {
          ...traceContextToLogContext(turnTraceContext),
          durationMs: Date.now() - turnStartedAtMs,
          errorMessage: error instanceof Error ? error.message : String(error),
          event: "turn.lifecycle.unhandled_rejection",
          module: "core.runtime",
          phase: currentPhase(),
          status: "failed",
        });
      }
      throw error;
    });

  return execute().finally(async () => {
    if (targetRunHeartbeat) {
      clearInterval(targetRunHeartbeat);
    }
    this.releaseTurnStart(turnId);
    clearBrowserTurnState(this.sessionId, turnId);
    this.finishActiveTurn(activeTurn);
    turnAbortScope.dispose();
    try {
      await this.browserControlPort?.turnEnded?.({
        sessionId: this.sessionId,
        turnId: String(turnId),
        traceContext: turnTraceContext,
      });
    } catch (error) {
      // 生命周期清理失败不能覆盖已经完成/失败的主 turn；backend 会在 session close 再兜底释放。
      this.logger?.warn("Browser turn cleanup failed", {
        error: error instanceof Error ? error.message : String(error),
        event: "browser.turn_cleanup.failed",
        turnId: String(turnId),
      });
    }
  });
}
