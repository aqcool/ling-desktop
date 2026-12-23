import React from 'react';
import { directionSchema, historySchema, overviewSchema } from '@/lib/opencode/team-schemas';
export type { LeadStats, LeadDirection, DirectionPreview } from '@/lib/opencode/team-schemas';
import { z } from 'zod';
import { useI18n, type Locale } from '@/lib/i18n';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { useLeadOverviewSync, useSelectedDirection } from '@/hooks/useLeadOverview';
import { retainSummary, summaryDeadline } from './leadPresentation';

type Props = { sessionId: string; directory: string; digestAt?: number; sent: number; agents: boolean };

type Overview = z.infer<typeof overviewSchema>;

async function read<T>(schema: z.ZodType<T>, sessionId: string, directory: string, action: 'lead.overview' | 'lead.refreshOverview' | 'lead.strategy', signal: AbortSignal, input?: { before: number } | { directionId: string } | { locale: Locale; enabled?: boolean }) {
  const response = await runtimeFetch('/api/ling/control', {
    method: 'POST', signal, directory, headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action, input: { sessionId, compact: true, ...input } }),
  });
  if (!response.ok) throw new Error(`Overview: ${response.status}`);
  return schema.parse(await response.json());
}

async function readOverview(sessionId: string, directory: string, action: 'lead.overview' | 'lead.refreshOverview' | 'lead.strategy', signal: AbortSignal, locale: Locale, input?: { enabled: boolean }) {
  const data = await read(overviewSchema, sessionId, directory, action, signal, { locale, ...input });
  if (data.sessionId !== sessionId) throw new Error('Unexpected lead');
  return data;
}

async function loadDirection(sessionId: string, directory: string, id: string, signal: AbortSignal) {
  const { direction } = await read(z.object({ direction: directionSchema.nullable() }), sessionId, directory, 'lead.overview', signal, { directionId: id });
  if (direction?.id !== id) throw new Error('Missing direction');
  return direction;
}

export function useDirection(sessionId: string, directory: string, id: string | undefined, snapshot: Overview | undefined) {
  const load = React.useCallback((leadId: string, directionId: string, signal: AbortSignal) =>
    loadDirection(leadId, directory, directionId, signal), [directory]);
  return useSelectedDirection(sessionId, id, snapshot?.directions, load);
}

export function useOverview({ sessionId, directory, digestAt, sent, agents }: Props) {
  const { locale } = useI18n();
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [data, setData] = React.useState<Overview>();
  const [busy, setBusy] = React.useState<'read' | 'refresh' | 'strategy' | 'older' | null>('read');
  const [failed, setFailed] = React.useState(false);
  const [deadline, setDeadline] = React.useState<number | null>(null);
  const request = React.useRef<AbortController | null>(null);
  const explicit = React.useRef<Promise<void> | null>(null);
  const generation = React.useRef(0);
  const refresh = React.useRef<{ controller: AbortController; result: Promise<Overview> } | null>(null);
  const stopRefresh = React.useCallback(() => {
    refresh.current?.controller.abort();
    refresh.current = null;
  }, []);
  const execute = React.useCallback(async (input?: { enabled: boolean } | { before: number }) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    const older = input && 'before' in input;
    const strategy = input && 'enabled' in input;
    let refreshing = false;
    setBusy(older ? 'older' : strategy ? 'strategy' : 'read');
    setFailed(false);
    try {
      if (older) {
        const page = await read(historySchema, sessionId, directory, 'lead.overview', signal, input);
        if (signal.aborted) return;
        setData((previous) => previous && ({ ...previous, decisions: [...previous.decisions, ...page.decisions], nextBefore: page.nextBefore }));
        return;
      }
      const page = await readOverview(sessionId, directory, strategy ? 'lead.strategy' : 'lead.overview', signal, locale, input);
      if (signal.aborted) return;
      const publish = (response: Overview) => setData((previous) => {
        const next = retainSummary(previous, response);
        if (!previous || previous.sessionId !== next.sessionId || !next.nextBefore || previous.decisions.length <= next.decisions.length) return next;
        const index = previous.decisions.findIndex(({ id }) => id === next.decisions.at(-1)?.id);
        if (index === -1) return next;
        const replaced = new Map(next.decisions.map((item) => [item.supersedes, item.id]));
        const earlier = previous.decisions.slice(index + 1).map((item) =>
          replaced.has(item.id) ? { ...item, supersededBy: replaced.get(item.id) } : item);
        return { ...next, decisions: [...next.decisions, ...earlier], nextBefore: previous.nextBefore };
      });
      publish(page);
      const { running, needed } = page.refresh;
      const waitUntil = summaryDeadline(page, Date.now());
      setDeadline(waitUntil);
      if (agents || document.hidden || !(running || (!page.stale && needed && waitUntil === null))) return;
      setBusy('refresh');
      if (!refresh.current) {
        const controller = new AbortController();
        const result = readOverview(sessionId, directory, 'lead.refreshOverview', controller.signal, locale).finally(() => {
          if (refresh.current?.controller === controller) refresh.current = null;
        });
        refresh.current = { controller, result };
      }
      refreshing = true;
      void refresh.current.result.then(updated => {
        if (signal.aborted) return;
        publish(updated);
        setDeadline(summaryDeadline(updated, Date.now()));
      }).catch(() => {
        if (!signal.aborted) setFailed(true);
      }).finally(() => {
        if (!signal.aborted) setBusy(null);
      });
    } catch {
      if (!signal.aborted) {
        setFailed(true);
        const now = Date.now();
        if (!older) setDeadline((previous) => previous && previous > now ? previous : null);
      }
    } finally {
      if (!signal.aborted && !refreshing) setBusy(null);
    }
  }, [sessionId, directory, agents, locale]);
  const run = React.useCallback(async (input?: { enabled: boolean } | { before: number }) => {
    if (input) {
      const task = execute(input);
      explicit.current = task;
      try { await task; } finally { if (explicit.current === task) explicit.current = null; }
    } else {
      const epoch = generation.current;
      while (explicit.current) await explicit.current;
      if (!document.hidden && epoch === generation.current) await execute();
    }
  }, [execute]);
  const abort = React.useCallback(() => {
    generation.current++;
    request.current?.abort();
    request.current = null;
  }, []);
  const reload = useLeadOverviewSync({ sessionId, directory, digestAt, sent, deadline: agents || busy ? null : deadline, active: !agents || settingsOpen }, run, abort, stopRefresh);
  return { data, busy, failed, reload, run, settingsOpen, setSettingsOpen };
}

export type OverviewState = ReturnType<typeof useOverview>;
