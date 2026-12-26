import React from 'react';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { useDurationTickerNow, useWaitingBlink } from '@/hooks/useDurationTicker';
import { useI18n } from '@/lib/i18n';
import type { ToolPart } from '@/lib/opencode/model';
import type { WorkStatusTurn } from './useWorkStatusTurn';
import { formatTelemetryDuration } from './telemetry';
import { getToolDescription, toolDisplayName } from '../message/parts/toolRow/toolDescriptions';
import { WorkStatusCollapsibleSection } from './WorkStatusPrimitives';
import { useReportWorkStatusPresence } from './presenceContext';

type Props = { turn: WorkStatusTurn; directory: string | null };

export function Elapsed({ start, end, live, total = false }: { start?: number; end?: number; live: boolean; total?: boolean }) {
  const { t } = useI18n();
  const now = useDurationTickerNow(live);
  const stop = live ? now : end;
  if (!start || !stop || stop < start) return null;
  const seconds = Math.floor((stop - start) / 1000);
  const value = total ? `${t('chat.workStatus.telemetry.elapsed')} ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
    : formatTelemetryDuration(stop - start);
  return <span className="shrink-0 tabular-nums text-muted-foreground">{value}</span>;
}

function CallRow({ part, directory, running }: { part: ToolPart; directory: string; running: boolean }) {
  const { t } = useI18n();
  const state = part.state;
  const live = running && (state.status === 'pending' || state.status === 'running');
  const blink = useWaitingBlink(live);
  const name = toolDisplayName(part.tool, t);
  const description = getToolDescription(part, state, directory, t);
  const label = description && description !== name ? name + ' · ' + description : name;
  const color = state.status === 'completed' ? 'bg-status-success' : state.status === 'error' ? 'bg-status-error'
    : live ? 'bg-status-info' : 'bg-muted-foreground';
  const status = state.status === 'completed' ? t('chat.todo.completed') : state.status === 'error' ? t('gitView.operation.state.failed')
    : live ? t('chat.todo.inProgress') : t('chat.todo.pending');

  return (
    <li className="typography-meta relative flex min-h-7 items-center gap-2 ps-1">
      <span className="absolute inset-s-[7px] top-[calc(50%+6px)] h-[calc(100%-12px)] w-px bg-border" />
      <span className={'size-[7px] shrink-0 rounded-full ' + color} style={{ opacity: blink ? 0.4 : 1 }} />
      <span className="min-w-0 flex-1 truncate" dir="auto" title={label}>
        <span className="sr-only">{status} </span>{label}
      </span>
      {state.status !== 'pending' && <Elapsed start={state.time?.start} end={state.status === 'running' ? undefined : state.time?.end} live={live} />}
    </li>
  );
}

export function WorkStatusToolCallsSection(props: Props) {
  const { t } = useI18n();
  const { parts, start, end, running } = props.turn;
  useReportWorkStatusPresence('toolCalls', parts.length > 0);
  if (!parts.length) return null;

  const completed = new Map<string, number>();
  let failures = 0;
  let current: ToolPart | undefined;
  for (const part of parts) {
    const status = part.state.status;
    if (status === 'error') failures++;
    if (!running && status === 'completed') {
      const name = toolDisplayName(part.tool, t);
      completed.set(name, (completed.get(name) ?? 0) + 1);
    }
    if (running && (status === 'running' || (status === 'pending' && current?.state.status !== 'running'))) current = part;
  }
  const summary = [...completed].sort((a, b) => b[1] - a[1]).map(([name, count]) => name + ' × ' + count).join(' · ');
  const rows = (items: ToolPart[]) => (
    <ol className="px-1 [&>li:last-child>span:first-child]:hidden">
      {items.map((part) => <CallRow key={part.id} part={part} directory={props.directory ?? ''} running={running} />)}
    </ol>
  );
  return (
    <WorkStatusCollapsibleSection
      id="toolCalls"
      icon="tools"
      title={t('contextSidebar.breakdown.toolCalls') + ' ' + parts.length}
      summary={<>
        {failures > 0 && <span className="me-2 text-[var(--status-error)]">{t('gitView.operation.state.failed')} {failures}</span>}
        <Elapsed total start={start} end={end} live={running} />
      </>}
      collapsedContent={current ? rows([current]) : summary ? (
        <p className="truncate px-1 py-0.5 typography-meta text-muted-foreground" title={summary}>{summary}</p>
      ) : null}
    >
      <ScrollableOverlay outerClassName="max-h-72" disableHorizontal>{rows(parts)}</ScrollableOverlay>
    </WorkStatusCollapsibleSection>
  );
}
