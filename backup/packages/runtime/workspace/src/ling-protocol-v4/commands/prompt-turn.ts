// 原生 prompt turn 运行器。
//
// Core admission 只负责接受输入并建立 session-scoped reservation；本文件不再拥有
// activeAbortController，也不等待 projection commit。这样 TurnStarted 之后的任意 Core
// starting/active 状态都会继续挡住同一 session 的第二次 start。
import {
  type ModelSelection,
  type TurnBackgroundAttribution,
  type TurnInputIntentMetadata,
} from "@ling/contracts";
import type { TurnAttachment } from "@ling/session-runtime";
import type { LingAutomationBotDeliveryTarget } from "@ling/shared";
import type { SendInputOptions, SendInputResult } from "../../app/types.js";
import { runWithSessionResidencyFinalization } from "../../session-execution/index.js";
import type { V4CommandCoreHost, V4SessionRecordView } from "./types.js";

/**
 * 所有会创建 Turn 的入口共用的模型准入结果码：Selection 不在当前 Worker Provider Registry。
 * V4 命令以 ACK reasonCode 透出；旧协议以 ProtocolRequestError.data.reasonCode 透出。
 */
export const MODEL_UNAVAILABLE_REASON_CODE = "modelUnavailable";

/** 旧协议与 restoreWarning 共用的稳定错误 code；Renderer 按它本地化，不展示 Registry 内部文案。 */
export const RUNTIME_MODEL_UNAVAILABLE_ERROR_CODE = "LING_RUNTIME_MODEL_UNAVAILABLE";

type ModelCatalogRecord = Pick<V4SessionRecordView, "app">;

/**
 * 读取 Worker 当前 Registry 发布的模型目录；宿主不提供目录时返回 undefined，表示无法判定（放行给 Core）。
 */
export function listAvailableModelSelections(
  record: ModelCatalogRecord,
): readonly Pick<ModelSelection, "providerId" | "modelId">[] | undefined {
  if (typeof record.app.listModels !== "function") return undefined;
  return record.app.listModels().map((model) => model.ref);
}

export function isModelSelectionAvailable(
  selection: Pick<ModelSelection, "providerId" | "modelId"> | undefined,
  availableModels: readonly Pick<ModelSelection, "providerId" | "modelId">[],
): boolean {
  return (
    selection !== undefined &&
    availableModels.some(
      (model) => model.providerId === selection.providerId && model.modelId === selection.modelId,
    )
  );
}

/**
 * 唯一的模型准入判定：Selection 必须存在于当前 Worker Provider Registry。返回拒绝文案；可用或无法判定时返回 undefined。
 */
export function resolveModelUnavailableMessage(
  record: ModelCatalogRecord,
  selection: Pick<ModelSelection, "providerId" | "modelId"> | undefined,
): string | undefined {
  if (!selection) return undefined;
  const availableModels = listAvailableModelSelections(record);
  if (!availableModels || isModelSelectionAvailable(selection, availableModels)) return undefined;
  return `Provider Registry 中不存在 Model: ${selection.providerId}/${selection.modelId}`;
}

export interface TurnModelAdmissionInput {
  selection: Pick<ModelSelection, "providerId" | "modelId"> | undefined;
}

export function resolveTurnModelAdmissionMessage(
  record: ModelCatalogRecord,
  input: TurnModelAdmissionInput,
): string | undefined {
  return resolveModelUnavailableMessage(record, input.selection);
}

export interface StartPromptTurnParamsBase {
  content: string;
  /** v4 锚点：inputId=queryId=commandId（权威数据 sourceCommandId 对账）。 */
  inputId: string;
  /** 附件命令面：AttachmentRef 已在 handler 层映射为 core TurnAttachment。 */
  attachments?: TurnAttachment[];
  browserAmbientContext?: SendInputOptions["browserAmbientContext"];
  intent?: TurnInputIntentMetadata;
  /** 标准 Selection 的单次执行约束；不会改写 Session Selection。 */
  modelExecution?: SendInputOptions["modelExecution"];
  sharedContextRefs?: SendInputOptions["sharedContextRefs"];
  toolDisallowlist?: readonly string[];
  /** 当前输入必须保留为未来独立 turn，不能因 admission 瞬间转为空闲而直接启动。 */
  requireQueue?: boolean;
  /** sendQueuedNow 已持有 Core promotion lease，要求这次 admission 只能占用空闲位。 */
  requireIdle?: boolean;
  /** Bot 入站 turn 的稳定回推地址；仅在本 turn 内暴露给 CronCreate。 */
  botDeliveryTarget?: LingAutomationBotDeliveryTarget;
}

export type StartPromptTurnParams = StartPromptTurnParamsBase & TurnBackgroundAttribution;

export class V4PromptRejectedError extends Error {
  constructor(
    readonly reasonCode: "restoreWarning" | "activePrompt" | typeof MODEL_UNAVAILABLE_REASON_CODE,
    message: string,
  ) {
    super(message);
    this.name = "V4PromptRejectedError";
  }
}

/**
 * 只执行 prompt 的模型准入检查，不接纳输入或修改 turn 生命周期。
 * edit/retry 在提交 branch cut 前复用此入口，避免破坏性操作与普通发送使用两套目录规则。
 */
export async function preflightPromptTurn(
  host: V4CommandCoreHost,
  record: V4SessionRecordView,
  params: StartPromptTurnParams,
): Promise<void> {
  // 排队输入按普通选型预检，独立执行的选型不受会话恢复告警影响。
  const usesExecutionSelection =
    params.modelExecution?.selectionScope === "execution" && !params.requireQueue;
  if (!usesExecutionSelection && record.restoreWarning) {
    // app 重启后冷恢复可能跑在 provider registry 推送
    // 之前，record 创建时判「模型不可解析」挂上告警；registry 随后到达时 runtime
    // 早已可服务，但这个一次性标志没人回来清——发送被永久拒（用户只能手动切模型
    // 解锁）。闸前经宿主能力重评：已有可用目标则清除过期告警，随后仍由下方同一份
    // 模型准入校验当前选择；不能在这里兜底换模型或清空持久选择。
    // 仍无可用模型/宿主不支持 → 维持拒绝。
    if (host.hasUsableRuntimeModelTarget?.(record) === true) {
      host.logger?.info?.("v4 restoreWarning cleared by model catalog recovery", {
        sessionId: record.app.sessionId,
        warningType: record.restoreWarning.type,
      });
      record.restoreWarning = undefined;
    }
  }
  if (!usesExecutionSelection && record.restoreWarning) {
    throw new V4PromptRejectedError("restoreWarning", record.restoreWarning.message);
  }
  // 普通 Selection 必须在 ACK 前拒绝，避免后台创建 Model 失败后静默丢输入。
  const unavailable = resolveTurnModelAdmissionMessage(record, {
    selection: params.intent?.modelSelection,
  });
  if (unavailable) throw new V4PromptRejectedError(MODEL_UNAVAILABLE_REASON_CODE, unavailable);
}

/**
 * 入口只做模型/持久化前置校验，然后调用 app -> Core admission。Core 返回 started 时，
 * 后台生命周期等待 completion 清理 turn 归因和广播状态；RPC 本身立即返回 admission receipt。
 */
export async function startPromptTurn(
  host: V4CommandCoreHost,
  record: V4SessionRecordView,
  params: StartPromptTurnParams,
): Promise<Exclude<SendInputResult, { kind: "rejected" }>> {
  await preflightPromptTurn(host, record, params);
  return startPreflightedPromptTurn(host, record, params);
}

/**
 * destructive edit/retry 已在 branch cut 前完成同一份准入检查；提交后必须直接消费该结果。
 * Bug 根因：再次读取可变 Registry 会在历史已截断后拒绝 replacement input。
 */
export async function startPreflightedPromptTurn(
  host: V4CommandCoreHost,
  record: V4SessionRecordView,
  params: StartPromptTurnParams,
): Promise<Exclude<SendInputResult, { kind: "rejected" }>> {
  if (record.persistence === "deferred") record.persistence = "immediate";

  const previousAutomationId = record.activeAutomationId;
  const previousBotDeliveryTarget = record.activeBotDeliveryTarget;
  const activeAutomationId = resolveTurnAutomationId(params);
  const turnToolDisallowlist = buildTurnToolDisallowlist(params, activeAutomationId);
  if (activeAutomationId) record.activeAutomationId = activeAutomationId;
  record.activeBotDeliveryTarget = params.botDeliveryTarget;

  let admission: SendInputResult;
  try {
    admission = await record.app.sendInput(
      {
        text: params.content,
        ...(params.attachments ? { attachments: params.attachments } : {}),
      },
      {
        // Bootstrap controller 曾经被当成 Core busy 真相，并由 projection watchdog
        // 清理它；现在 Core admission 自己持有 reservation，Stop 也直接调用 Core execution。
        delivery: "start_turn",
        ...(params.intent?.requestedDelivery === "guide"
          ? { queueDelivery: "guide" as const }
          : {}),
        ...(params.browserAmbientContext
          ? { browserAmbientContext: params.browserAmbientContext }
          : {}),
        inputId: params.inputId,
        ...turnBackgroundAttributionOf({ automationId: activeAutomationId }),
        intent: params.intent,
        ...(params.modelExecution ? { modelExecution: params.modelExecution } : {}),
        ...(params.sharedContextRefs ? { sharedContextRefs: params.sharedContextRefs } : {}),
        ...(turnToolDisallowlist ? { toolDisallowlist: turnToolDisallowlist } : {}),
        ...(params.requireQueue ? { requireQueue: true } : {}),
        ...(params.requireIdle ? { requireIdle: true } : {}),
        queryId: params.inputId as SendInputOptions["queryId"],
      },
    );
  } catch (error) {
    clearPromptRecordState(record, previousAutomationId, previousBotDeliveryTarget);
    await host.onSessionMutation?.(record, "prompt_failed");
    throw error;
  }

  if (admission.kind === "rejected") {
    clearPromptRecordState(record, previousAutomationId, previousBotDeliveryTarget);
    throw new V4PromptRejectedError(
      "activePrompt",
      `Core prompt admission rejected: ${admission.reason}`,
    );
  }

  if (admission.kind === "queued") {
    clearPromptRecordState(record, previousAutomationId, previousBotDeliveryTarget);
    return admission;
  }

  const completion = runWithSessionResidencyFinalization(record, async () => {
    let mutationReason = "prompt_completed";
    try {
      await admission.completion;
    } catch (error) {
      mutationReason = "prompt_failed";
      host.logger?.warn?.("v4 background turn failed", {
        error: error instanceof Error ? error.message : String(error),
        inputId: params.inputId,
        sessionId: record.app.sessionId,
      });
    } finally {
      clearPromptRecordState(record, previousAutomationId, previousBotDeliveryTarget);
      await host.onSessionMutation?.(record, mutationReason);
    }
  });
  void completion.catch(() => undefined);
  host.logger?.info?.("v4 prompt admitted", {
    attachmentCount: params.attachments?.length ?? 0,
    inputId: params.inputId,
    sessionId: record.app.sessionId,
    textLength: params.content.length,
  });
  return admission;
}

function clearPromptRecordState(
  record: V4SessionRecordView,
  previousAutomationId: string | undefined,
  previousBotDeliveryTarget: V4SessionRecordView["activeBotDeliveryTarget"],
): void {
  record.activeAutomationId = previousAutomationId;
  record.activeBotDeliveryTarget = previousBotDeliveryTarget;
}

function buildTurnToolDisallowlist(
  params: Pick<StartPromptTurnParams, "automationId" | "toolDisallowlist">,
  activeAutomationId = params.automationId,
): readonly string[] | undefined {
  const tools = new Set(params.toolDisallowlist ?? []);
  if (activeAutomationId) {
    // Host 显式注入 automation 身份后，后续 model step 不能重新暴露 Cron 写工具。
    for (const toolName of AUTOMATION_MUTATION_TOOL_NAMES) tools.add(toolName);
  }
  return tools.size > 0 ? [...tools] : undefined;
}

export function resolveTurnAutomationId(
  params: Pick<StartPromptTurnParams, "automationId">,
): string | undefined {
  // Bug 原因：commandId/inputId 可由调用方指定，追踪字段不能提升为 CronPauseSelf 的授权身份。
  return params.automationId?.trim() || undefined;
}

export function turnBackgroundAttributionOf(params: {
  automationId?: string;
}): TurnBackgroundAttribution {
  if (params.automationId) return { automationId: params.automationId };
  return {};
}

const AUTOMATION_MUTATION_TOOL_NAMES = ["CronCreate", "CronUpdate", "CronDelete"] as const;
