import React from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useI18n } from '@/lib/i18n';
import { resolveUsageTone } from '@/lib/quota';
import { cn } from '@/lib/utils';
import { normalizeContextPanelDirectoryKey, useUIStore } from '@/stores/useUIStore';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { shownContextModes } from '@/lib/workspace/zones';
import { ContextRailTooltipDetails, ContextRing } from './ContextRailUsage';
import { useCurrentContextReading } from './useCurrentContextReading';
import { useSubagentCostRollup } from '@/components/chat/work-status/useSubagentCostRollup';
import { formatCost } from '@/components/chat/work-status/subagentCost';

const UNKNOWN_PERCENT = '—';

const TONE_COLOR = {
  safe: 'var(--muted-foreground)',
  warn: 'var(--status-warning)',
  critical: 'var(--status-error)',
} as const;

const HeaderContextCost: React.FC<{ sessionId: string }> = ({ sessionId }) => {
  const { totalCost } = useSubagentCostRollup(sessionId);
  if (totalCost === null || !Number.isFinite(totalCost) || totalCost <= 0) return null;

  return (
    <span className="text-muted-foreground">
      {` · ${formatCost(totalCost)}`}
    </span>
  );
};

const HeaderContextUsageComponent: React.FC<{ buttonClassName: string; miniChat?: boolean }> = ({ buttonClassName, miniChat = false }) => {
  const { t } = useI18n();
  const usageId = React.useId();
  const { sessionId, fill, limit, output } = useCurrentContextReading();
  const effectiveDirectory = useEffectiveDirectory();
  const directoryKey = !miniChat && effectiveDirectory ? normalizeContextPanelDirectoryKey(effectiveDirectory) : '';
  const openContextSurface = useUIStore((state) => state.openContextSurface);
  const contextShown = useUIStore((state) => directoryKey !== ''
    && shownContextModes(state.contextPanelByDirectory[directoryKey], state.contextSurfaceZones).has('context'));
  const cardShowsContext = useUIStore((state) => !miniChat && state.workStatusPanelVisible
    && !state.workStatusHiddenSections.includes('session'));

  if (!sessionId || !fill || cardShowsContext) {
    return null;
  }

  const percent = fill.state === 'measured' ? (fill.totalTokens / limit) * 100 : null;
  const arcColor = percent === null ? undefined : TONE_COLOR[resolveUsageTone(Math.round(percent))];
  const Trigger = miniChat ? 'span' : 'button';

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Trigger
          type={miniChat ? undefined : 'button'}
          role={miniChat ? 'img' : undefined}
          tabIndex={miniChat ? 0 : undefined}
          onClick={directoryKey ? () => openContextSurface(directoryKey, 'context') : undefined}
          aria-label={t('contextUsage.aria.label')}
          aria-describedby={usageId}
          aria-pressed={miniChat ? undefined : contextShown}
          className={cn(buttonClassName, !miniChat && 'cursor-pointer', contextShown && 'text-foreground')}
        >
          <ContextRing percent={percent ?? 0} arcColor={arcColor} className="size-4" />
          <span id={usageId} dir="ltr" className="sr-only">
            {percent === null ? UNKNOWN_PERCENT : `${Math.min(percent, 999).toFixed(1)}%`}
            <HeaderContextCost sessionId={sessionId} />
          </span>
        </Trigger>
      </TooltipTrigger>
      <TooltipContent side="top">
        <div className="flex flex-col gap-0.5">
          {miniChat || contextShown ? null : <span>{t('chat.workStatus.action.openContext')}</span>}
          <ContextRailTooltipDetails showCostBreakdown outputLimit={miniChat ? output : undefined} />
        </div>
      </TooltipContent>
    </Tooltip>
  );
};

export const HeaderContextUsage = React.memo(HeaderContextUsageComponent);
