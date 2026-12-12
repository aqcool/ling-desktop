import { ModelErrorCode } from "../deps.js";
import type { ModelSelection } from "@ling/contracts";
import { isModelContextExceededError, projectExecutionErrorPayload } from "../helpers/index.js";
import type { ModelExecutionContext } from "../types.js";

type SelectionFallbackDeclaration = NonNullable<ModelExecutionContext["selectionFallback"]>;

export interface ExecutionSelectionFallbackMatch {
  reason: SelectionFallbackDeclaration["rules"][number]["reason"];
  providerErrorCode?: string;
  statusCode?: number;
}

export interface ExecutionSelectionCreationFallbackMatch {
  reason: "highspeed_selection_unavailable";
}

export type ExecutionFallbackCandidateSource = "declared_target" | "session_selection";

export interface ExecutionFallbackCandidate {
  source: ExecutionFallbackCandidateSource;
  selection: ModelSelection;
}

/**
 * 纯匹配：execution-scoped Selection 在请求发出前无法解析时，退回声明目标继续本轮。
 * Bug 根因：请求期退回只观察 adapter 归因；Provider/Model 从 Registry 消失会在 createTurnModel
 * 阶段先失败，永远到不了该边界。这里只接收明确的 Registry 解析错误，不能吞掉配置或请求构造错误。
 */
export function matchExecutionSelectionCreationFallback(input: {
  error: unknown;
  selection: ModelSelection | undefined;
  selectionFallback: ModelExecutionContext["selectionFallback"];
  selectionScope: ModelExecutionContext["selectionScope"] | undefined;
}): ExecutionSelectionCreationFallbackMatch | undefined {
  const fallback = input.selectionFallback;
  if (input.selectionScope !== "execution" || !input.selection || !fallback) return undefined;
  if (input.selection.providerId !== fallback.providerId) return undefined;
  const code =
    typeof input.error === "object" && input.error !== null && "code" in input.error
      ? (input.error as { code?: unknown }).code
      : undefined;
  if (code !== ModelErrorCode.ProviderNotFound && code !== ModelErrorCode.ModelNotFound) {
    return undefined;
  }
  return { reason: "highspeed_selection_unavailable" };
}

/**
 * 纯解析：退回目标候选按优先级排序（docs/highspeed/highspeed-card-spec.md §2.2）。
 * - 先取发起方声明的 `target`（抽卡时的提交选择，即会话原模型），再取 runtime 会话常驻 Selection。
 *   Bug 根因：退回目标曾只依赖会话常驻 Selection，而它只在 runtime 内存里——冷恢复落在 Registry
 *   刚就绪、账号权益未解析的窗口时校验失败不绑定，之后只发加速轮也不会再绑定，3402 时降级静默跳过、
 *   整轮失败弹错。发起方抽卡时明确知道原模型，由它声明目标后不再押注 runtime 状态。
 * - 候选不能是本轮 execution provider 本身：退回同一个失败端点只会再失败一次。
 * - 两个候选相同只保留一个，避免同一目标建模失败记两次。
 */
export function resolveExecutionFallbackCandidates(input: {
  declaredTarget: ModelSelection | undefined;
  executionProviderId: string;
  sessionSelection: ModelSelection | undefined;
}): ExecutionFallbackCandidate[] {
  const candidates: ExecutionFallbackCandidate[] = [];
  const seen = new Set<string>();
  const push = (
    source: ExecutionFallbackCandidateSource,
    selection: ModelSelection | undefined,
  ) => {
    if (!selection || selection.providerId === input.executionProviderId) return;
    const key = `${selection.providerId}/${selection.modelId}$${selection.options?.reasoningLevel ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ source, selection });
  };
  push("declared_target", input.declaredTarget);
  push("session_selection", input.sessionSelection);
  return candidates;
}

/**
 * 纯匹配：本次模型请求失败是否命中执行 Selection 的退回声明（docs/highspeed/highspeed-card-spec.md §2.2）。
 * - 只看本轮 step 实际使用的模型 provider 是否就是声明 provider；失败必须明确归因到该 provider/network 边界。
 * - 用户取消与上下文超窗不参与退回：取消按取消收口，超窗交给 reactive compact（退回同模型同窗口只会再超一次）。
 * - 规则按声明顺序匹配，缺省 providerErrorCode 的规则匹配任意上游请求失败；core 不自行解释 provider 错误码，
 *   也不按 provider id 前缀、模型名或错误文案硬编码。
 */
export function matchExecutionSelectionFallback(input: {
  error: unknown;
  executionProviderId: string;
  selectionFallback: ModelExecutionContext["selectionFallback"];
  turnAborted: boolean;
}): ExecutionSelectionFallbackMatch | undefined {
  const fallback = input.selectionFallback;
  if (!fallback || input.turnAborted) return undefined;
  if (input.executionProviderId !== fallback.providerId) return undefined;
  if (isModelContextExceededError(input.error)) return undefined;
  const attribution = projectExecutionErrorPayload(input.error).attribution;
  // Bug 根因：无错误码兜底规则过去也接收无归因异常，stream 事件落库失败会被误判成 provider
  // 请求失败并触发第二次模型请求。只有 adapter 明确归因到本轮 provider/network 边界的失败才能退回。
  if (
    (attribution?.source !== "provider" && attribution?.source !== "network") ||
    attribution.providerId !== fallback.providerId
  ) {
    return undefined;
  }
  const providerErrorCode = attribution.providerErrorCode;
  const rule = fallback.rules.find(
    (candidate) =>
      candidate.providerErrorCode === undefined ||
      candidate.providerErrorCode === providerErrorCode,
  );
  if (!rule) return undefined;
  return {
    reason: rule.reason,
    ...(providerErrorCode !== undefined ? { providerErrorCode } : {}),
    ...(attribution?.statusCode !== undefined ? { statusCode: attribution.statusCode } : {}),
  };
}
