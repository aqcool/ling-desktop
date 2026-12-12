import { useCallback, useMemo, useRef, useState } from "react";
import {
  type ZCodeContextUsageBreakdownItem,
  type ZCodeProvider,
} from "@zcode/shared";
import { TID_CHAT_CONTEXT_USAGE_TRIGGER } from "@zcode/shared/test-ids";
import { cn } from "@/components/lib/utils.js";
import AIContextMeter from "@/components/kokonutui/ai-context-meter.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  ChatCodingPlanUsageRemainingPanel,
  hasChatCodingPlanUsageRemaining,
  type ChatCodingPlanUsageRemainingConfig,
} from "@/chat-input-toolbar/CodingPlanContextUsage.js";
import {
  ChatStartPlanBalancePanel,
  hasChatStartPlanBalance,
  type ChatStartPlanBalanceConfig,
} from "@/chat-input-toolbar/StartPlanContextBalance.js";
import { runContextPanelActionWithClose } from "@/chat-input-toolbar/contextPanelAction.js";

type ContextUsageBreakdownSource = ZCodeContextUsageBreakdownItem["source"];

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
  breakdown: readonly ZCodeContextUsageBreakdownItem[] | undefined,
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

  // ZCode Protocol 迁移后会单独补齐真实 contextUsed/contextWindow。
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

export function getContextCompressionCommand(_provider: ZCodeProvider): string {
  return "/compact";
}

// 自动/运营完成（startedAt 为空）当前生效的 used_at；手动完成不进入触发器交互。
export function ChatContextUsage({
  codingPlanUsageRemaining,
  startPlanBalance,
  taskUsage,
  selectedProvider,
  onSendCompressionCommand,
  compressionDisabled,
  intl,
  locale,
}: {
  codingPlanUsageRemaining?: ChatCodingPlanUsageRemainingConfig;
  startPlanBalance?: ChatStartPlanBalanceConfig;
  taskUsage: {
    used: number;
    size: number;
    autoCompactThresholdTokens?: number | null;
    cache?: { hitRate: number | null };
    breakdown?: ZCodeContextUsageBreakdownItem[];
  } | null;
  selectedProvider: ZCodeProvider;
  intl: ReturnType<typeof useZCodeIntl>["intl"];
  locale: string;
  onSendCompressionCommand?: (command: string) => void;
  compressionDisabled?: boolean;
}) {
  const [contextOpen, setContextOpen] = useState(false);
  const [contextAccessRefreshing, setContextAccessRefreshing] = useState(false);
  const contextAccessRefreshSeqRef = useRef(0);
  const handleContextOpenChange = useCallback(
    (open: boolean) => {
      setContextOpen(open);
      // hover 刷新入口不能只认 Coding Plan 的 onAccess：Start Plan（今日余额）与
      // Coding Plan 连接方式互斥，start plan 用户 hover 时整条刷新链路都不触发，余额只能被动等
      // 设置页/侧栏刷新。改为两段配置任一提供 onAccess 即发起本次静默 access 刷新（互斥下实际只有一个存在）。
      const accessRefresh = codingPlanUsageRemaining?.onAccess ?? startPlanBalance?.onAccess;
      if (!open || !accessRefresh) {
        return;
      }
      // silent access refresh 有缓存快照时不会把 entitlement.loading 置 true。
      // header 的刷新图标必须跟随本次 hover 触发的远端 promise，而不是只看快照 loading。
      const refreshSeq = contextAccessRefreshSeqRef.current + 1;
      contextAccessRefreshSeqRef.current = refreshSeq;
      setContextAccessRefreshing(true);
      Promise.resolve(accessRefresh()).finally(() => {
        if (contextAccessRefreshSeqRef.current === refreshSeq) {
          setContextAccessRefreshing(false);
        }
      });
    },
    [codingPlanUsageRemaining?.onAccess, startPlanBalance?.onAccess],
  );
  const renderableTaskUsage = getRenderableTaskUsage(taskUsage);
  const codingPlanUsageRemainingWithClose = useMemo<
    ChatCodingPlanUsageRemainingConfig | undefined
  >(() => {
    if (!codingPlanUsageRemaining) {
      return undefined;
    }
    const base = {
      ...codingPlanUsageRemaining,
      refreshing: contextAccessRefreshing || codingPlanUsageRemaining.refreshing === true,
    };
    if (!codingPlanUsageRemaining.onUsageClick) {
      return base;
    }

    return {
      ...base,
      onUsageClick: () =>
        runContextPanelActionWithClose({
          action: codingPlanUsageRemaining.onUsageClick,
          close: () => setContextOpen(false),
        }),
    };
  }, [codingPlanUsageRemaining, contextAccessRefreshing]);
  const startPlanBalanceWithClose = useMemo<ChatStartPlanBalanceConfig | undefined>(() => {
    if (!startPlanBalance) {
      return undefined;
    }
    return {
      ...startPlanBalance,
      // 静默 access 刷新不置 entitlement.loading，今日余额标题旁 spinner 需要跟随
      // 本次 hover 触发的 promise（contextAccessRefreshing），语义对齐 Coding Plan 段的 refreshing。
      refreshing: contextAccessRefreshing || startPlanBalance.refreshing === true,
    };
  }, [startPlanBalance, contextAccessRefreshing]);
  const hasCodingPlanUsageRemaining = codingPlanUsageRemainingWithClose
    ? hasChatCodingPlanUsageRemaining(codingPlanUsageRemainingWithClose)
    : false;
  const hasStartPlanBalance = hasChatStartPlanBalance(startPlanBalanceWithClose);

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
  if (
    (!renderableTaskUsage || !contextUsageLabel) &&
    !hasCodingPlanUsageRemaining &&
    !hasStartPlanBalance
  ) {
    return null;
  }

  const triggerLabel =
    contextUsageLabel ??
    (hasCodingPlanUsageRemaining
      ? intl.formatMessage({ id: "sidebar.usage.plan.title" })
      : intl.formatMessage({
          id: "settings.modelProvider.startPlan.balance.title",
        }));
  return (
    <AIContextMeter
      open={contextOpen}
      onOpenChange={handleContextOpenChange}
      used={renderableTaskUsage?.used ?? 0}
      limit={renderableTaskUsage?.size ?? 0}
      autoCompactThresholdTokens={renderableTaskUsage?.autoCompactThresholdTokens}
      segments={breakdownSegments.map(({ source, percent }) => ({
        id: source,
        color: BREAKDOWN_COLORS[source],
        label: intl.formatMessage({ id: BREAKDOWN_SOURCE_LABEL_ID[source] }),
        tokens: percent * (renderableTaskUsage?.used ?? 0),
      }))}
      triggerLabel={triggerLabel}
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
      {codingPlanUsageRemainingWithClose && hasCodingPlanUsageRemaining ? (
        <ChatCodingPlanUsageRemainingPanel
          config={codingPlanUsageRemainingWithClose}
          intl={intl}
          locale={locale}
          separated={Boolean(renderableTaskUsage)}
        />
      ) : null}
      {startPlanBalanceWithClose && hasStartPlanBalance ? (
        <ChatStartPlanBalancePanel
          config={startPlanBalanceWithClose}
          intl={intl}
          locale={locale}
          separated={Boolean(renderableTaskUsage || hasCodingPlanUsageRemaining)}
        />
      ) : null}
    </AIContextMeter>
  );
}
