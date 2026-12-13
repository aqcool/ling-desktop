import { useMemo, useState } from "react";
import {
  type LingContextUsageBreakdownItem,
  type LingProvider,
} from "@ling/shared";
import { TID_CHAT_CONTEXT_USAGE_TRIGGER } from "@ling/shared/test-ids";
import { cn } from "@/components/lib/utils.js";
import AIContextMeter from "@/components/kokonutui/ai-context-meter.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";

type ContextUsageBreakdownSource = LingContextUsageBreakdownItem["source"];

interface ContextUsageBreakdownSegment {
  percent: number;
  source: ContextUsageBreakdownSource;
}

// 颜色与来源固定对应，消息增长时不因排序而变色。
const BREAKDOWN_COLORS: Record<ContextUsageBreakdownSource, string> = {
  system_prompt: "bg-zinc-300 in-[.dark]:bg-zinc-500",
  system_tool_schemas: "bg-violet-400",
  mcp_tool_schemas: "bg-purple-500",
  tool_prompt: "bg-indigo-400",
  skills: "bg-amber-400",
  meta_user_context: "bg-orange-400",
  messages: "bg-sky-500 in-[.dark]:bg-sky-400",
};
const CACHE_HIT_RATE_DISPLAY_THRESHOLD = 0.78;

export function formatContextCacheHitRateLabel(
  hitRate: number | null | undefined,
  locale: string,
  options: { showBelowThreshold?: boolean } = {},
): string | null {
  if (hitRate === null || hitRate === undefined || !Number.isFinite(hitRate)) {
    return null;
  }

  // 生产面板只露出明显缓存收益，避免低命中率分散对上下文容量的注意力；
  // 开发环境需要观察 provider 的真实低命中值，因此允许绕过 78% 展示阈值。
  if (!options.showBelowThreshold && hitRate < CACHE_HIT_RATE_DISPLAY_THRESHOLD) {
    return null;
  }

  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: 1,
    style: "percent",
  }).format(Math.max(0, hitRate));
}

const BREAKDOWN_SOURCE_LABEL_ID: Record<ContextUsageBreakdownSource, string> = {
  messages: "chat.contextUsage.breakdown.messages",
  system_prompt: "chat.contextUsage.breakdown.systemPrompt",
  meta_user_context: "chat.contextUsage.breakdown.metaUserContext",
  skills: "chat.contextUsage.breakdown.skills",
  tool_prompt: "chat.contextUsage.breakdown.toolPrompt",
  system_tool_schemas: "chat.contextUsage.breakdown.systemTools",
  mcp_tool_schemas: "chat.contextUsage.breakdown.mcpTools",
};

const BREAKDOWN_SOURCE_ORDER: Record<ContextUsageBreakdownSource, number> = {
  system_prompt: 0,
  system_tool_schemas: 1,
  mcp_tool_schemas: 2,
  tool_prompt: 3,
  skills: 4,
  meta_user_context: 5,
  messages: 6,
};

export function buildContextUsageBreakdownSegments(
  breakdown: readonly LingContextUsageBreakdownItem[] | undefined,
): ContextUsageBreakdownSegment[] {
  const charsBySource = new Map<ContextUsageBreakdownSource, number>();
  for (const item of breakdown ?? []) {
    if (!Number.isFinite(item.chars) || item.chars <= 0) {
      continue;
    }
    charsBySource.set(item.source, (charsBySource.get(item.source) ?? 0) + item.chars);
  }

  const totalChars = [...charsBySource.values()].reduce((sum, chars) => sum + chars, 0);
  if (totalChars <= 0) {
    return [];
  }

  return [...charsBySource.entries()]
    .map(([source, chars]) => ({
      percent: chars / totalChars,
      source,
    }))
    .sort(
      (left, right) => BREAKDOWN_SOURCE_ORDER[left.source] - BREAKDOWN_SOURCE_ORDER[right.source],
    );
}

export function getRenderableTaskUsage<T extends { used: number; size: number }>(
  taskUsage: T | null,
): T | null {
  if (!taskUsage) {
    return null;
  }

  // Ling Protocol 迁移后会单独补齐真实 contextUsed/contextWindow。
  // used=0 或非法值不代表可展示的上下文占用，避免把初始化/异常兜底渲染成误导性的 0%。
  if (
    !Number.isFinite(taskUsage.used) ||
    !Number.isFinite(taskUsage.size) ||
    taskUsage.used <= 0 ||
    taskUsage.size <= 0
  ) {
    return null;
  }

  return taskUsage;
}

export function getContextCompressionCommand(_provider: LingProvider): string {
  return "/compact";
}

// 自动/运营完成（startedAt 为空）当前生效的 used_at；手动完成不进入触发器交互。
export function ChatContextUsage({
  taskUsage,
  selectedProvider,
  onSendCompressionCommand,
  compressionDisabled,
  intl,
  locale,
}: {
  taskUsage: {
    used: number;
    size: number;
    autoCompactThresholdTokens?: number | null;
    cache?: { hitRate: number | null };
    breakdown?: LingContextUsageBreakdownItem[];
  } | null;
  selectedProvider: LingProvider;
  intl: ReturnType<typeof useLingIntl>["intl"];
  locale: string;
  onSendCompressionCommand?: (command: string) => void;
  compressionDisabled?: boolean;
}) {
  const [contextOpen, setContextOpen] = useState(false);
  const renderableTaskUsage = getRenderableTaskUsage(taskUsage);

  const numberFormatter = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const contextUsageLabel = useMemo(() => {
    if (!renderableTaskUsage) {
      return null;
    }

    return intl.formatMessage(
      { id: "chat.contextUsage" },
      {
        used: numberFormatter.format(renderableTaskUsage.used),
        total: numberFormatter.format(renderableTaskUsage.size),
      },
    );
  }, [intl, numberFormatter, renderableTaskUsage]);
  const cacheHitRateLabel = useMemo(() => {
    return formatContextCacheHitRateLabel(renderableTaskUsage?.cache?.hitRate, locale, {
      showBelowThreshold: import.meta.env.DEV,
    });
  }, [locale, renderableTaskUsage]);
  const breakdownSegments = useMemo(
    () => buildContextUsageBreakdownSegments(renderableTaskUsage?.breakdown),
    [renderableTaskUsage?.breakdown],
  );
  if (!renderableTaskUsage || !contextUsageLabel) {
    return null;
  }

  return (
    <AIContextMeter
      open={contextOpen}
      onOpenChange={setContextOpen}
      used={renderableTaskUsage.used}
      limit={renderableTaskUsage.size}
      autoCompactThresholdTokens={renderableTaskUsage.autoCompactThresholdTokens}
      segments={breakdownSegments.map(({ source, percent }) => ({
        id: source,
        color: BREAKDOWN_COLORS[source],
        label: intl.formatMessage({ id: BREAKDOWN_SOURCE_LABEL_ID[source] }),
        tokens: percent * renderableTaskUsage.used,
      }))}
      triggerLabel={contextUsageLabel}
      triggerTestId={TID_CHAT_CONTEXT_USAGE_TRIGGER}
      onCompact={
        onSendCompressionCommand
          ? () => onSendCompressionCommand(getContextCompressionCommand(selectedProvider))
          : undefined
      }
      compressionDisabled={compressionDisabled}
      wrapTrigger={(trigger) => trigger}
    >
      {renderableTaskUsage && cacheHitRateLabel ? (
        <div
          className={cn(
            "mt-3 flex items-center justify-between gap-3 text-ui-sm",
            breakdownSegments.length > 0 && "border-t border-border pt-3",
          )}
        >
          <span className="text-foreground-subtle">
            {intl.formatMessage({
              id: "chat.contextUsage.cacheHitRate",
            })}
          </span>
          <span className="font-mono text-ui-sm text-foreground">{cacheHitRateLabel}</span>
        </div>
      ) : null}
    </AIContextMeter>
  );
}
