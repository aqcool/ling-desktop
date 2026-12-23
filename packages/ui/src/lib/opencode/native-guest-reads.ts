import {
  GUEST_SHELLS_MAX,
  type GuestRunningShell,
  type GuestEndedShell,
  GUEST_KNOWLEDGE_LIST_MAX,
  type GuestWorkspaceQuery,
  type GuestWorkspaceSnapshot,
  type GuestKnowledgeListRequest,
  type GuestKnowledgeSnapshot,
} from '@ling/sdk';
import { z } from 'zod';
import { createProjectIdFromPath } from '../projectId';
import type { NativeHost, HostSession } from './native-host';

export function requireFrameProject(directory: string, projectId?: string) {
  if (projectId !== undefined && createProjectIdFromPath(directory) !== projectId) throw new Error('Different project');
}

export async function guestWorkspace(
  api: NativeHost,
  directory: string,
  guestId: string,
  query: GuestWorkspaceQuery,
  signal: AbortSignal
): Promise<GuestWorkspaceSnapshot> {
  const projectId = createProjectIdFromPath(directory);
  if (query.kind === 'projects')
    return {
      kind: 'projects',
      state: 'ready',
      projects: [{ id: projectId, directory, name: directory.split(/[\\/]/).pop() || directory }],
    };
  requireFrameProject(directory, query.projectId);
  if (query.kind === 'worktrees') {
    const rows = await api.guestWorktrees(directory, signal);
    return { kind: 'worktrees', projectId, state: 'ready', worktrees: rows };
  }
  const records = new Map<string, HostSession>();
  for (const archived of [false, true]) {
    const seen = new Set<string>();
    let next: string | undefined;
    do {
      if (next && seen.has(next)) throw new Error('Repeated cursor');
      if (next) seen.add(next);
      const page = await api.list(signal, next, archived);
      for (const row of page.items) if (row.directory === directory) records.set(row.id, row);
      next = page.next;
    } while (next);
  }
  const activity = await api.activity(signal);
  const active = new Set(activity.items.map((row) => row.id));
  const state = activity.complete ? 'ready' : 'error';
  return {
    kind: 'sessions',
    projectId,
    state,
    coverage: [{ directory, state }],
    sessions: Array.from(records.values(), (row) => {
      if (row.time.created === undefined || row.time.updated === undefined) throw new Error('Incomplete session');
      const idle = activity.complete && !active.has(row.id);
      return {
        id: row.id,
        title: row.title || row.id,
        projectId,
        directory,
        ...(row.agent ? { agent: row.agent } : {}),
        parentId: row.parentID ?? null,
        createdAt: row.time.created,
        updatedAt: row.time.updated,
        archivedAt: row.time.archived ?? null,
        worktree: null,
        activity: idle ? 'idle' : active.has(row.id) && !activity.pending.has(row.id) ? 'running' : 'unknown',
        outcome: idle && row.outcome === 'succeeded' ? 'completed' : idle && row.outcome === 'failed' ? 'failed' : null,
        inWork: row.links?.work?.state === 'open',
        items:
          row.links?.linked_issues?.flatMap((link) =>
            link?.providerId === guestId
              ? [{ id: link.identifier, ...(link.data === undefined ? {} : { data: link.data }) }]
              : []
          ) ?? [],
      };
    }),
  };
}

const knowledgeSchema = z.object({
  sharedPlansError: z.unknown().optional(),
  plans: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      source: z.enum(['personal', 'shared']).default('personal'),
      createdAt: z.number(),
      progress: z.object({ done: z.number(), total: z.number() }).nullish(),
      session: z.object({ sessionId: z.string() }).nullish(),
    })
  ),
  todos: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      completed: z.boolean(),
      createdAt: z.number(),
      planId: z.string().nullish(),
      dependsOn: z.array(z.string()).default([]),
    })
  ),
});
export async function guestKnowledge(
  api: Pick<NativeHost, 'guestKnowledge'>,
  directory: string,
  query: GuestKnowledgeListRequest,
  signal: AbortSignal
): Promise<GuestKnowledgeSnapshot> {
  requireFrameProject(directory, query.projectId);
  const data = knowledgeSchema.parse(await api.guestKnowledge(directory, signal));
  const { plansOffset = 0, todosOffset = 0 } = query;
  const plans = data.plans.slice(plansOffset, plansOffset + GUEST_KNOWLEDGE_LIST_MAX);
  const todos = data.todos.slice(todosOffset, todosOffset + GUEST_KNOWLEDGE_LIST_MAX);
  return {
    kind: 'knowledge',
    projectId: query.projectId,
    state: 'ready',
    plansTotal: data.plans.length,
    todosTotal: data.todos.length,
    complete: !data.sharedPlansError && plans.length === data.plans.length && todos.length === data.todos.length,
    plans: plans.map(({ session, progress, ...plan }) => ({
      ...plan,
      progress: progress ?? null,
      sessionId: session?.sessionId ?? null,
    })),
    todos: todos.map((todo) => ({ ...todo, planId: todo.planId ?? null })),
  };
}

export async function guestPlan(
  api: Pick<NativeHost, 'guestKnowledge'>,
  directory: string,
  projectId: string,
  planId: string,
  signal: AbortSignal
) {
  requireFrameProject(directory, projectId);
  if (!planId || planId === '.' || planId === '..' || /[\\/\0]/.test(planId)) throw new Error('Invalid plan');
  return z
    .object({ id: z.literal(planId), title: z.string(), body: z.string() })
    .parse(await api.guestKnowledge(directory, signal, planId));
}

export function guestShellHistory() {
  const previous = new Map<string, GuestRunningShell>();
  const history = new Map<string, GuestEndedShell>();
  function remember(shell: GuestEndedShell) {
    history.set(shell.id, shell);
    if (history.size > GUEST_SHELLS_MAX) {
      const first = history.keys().next();
      if (!first.done) history.delete(first.value);
    }
  }
  return {
    stopped(id: string) {
      const shell = previous.get(id);
      if (shell) remember({ ...shell, status: 'stopped', endedAt: Date.now() });
      previous.delete(id);
    },
    snapshot(rows: { shells: GuestRunningShell[]; ended: GuestEndedShell[] }, sessionID?: string) {
      const running = new Set(rows.shells.map((row) => row.id));
      for (const shell of rows.ended) if (!running.has(shell.id)) remember(shell);
      for (const shell of previous.values()) {
        if (!running.has(shell.id) && !history.has(shell.id))
          remember({ ...shell, status: 'unknown', endedAt: Date.now() });
      }
      previous.clear();
      for (const shell of rows.shells) {
        previous.set(shell.id, shell);
        history.delete(shell.id);
      }
      const matches = (row: GuestRunningShell) => !sessionID || row.sessionID === sessionID;
      const shells = rows.shells
        .filter(matches)
        .sort((a, b) => a.startedAt - b.startedAt)
        .slice(0, GUEST_SHELLS_MAX);
      const ended = [...history.values()].filter(matches).sort((a, b) => a.endedAt - b.endedAt);
      return { shells, ended };
    },
  };
}
