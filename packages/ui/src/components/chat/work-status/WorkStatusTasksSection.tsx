import React from 'react';

import { useSessionBlockingRequests, useSessionMessagesSelector, useSessionStatus, useSyncDirectory } from '@/sync/sync-context';
import { useSessionTurnActivity } from '@/sync/global-session-status';
import { todoWriteItems } from '@/lib/opencode/tools';
import type { WorkStatusTurn } from './useWorkStatusTurn';
import { Elapsed } from './WorkStatusToolCallsSection';
import { getLastConversationMessage } from '@/lib/opencode/model';
import { createParsedStatus, toolBucket } from '@/hooks/useAssistantStatus';
import { ActivityOrb, type OrbPhase } from '@/components/activity/ActivityOrb';
import { useActivityVisuals } from '@/stores/useActivityVisuals';
import { Icon } from '@/components/icon/Icon';
import { useI18n } from '@/lib/i18n';
import { useSessionTodos, type SessionTodo } from '@/stores/useSessionTodosStore';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { TODO_STATUS_ICON } from '../todoStatus';
import { WorkStatusCollapsibleSection, WorkStatusRow } from './WorkStatusPrimitives';
import { useReportWorkStatusPresence } from './presenceContext';

type Props = {
  sessionId: string | null;
  directory: string | null;
  turn: WorkStatusTurn;
  showElapsed: boolean;
};

const TaskRow: React.FC<{ todo: SessionTodo; paused: boolean }> = ({ todo, paused }) => {
  const done = todo.status === 'completed';
  const icon = TODO_STATUS_ICON[todo.status];
  return (
    <WorkStatusRow
      leading={(
        <span className="flex size-[0.8125rem] shrink-0 items-center justify-center">
          <Icon name={paused ? 'pause' : icon.name} className="size-3" style={!paused && icon.color ? { color: icon.color } : undefined} />
        </span>
      )}
      muted={done}
      label={todo.content}
      labelDir="auto"
      tooltip={todo.content}
    />
  );
};

function useProgressPhase(sessionId: string | null, directory: string | null) {
  const id = sessionId ?? '';
  const fallback = useSyncDirectory();
  const folder = directory ?? fallback;
  const running = useSessionTurnActivity(id);
  const status = useSessionStatus(id, folder);
  const scopes = React.useMemo(() => id && folder ? [{ directory: folder, sessionIDs: [id] }] : [], [folder, id]);
  const { hasPermission, hasForm } = useSessionBlockingRequests(scopes);
  const busy = status?.type === 'busy' || running === 'running';
  const phase = useSessionMessagesSelector<OrbPhase>(busy ? id : '', folder, (messages, state) => {
    const last = getLastConversationMessage(messages);
    if (last?.role !== 'assistant' || last.time.completed) return 'thinking';
    const { activePartType, activeToolName } = createParsedStatus(state.part[last.id] ?? [], last.id);
    if (activePartType === 'text') return 'composing';
    if (!activeToolName) return 'thinking';
    const bucket = toolBucket(activeToolName);
    if (bucket === 'delegate') return 'delegate';
    if (bucket === 'search' || bucket === 'lookup' || bucket === 'read') return 'search';
    return 'working';
  }, Object.is, true);
  if (hasPermission) return 'waitingPermission';
  if (hasForm) return 'waitingAnswer';
  if (status?.type === 'retry') return 'retry';
  if (busy) return phase;
  if (running === 'subagent' || running === 'workflow') return 'delegate';
  return running ? 'working' : null;
}

function TaskProgress({ percent, running, label }: { percent: number; running: boolean; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={percent}
      className="relative mx-1 mb-2 h-3 rounded-full bg-foreground/[0.05]">
      <div className="absolute inset-y-0 start-0 rounded-full bg-current/15 motion-safe:transition-[width] motion-safe:duration-300"
        style={{ width: percent + '%' }}>
        {running && percent < 100 && (
          <span className="absolute top-1/2 -end-1 -mt-1 size-2 rounded-full bg-current">
            <span className="absolute inset-0 rounded-full bg-current opacity-50 motion-safe:animate-ping" />
          </span>
        )}
      </div>
      <div className="absolute inset-0 flex items-center justify-around" aria-hidden>
        {Array.from({ length: 20 }, (_, i) => (
          <span key={i} className={'size-0.5 rounded-full bg-current ' + ((i + 0.5) * 5 <= percent ? 'opacity-75' : 'opacity-25')} />
        ))}
      </div>
    </div>
  );
}

export const WorkStatusTasksSection: React.FC<Props> = ({ sessionId, directory, turn, showElapsed }) => {
  const { t } = useI18n();
  const todos = useSessionTodos(sessionId);
  const phase = useProgressPhase(sessionId, directory);
  const showOrb = useActivityVisuals((s) => s.orb);
  const visibleTodos = React.useMemo(() => {
    const items = turn.write ? todoWriteItems(turn.write.state.input) ?? todos : turn.start ? [] : todos;
    return items.filter((todo) => todo.status !== 'cancelled');
  }, [todos, turn.write, turn.start]);

  const total = visibleTodos.length;
  const outcome = phase || turn.running ? undefined : turn.outcome;
  const visible = Boolean(sessionId && (total || phase || outcome));
  useReportWorkStatusPresence('tasks', visible);
  if (!visible) return null;

  const doneCount = visibleTodos.filter((todo) => todo.status === 'completed').length;
  const activeTodo = visibleTodos.find((todo) => todo.status === 'in_progress');
  const waiting = phase === 'waitingPermission' || phase === 'waitingAnswer';
  const incomplete = doneCount < total;
  const percent = total ? Math.round(doneCount / total * 100) : 0;
  const label = phase
    ? waiting || phase === 'retry' ? t(`chat.agentStatus.${phase}`) : t(`activityVisuals.${phase}`)
    : outcome === 'failed' ? t('chat.workflow.state.failed')
    : outcome === 'interrupted' ? t('chat.workflow.state.stopped')
    : !incomplete ? t('chat.todo.completed')
    : outcome === 'succeeded' ? t('usageStats.tools.unfinished') : t('chat.todo.pending');
  const tone = outcome === 'failed' ? 'text-status-error' : waiting || phase === 'retry' ? 'text-status-warning' : '';
  const elapsed = showElapsed ? <Elapsed total start={turn.start} end={turn.end} live={turn.running} /> : undefined;

  return (
    <WorkStatusCollapsibleSection
      id="tasks"
      title={t('activityVisuals.tasks')}
      icon="list-check-2"
      summary={total ? `${doneCount}/${total}` : elapsed}
      defaultExpanded
      collapsedContent={phase && activeTodo ? <TaskRow todo={activeTodo} paused={false} /> : <WorkStatusRow label={label} />}
    >
      <div className={tone}>
        <div className="mx-1 my-2 flex min-w-0 items-center gap-3">
          {phase && showOrb ? (
            <ActivityOrb phase={waiting ? 'waiting' : phase === 'retry' ? 'delegate' : phase} />
          ) : outcome ? (
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-dotted border-current/40">
              <Icon name={outcome === 'failed' ? 'error-warning' : outcome === 'interrupted' ? 'stop' : incomplete ? 'pause' : 'check'} className="size-5" />
            </span>
          ) : null}
          <span className="min-w-0 flex-1 font-medium">{label}</span>
          {total > 0 && elapsed}
          {total > 0 && <span className="text-muted-foreground tabular-nums">{percent}%</span>}
        </div>
        {total > 0 && <TaskProgress label={t('activityVisuals.tasks')} percent={percent} running={Boolean(phase) && !waiting} />}
      </div>
      {total > 0 && <ScrollableOverlay outerClassName="max-h-72" disableHorizontal>
        {visibleTodos.map((todo, index) => (
          <TaskRow key={`${index}-${todo.content}`} todo={todo} paused={!phase && todo.status === 'in_progress'} />
        ))}
      </ScrollableOverlay>}
    </WorkStatusCollapsibleSection>
  );
};
