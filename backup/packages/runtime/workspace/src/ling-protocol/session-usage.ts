import {
  lingContextUsageBreakdownSchema,
  type LingContextUsageBreakdownItem,
  type LingSessionContextUsage,
  type LingSessionGoalVerification,
  type LingSessionGoalVerificationTimeline,
} from "@ling/shared";
import {
  SessionEventType,
  getModelUsageContextTokens,
  type MessageWithParts,
  type ModelCompletePayload,
  type SessionEvent,
  type SessionProjection,
} from "@ling/contracts";
import { stringValue, positiveInteger, nonNegativeInteger } from "./session-goals.js";

interface ContextUsageBreakdownCandidate {
  autoCompactThresholdTokens?: number | null;
  breakdown: LingContextUsageBreakdownItem[];
  contextWindow?: number;
  used: number;
}

/**
 * legacy snapshot 与 V4 usage 窄种子的共享计算口径。
 *
 * V4 冷恢复只需要 context usage，过去却通过 full legacy snapshot 间接读取。
 * 抽出纯投影后，两条路径继续共享 active-branch token/cache 与 breakdown 对齐规则。
 */
export function resolveSessionContextUsage(input: {
  messages: readonly MessageWithParts[];
  persistedContextUsageBreakdownEvents?: readonly SessionEvent[];
  projection: SessionProjection;
}): LingSessionContextUsage | undefined {
  const persistedContextUsage = contextUsageFromPersistedMessages(
    input.messages,
    input.projection.contextWindow,
  );
  return applyContextUsageBreakdown(
    contextUsageFromProjection(
      input.projection,
      persistedContextUsage?.used === input.projection.contextUsed
        ? persistedContextUsage.cache
        : undefined,
    ) ?? persistedContextUsage,
    latestContextUsageBreakdownFromEvents(input.persistedContextUsageBreakdownEvents ?? []),
  );
}

function applyContextUsageBreakdown(
  contextUsage: LingSessionContextUsage | undefined,
  candidate: ContextUsageBreakdownCandidate | undefined,
): LingSessionContextUsage | undefined {
  if (!contextUsage || !candidate) {
    return contextUsage;
  }
  if (candidate.used !== contextUsage.used) {
    return contextUsage;
  }
  if (candidate.contextWindow !== undefined && candidate.contextWindow !== contextUsage.size) {
    return contextUsage;
  }
  return {
    ...contextUsage,
    ...(candidate.autoCompactThresholdTokens !== undefined
      ? { autoCompactThresholdTokens: candidate.autoCompactThresholdTokens }
      : {}),
    ...(!contextUsage.breakdown?.length && candidate.breakdown.length
      ? { breakdown: candidate.breakdown }
      : {}),
  };
}

function latestContextUsageBreakdownFromEvents(
  events: readonly SessionEvent[],
): ContextUsageBreakdownCandidate | undefined {
  let selectionChanged = false;
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    // 冷恢复可能在最后一次请求后切过模型，同容量也不能沿用该请求的压缩设置。
    if (event?.type === SessionEventType.ModelSelected) selectionChanged = true;
    if (!event || event.type !== SessionEventType.ModelComplete) {
      continue;
    }
    const payload = event.payload as Partial<ModelCompletePayload>;
    const querySource = stringValue(payload.querySource);
    if (querySource !== undefined && querySource !== "main_turn") {
      continue;
    }
    const parsed = lingContextUsageBreakdownSchema.safeParse(payload.contextUsageBreakdown);
    const used = getModelUsageContextTokens(payload.usage);
    // 只能取最近主请求的标线和分项，不能在缺少分项时借用上次请求的数据。
    if (used === undefined) return undefined;
    const threshold = selectionChanged ? null : payload.autoCompactThresholdTokens;
    const contextWindow = positiveInteger(payload.contextWindow);
    // 冷恢复只能从 eventStore 重建 context breakdown；必须用 usage/window 对齐，
    // 避免把旧分支或 sidecar 模型请求的来源比例挂到当前 task meter 上。
    return {
      breakdown: parsed.success ? parsed.data : [],
      ...(threshold === null ||
      (typeof threshold === "number" && Number.isSafeInteger(threshold) && threshold >= 0)
        ? { autoCompactThresholdTokens: threshold }
        : {}),
      ...(contextWindow !== undefined ? { contextWindow } : {}),
      used,
    };
  }
  return undefined;
}

export function mapGoalVerifications(
  verifications: SessionProjection["targetCompletionVerifications"] | undefined,
): LingSessionGoalVerification[] {
  return (verifications ?? []).map((verification) => ({
    nextAction: verification.nextAction ?? null,
    passed: verification.passed,
    reason: verification.reason,
  }));
}

export function mapGoalVerificationTimeline(
  timeline: SessionProjection["targetCompletionVerificationTimeline"] | undefined,
): LingSessionGoalVerificationTimeline[] {
  return (timeline ?? []).map((item) => ({
    version: 1,
    kind: "synthetic",
    type: "goal_verification",
    display: "separator",
    targetId: item.targetId,
    verificationId: item.verificationId,
    status: item.status,
    ...(item.goalIteration ? { goalIteration: item.goalIteration } : {}),
    ...(item.anchorAssistantMessageId
      ? { anchorAssistantMessageId: item.anchorAssistantMessageId }
      : {}),
    ...(item.anchorTurnId ? { anchorTurnId: item.anchorTurnId } : {}),
    ...(item.verification
      ? {
          verification: {
            nextAction: item.verification.nextAction ?? null,
            passed: item.verification.passed,
            reason: item.verification.reason,
          },
        }
      : {}),
    ...(item.startedAt ? { startedAt: item.startedAt.getTime() } : {}),
    updatedAt: item.updatedAt.getTime(),
  }));
}

function contextUsageFromProjection(
  projection: SessionProjection,
  cache: LingSessionContextUsage["cache"] | undefined,
): LingSessionContextUsage | undefined {
  if (projection.contextUsed <= 0 || projection.contextWindow <= 0) {
    return undefined;
  }
  return {
    ...(cache ? { cache } : {}),
    cost: null,
    size: projection.contextWindow,
    used: projection.contextUsed,
  };
}

function contextUsageFromPersistedMessages(
  messages: readonly MessageWithParts[],
  contextWindow: number,
): LingSessionContextUsage | undefined {
  if (contextWindow <= 0) {
    return undefined;
  }
  const cache = contextCacheUsageFromMessages(messages);
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!message) {
      continue;
    }
    if (message.info.role === "user" && message.info.summary) {
      const compactPart = message.parts.find(
        (part) => part.type === "compaction" && part.compactBoundary,
      );
      if (compactPart?.type === "compaction" && compactPart.compactBoundary) {
        const used = positiveInteger(
          compactPart.compactBoundary.truePostCompactTokenCount ??
            compactPart.compactBoundary.postCompactTokenCount,
        );
        // 成功 compact 的 usage 持久化在 user summary 的 boundary；
        // 只扫描 assistant 会越过它并恢复压缩前水位。旧 assistant boundary 和
        // 不完整历史仍走原有 fallback，且不能把压缩前 cache 重新挂到压缩后水位。
        if (used !== undefined) {
          return {
            cost: null,
            size: contextWindow,
            used,
          };
        }
      }
    }
    if (message.info.role !== "assistant" || message.info.summary) {
      continue;
    }
    const used = contextUsedFromTokens(message.info.tokens);
    if (used === undefined) {
      continue;
    }
    // protocol eventStore 是运行期内存账本，重启 resume 后 projection.contextUsed 会回到 0。
    // context window 消耗是 input + output；恢复时优先用 provider total，否则用持久化的 input/output 还原 meter。
    return {
      ...(cache ? { cache } : {}),
      cost: null,
      size: contextWindow,
      used,
    };
  }
  return undefined;
}

function contextUsedFromTokens(
  tokens:
    | {
        total?: number;
        input: number;
        output?: number;
      }
    | undefined,
): number | undefined {
  if (!tokens) {
    return undefined;
  }

  const total = positiveInteger(tokens.total);
  if (total !== undefined) {
    return total;
  }

  const input = positiveInteger(tokens.input);
  if (input === undefined) {
    return undefined;
  }

  return input + (nonNegativeInteger(tokens.output) ?? 0);
}

function contextCacheUsageFromMessages(
  messages: readonly MessageWithParts[],
): LingSessionContextUsage["cache"] | undefined {
  let inputTokens = 0;
  let cacheReadTokens = 0;
  let cacheWriteTokens = 0;
  let requestCount = 0;
  let latestInputTokens = 0;
  let latestCacheReadTokens = 0;
  let latestCacheWriteTokens = 0;

  for (const message of messages) {
    if (message.info.role !== "assistant" || message.info.summary) {
      continue;
    }
    const input = nonNegativeInteger(message.info.tokens.input) ?? 0;
    const read = nonNegativeInteger(message.info.tokens.cache.read) ?? 0;
    const write = nonNegativeInteger(message.info.tokens.cache.write) ?? 0;
    if (input <= 0 && read <= 0 && write <= 0) {
      continue;
    }
    requestCount += 1;
    inputTokens += input;
    cacheReadTokens += read;
    cacheWriteTokens += write;
    latestInputTokens = input;
    latestCacheReadTokens = read;
    latestCacheWriteTokens = write;
  }

  if (requestCount <= 0) {
    return undefined;
  }
  return {
    inputTokens: latestInputTokens,
    cacheReadTokens: latestCacheReadTokens,
    cacheWriteTokens: latestCacheWriteTokens,
    latestHitRate: latestInputTokens > 0 ? latestCacheReadTokens / latestInputTokens : null,
    hitRate: inputTokens > 0 ? cacheReadTokens / inputTokens : null,
    hitRateRequestCount: requestCount,
    totalInputTokens: inputTokens,
    totalCacheReadTokens: cacheReadTokens,
    totalCacheWriteTokens: cacheWriteTokens,
  };
}
