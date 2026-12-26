import React from 'react';
import { SessionActivityDuration } from '@/components/session/SessionActivityDuration';
import { SessionSearchInput } from '@/components/session/SessionSearchInput';
import { useSidebarLiveFacts } from '@/components/session/sidebar/sections/useSidebarLiveFacts';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { opencodeClient } from '@/lib/opencode/client';
import { resolveProjectForSessionDirectory } from '@/lib/projectResolution';
import { captureRuntimeInstance } from '@/lib/runtime-switch';
import { cn, formatDirectoryName } from '@/lib/utils';
import { openBoardTask } from './taskBoardActions';
import { resolveGlobalSessionDirectory, useGlobalSessionsStore } from '@/stores/useGlobalSessionsStore';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { useGlobalSessionStatusStore } from '@/sync/global-session-status';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { boardTasks, taskStates, type TaskState } from './taskBoardModel';

const PAGE_SIZE = 50;
const colors = {
  waiting: 'text-[var(--status-warning)]',
  running: 'text-[var(--status-info)]',
  failed: 'text-[var(--status-error)]',
  succeeded: 'text-[var(--status-success)]',
  interrupted: 'text-muted-foreground',
  idle: 'text-muted-foreground',
};

function StopTask({ id, directory }: { id: string; directory: string }) {
  const { t } = useI18n();
  const [phase, setPhase] = React.useState<'idle' | 'confirm' | 'pending' | 'failed'>('idle');
  const stop = async () => {
    if (!useGlobalSessionStatusStore.getState().activeSessionIds.has(id)) return;
    const current = captureRuntimeInstance();
    setPhase('pending');
    const ok = await opencodeClient.abortSession(id, directory).catch(() => false);
    if (current()) setPhase(ok ? 'idle' : 'failed');
  };
  if (phase === 'confirm') return <>
    <Button size="xs" variant="ghost" onClick={() => setPhase('idle')}>{t('sessions.sidebar.dialogs.cancel')}</Button>
    <Button size="xs" variant="destructive" onClick={stop}>{t('gitView.history.actions.confirmButton')}</Button>
  </>;
  return <>
    {phase === 'failed' && <span role="alert" className="text-[var(--status-error)]">{t('taskBoard.stopFailed')}</span>}
    <Button size="xs" variant="ghost" disabled={phase === 'pending'} onClick={() => setPhase('confirm')}>
      {t('chat.backgroundShells.stop')}
    </Button>
  </>;
}

export function TaskBoard() {
  const { t } = useI18n();
  const sessions = useGlobalSessionsStore((state) => state.activeSessions);
  const status = useGlobalSessionsStore((state) => state.status);
  const loaded = useGlobalSessionsStore((state) => state.hasLoaded);
  const projects = useProjectsStore((state) => state.projects);
  const worktrees = useSessionUIStore((state) => state.availableWorktreesByProject);
  const busy = useGlobalSessionStatusStore((state) => state.activeSessionIds);
  const { activeIds, blockingIds } = useSidebarLiveFacts(true);
  const [filter, setFilter] = React.useState<TaskState | null>(null);
  const [limit, setLimit] = React.useState(PAGE_SIZE);
  const [query, setQuery] = React.useState('');
  const labels = {
    waiting: t('taskBoard.waiting'), running: t('sessions.scheduledTasks.dialog.status.running'),
    failed: t('multirun.overview.status.failed'), succeeded: t('gitView.hydration.status.succeeded'),
    interrupted: t('multirun.overview.status.stopped'), idle: t('sessions.scheduledTasks.dialog.status.idle'),
  };
  const rows = React.useMemo(() => {
    const names = new Map<string, string>();
    return boardTasks(sessions, activeIds, blockingIds).map(({ session, state }) => {
      const directory = resolveGlobalSessionDirectory(session);
      let name = names.get(directory ?? '');
      if (!name) {
        const project = resolveProjectForSessionDirectory(projects, worktrees, directory);
        name = project?.label || formatDirectoryName(project?.path ?? directory) || '—';
        names.set(directory ?? '', name);
      }
      return { session, state, directory, name };
    });
  }, [sessions, activeIds, blockingIds, projects, worktrees]);
  const search = query.trim().toLowerCase();
  const matches = rows.filter(({ session, directory, name }) => !search
    || [name, session.title, directory, session.model?.id].some((value) => value?.toLowerCase().includes(search)));
  const visible = filter ? matches.filter((row) => row.state === filter) : matches;
  const waiting = !loaded && status !== 'error';
  return (
    <div className="@container mx-auto flex h-full max-w-6xl flex-col gap-3 px-4 pt-4 typography-ui-label">
      <div className="flex flex-wrap items-center gap-1">
        <div className="me-2 w-64 max-w-full">
          <SessionSearchInput value={query} onSearch={(value) => { setQuery(value); setLimit(PAGE_SIZE); }}
            placeholder={t('sessions.sidebar.header.actions.searchSessions')} clearLabel={t('sessions.sidebar.header.search.clear')} />
        </div>
        {[null, ...taskStates].map((state) => {
          const count = state ? matches.filter((row) => row.state === state).length : matches.length;
          if (!count && state && state !== filter) return null;
          return <Button key={state ?? 'all'} size="sm" variant={state === filter ? 'secondary' : 'ghost'}
            aria-pressed={state === filter} onClick={() => { setFilter(state); setLimit(PAGE_SIZE); }}>
            {state ? labels[state] : t('chat.modelControls.modeValue.all')}
            <span className={state ? colors[state] : 'text-muted-foreground'}>{count}</span>
          </Button>;
        })}
      </div>
      {status === 'error' && <div role="alert">
        {t('sessions.sidebar.group.empty.loadFailed')}
        <Button variant="ghost" size="sm" onClick={() => void useGlobalSessionsStore.getState().loadSessions()}>
          {t('sessions.sidebar.group.empty.retry')}
        </Button>
      </div>}
      {visible.length === 0 && status !== 'error' && <p className="my-auto text-center text-muted-foreground">
        {waiting ? t('sessions.sidebar.group.empty.loadingSessions') : rows.length ? t('sessions.sidebar.empty.noMatches.title') : t('sessions.sidebar.empty.noSessions.title')}
      </p>}
      {visible.length > 0 && <ScrollableOverlay outerClassName="min-h-0 flex-1">
        <table className="block w-full text-start @min-[46rem]:table">
          <thead className="sticky top-0 z-10 hidden bg-background text-muted-foreground @min-[46rem]:table-header-group">
            <tr>{[t('chat.workStatus.section.project'), t('taskBoard.task'), t('chat.modelControls.model'), t('gitView.pr.checks.statusLabel'), t('memoryDebugPanel.requests.duration'), ''].map((label) =>
              <th key={label} className="px-2 py-2 text-start font-normal">{label}</th>)}</tr>
          </thead>
          <tbody className="block @min-[46rem]:table-row-group">{visible.slice(0, limit).map(({ session, state, name, directory }) => {
            const open = (changes: boolean) => openBoardTask(session.id, directory, state === 'waiting', changes);
            return <tr key={session.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-y-1 border-t border-border/60 py-2 hover:bg-interactive-hover/50 @min-[46rem]:table-row">
              <td className="col-start-1 row-start-2 truncate px-2 typography-meta text-muted-foreground @min-[46rem]:max-w-40 @min-[46rem]:py-3" title={directory ?? name}>{name}</td>
              <td className="col-start-1 row-start-1 min-w-0 px-2 @min-[46rem]:max-w-64">
                <button className="block w-full truncate text-start font-medium hover:underline" title={session.title} onClick={() => open(false)}>
                  {session.title || t('sessions.sidebar.session.untitled')}
                </button>
              </td>
              <td className="col-start-1 row-start-3 truncate px-2 typography-meta text-muted-foreground @min-[46rem]:max-w-36" title={session.model?.id}>{session.model?.id ?? '—'}</td>
              <td className={cn('col-start-2 row-start-1 whitespace-nowrap px-2 text-end @min-[46rem]:text-start', colors[state])}>
                {state === 'waiting' ? <button className="underline underline-offset-2" onClick={() => open(false)}>{labels[state]}</button> : labels[state]}
              </td>
              <td className="col-start-2 row-start-2 whitespace-nowrap px-2 text-end empty:after:content-['—'] @min-[46rem]:text-start">
                <SessionActivityDuration sessionId={session.id} running={activeIds.has(session.id)} className="text-muted-foreground" />
              </td>
              <td className="col-start-2 row-start-3 px-1">
                <div className="flex flex-wrap items-center justify-end gap-1">
                  {directory && <Button variant="ghost" size="xs" onClick={() => open(true)}>{t('taskBoard.changes')}</Button>}
                  {directory && busy.has(session.id) && <StopTask id={session.id} directory={directory} />}
                </div>
              </td>
            </tr>;
          })}</tbody>
        </table>
        {visible.length > limit && <Button className="my-2 w-full" variant="ghost" onClick={() => setLimit(limit + PAGE_SIZE)}>
          {t('sessions.sidebar.group.showMore')}
        </Button>}
      </ScrollableOverlay>}
    </div>
  );
}
