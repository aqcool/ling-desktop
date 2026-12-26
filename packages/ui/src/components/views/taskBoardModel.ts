import type { Session } from '@/lib/opencode/model';
import { isBtwSession } from '@/lib/sessionBtwMetadata';
import { isSessionlessWorkflowAgent } from '@/lib/sessionWorkflowMetadata';

export const taskStates = ['waiting', 'running', 'failed', 'succeeded', 'interrupted', 'idle'] as const;
export type TaskState = typeof taskStates[number];

export function boardTasks(
  sessions: readonly Session[],
  active: ReadonlySet<string>,
  blocked: ReadonlySet<string>,
) {
  const rows: { session: Session; state: TaskState }[] = [];
  for (const session of sessions) {
    if (session.time.archived !== undefined || isBtwSession(session) || isSessionlessWorkflowAgent(session)) continue;
    const state = blocked.has(session.id) ? 'waiting' : active.has(session.id) ? 'running' : session.outcome ?? 'idle';
    if (session.parentID && state !== 'waiting' && state !== 'running') continue;
    rows.push({ session, state });
  }
  return rows.sort((a, b) => Math.min(2, taskStates.indexOf(a.state)) - Math.min(2, taskStates.indexOf(b.state))
    || b.session.time.updated - a.session.time.updated);
}
