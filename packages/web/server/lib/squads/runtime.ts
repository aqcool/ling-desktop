import { z } from 'zod';
import { LingControlError } from '../ling-control/error.js';
import { WORKFLOW_PARKED } from '../workflows/agent-session.js';
import type { DeliveredTurn, SyntheticMessage, WorkflowAgentSessions } from '../workflows/contracts.js';
import { agentTurnKey, createWorkflowAgentRouter, type MachineAgentPort } from '../workflows/machine-agents.js';
import { createInput, knowledgeInput, type Attempt, type Item, type Squad, type Usage } from './contracts.js';
import { claim, create, heldResources, mutate, projection, remember, settle } from './queue.js';
import { squadStatus, type UsageOf } from './status.js';
import { createSquadStore, type SquadPlan } from './store.js';

interface Options {
  dataDir: string;
  local: WorkflowAgentSessions;
  machines: () => MachineAgentPort | null;
  postSynthetic: (session: string, body: SyntheticMessage) => Promise<void>;
  enabled: () => Promise<boolean>;
  changed: (owner: string, squad: ReturnType<typeof projection>) => void;
  ownerDirectory: (session: string) => Promise<string>;
  usageOf?: UsageOf | undefined;
}

const USAGE_TIMEOUT_MS = 15_000;
const reason = (cause: unknown) => cause instanceof Error ? cause.message : 'Squad operation failed';
function elsewhere(squad: { pid?: number | undefined }) {
  if (!squad.pid || squad.pid === process.pid) return false;
  try {
    process.kill(squad.pid, 0);
    return true;
  } catch (error) {
    return !z.object({ code: z.literal('ESRCH') }).safeParse(error).success;
  }
}

export function createSquadRuntime(options: Options) {
  const store = createSquadStore(options.dataDir);
  const agents = createWorkflowAgentRouter(options);
  const live = new Map<string, AbortController>();
  const delivering = new Set<string>();
  let closed = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const list = store.owned;
  function later() {
    if (retry || closed) return;
    retry = setTimeout(() => { retry = undefined; wake(); }, 10000);
    retry.unref?.();
  }

  function update(id: string, change: (squad: Squad) => boolean) {
    if (closed) return false;
    const owner = store.transaction(save => {
      const squad = store.get(id);
      if (!squad || !change(squad)) return;
      save(squad);
      return { id: squad.owner, summary: projection(squad) };
    });
    if (owner) options.changed(owner.id, owner.summary);
    return Boolean(owner);
  }

  async function deliver(squad: Squad, note: Squad['outbox'][number]) {
    if (delivering.has(note.id)) return;
    delivering.add(note.id);
    try {
      try {
        await options.postSynthetic(squad.owner, {
          id: note.id, description: 'Squad', text: note.text, delivery: 'steer', resume: true,
          metadata: { source: 'ling-squad', squadId: squad.squadId, kind: note.kind },
        });
      } catch (error) {
        if (!z.object({ status: z.union([z.literal(409), z.literal(404)]) }).safeParse(error).success) throw error;
      }
      update(squad.squadId, current => {
        current.outbox = current.outbox.filter(n => n.id !== note.id);
        return true;
      });
    } catch {
      later();
    } finally {
      delivering.delete(note.id);
    }
  }

  function run(squad: Squad, item: Item, attempt: Attempt) {
    const { fence, profile, prompt } = attempt;
    const { squadId, owner, directory } = squad;
    const controller = new AbortController();
    const { signal } = controller;
    live.set(fence, controller);
    const current = (state: Squad) => state.tasks.find(t => t.attempt?.fence === fence);
    const checkpoint = (patch: Partial<Attempt>) => {
      if (!update(squadId, state => {
        const task = current(state);
        if (!task?.attempt) return false;
        Object.assign(task.attempt, patch);
        return true;
      })) throw new Error('Claim no longer active');
      Object.assign(attempt, patch);
    };
    const complete = (text: string, error?: string) => update(squadId, state => {
      const task = current(state);
      if (!task) return false;
      const delivered = task.attempt?.delivered;
      settle(state, task, text, error, delivered ? delivered.usage : usage);
      return true;
    });
    let usage: Usage | null = null;
    const readSpend = async () => {
      const { sessionId, placed } = attempt;
      const state = store.get(squadId);
      if (!sessionId || !state || current(state)?.attempt?.delivered) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<null>(resolve => { timer = setTimeout(resolve, USAGE_TIMEOUT_MS, null); });
      const read = agents.readUsage({ directory: placed?.directory ?? directory, sessionId }).catch(() => null);
      usage = (await Promise.race([read, timeout]))?.usage ?? null;
      clearTimeout(timer);
    };
    const execute = async () => {
      if (squad.state === 'stopping' && !attempt.sessionId && !attempt.placed) throw new Error('Stopped before dispatch');
      const common = {
        runId: squadId, agentKey: item.key, requestId: fence, signal,
        readDelivered(sessionId: string, idle: string | null) {
          const state = store.get(squadId);
          const delivered = state && current(state)?.attempt?.delivered;
          return delivered?.turn === agentTurnKey(sessionId, idle) ? delivered.outcome : undefined;
        },
      };
      const admission = { id: `msg_${fence.replaceAll('-', '')}`, afterIdleId: null, beforePrompt: async () => {} };
      const onPrompt = () => checkpoint({ admitted: true });
      if (attempt.sessionId && (attempt.admitted || !attempt.placed)) {
        const request = { ...common, directory: attempt.placed?.directory ?? directory, sessionId: attempt.sessionId };
        if (await agents.sessionGone(request)) throw new Error('Worker session was deleted');
        if (attempt.admitted) return agents.attach({ ...request, afterIdleId: null });
        return agents.followUp({ ...request, admission, onPrompt, text: prompt });
      }
      const started = await agents.start({
        ...common, directory, parentSessionId: owner, title: `Squad: ${item.key}`, agent: 'build',
        model: profile.model, target: profile.target, placement: attempt.placed, text: prompt, admission,
        onPlaced: async placed => checkpoint({ placed }),
        onSession: sessionId => checkpoint({ sessionId }), onPrompt,
      });
      return started.outcome;
    };
    const settled = execute().finally(() => closed ? undefined : readSpend().catch(() => undefined));
    void settled.then(result => {
      if (closed) return;
      complete(result.text, result.state === 'completed' ? undefined : result.errorMessage || result.state);
    }).catch(error => {
      if (!closed) complete('', reason(error) || 'Worker failed');
    }).catch(() => later()).finally(() => {
      live.delete(fence);
      if (!closed) wake();
    });
  }

  const status = (squad: Squad, plans: SquadPlan[]) => squadStatus(squad, plans, options.usageOf ?? (() => null), Date.now());
  function openStatuses(owner: string) {
    const open = list(owner).filter(({ state }) => state !== 'done' && state !== 'stopped');
    const plans = open.length ? store.plans() : [];
    return open.flatMap(({ squadId }) => {
      const squad = store.get(squadId);
      return squad ? [status(squad, plans)] : [];
    });
  }

  function schedule(enabled: boolean) {
    if (closed) return;
    const active = store.transaction(save => {
      const plans = store.plans();
      const held = heldResources(plans);
      const ours: Squad[] = [];
      for (const plan of plans) {
        if (elsewhere(plan)) {
          later();
          continue;
        }
        if (plan.pid === process.pid && !plan.stopping && !plan.delivery && !(enabled && plan.ready)
          && !plan.workers.some(worker => !live.has(worker.fence) && (worker.admitted || enabled))) continue;
        const squad = store.get(plan.id);
        if (!squad) continue;
        ours.push(squad);
        let changed = squad.pid !== process.pid;
        squad.pid = process.pid;
        const recent = () => store.latest(squad.squadId);
        for (let item = enabled && claim(squad, held, recent); item; item = claim(squad, held, recent)) {
          changed = true;
          for (const id of item.resources) held.set(id, { squadId: squad.squadId, key: item.key });
        }
        if (changed) save(squad);
      }
      return ours;
    });
    for (const squad of active) {
      let started = false;
      for (const item of squad.tasks) {
        const attempt = item.attempt;
        if (!attempt) continue;
        if (!live.has(attempt.fence) && (enabled || attempt.admitted || squad.state === 'stopping')) {
          run(squad, item, attempt);
          started = true;
        }
        if (squad.state === 'stopping') {
          if (attempt.sessionId) void agents.interrupt(attempt.placed?.directory ?? squad.directory, attempt.sessionId);
          else live.get(attempt.fence)?.abort();
        }
      }
      if (started) options.changed(squad.owner, projection(squad));
      for (const note of squad.outbox) void deliver(squad, note);
    }
  }

  function wake() {
    if (closed || !store.exists()) return;
    void options.enabled().then(schedule).catch(error => {
      console.warn('[squad] Could not schedule:', reason(error));
      later();
    });
  }

  function knowledge(session: string, id: string, input: z.infer<typeof knowledgeInput>, remote?: { nodeId: string; key: string; fence: string }) {
    return store.transaction(save => {
      const squad = store.get(id);
      const task = squad?.tasks.find(t => t.state === 'running' && t.attempt && !t.attempt.delivered &&
        t.attempt.sessionId === session && (remote
          ? t.attempt.placed?.nodeId === remote.nodeId && t.key === remote.key && t.attempt.fence === remote.fence
          : !t.attempt.placed));
      const owner = !remote && squad?.owner === session;
      const open = squad?.state === 'running' || squad?.state === 'paused';
      if (!squad || (!owner && (!task || !open))) throw new LingControlError('Squad knowledge requires the owner or a current claim', 403);
      if (input.knowledge.length) {
        if (!open) throw new Error('This squad is closing or finished');
        remember(squad, input.knowledge, task);
        save(squad);
      }
      return store.page(squad.squadId, input);
    });
  }

  async function executeAction(action: string, input: { squad?: unknown; squadId?: unknown }, owner?: string | null) {
    if (!owner || !await options.enabled()) throw new LingControlError('Squad needs an enabled control tool and a calling session', 403);
    if (action === 'squad.list') return list(owner);
    if (action === 'squad.knowledge') return knowledge(owner, z.string().min(1).parse(input.squadId), knowledgeInput.parse(input.squad ?? {}));
    const directory = await options.ownerDirectory(owner);
    const result = store.transaction(save => {
      if (action === 'squad.create') {
        const squad = create(owner, directory, createInput.parse(input.squad));
        save(squad);
        return projection(squad);
      }
      const squad = store.get(z.string().min(1).parse(input.squadId));
      if (!squad || squad.owner !== owner) throw new LingControlError('Squad not found for this owner', 404);
      if (action === 'squad.status' || action === 'squad.result') {
        return { ...status(squad, store.plans()),
          roles: squad.roles, approvedModels: squad.approvedModels, knowledge: store.latest(squad.squadId) };
      }
      if (elsewhere(squad)) throw new Error('Another running server owns this squad');
      mutate(squad, action, z.json().optional().parse(input.squad));
      save(squad);
      return projection(squad);
    });
    if (!['squad.status', 'squad.result'].includes(action)) {
      options.changed(owner, result);
      wake();
    }
    return result;
  }

  async function receiveAgentTurn(turn: DeliveredTurn) {
    const accepted = update(turn.runId, squad => {
      const attempt = squad.tasks.find(t => t.key === turn.agentKey)?.attempt;
      if (!attempt || attempt.placed?.nodeId !== turn.nodeId || attempt.fence !== turn.requestId) return false;
      if (attempt.sessionId && turn.turn !== agentTurnKey(attempt.sessionId, null)) return false;
      attempt.delivered = { turn: turn.turn, outcome: turn.outcome, usage: turn.usage?.usage ?? null };
      return true;
    });
    if (accepted) agents.takeTurn?.(turn.nodeId, turn.turn);
    return accepted;
  }

  function shutdown() {
    closed = true;
    clearTimeout(retry);
    for (const controller of live.values()) controller.abort(WORKFLOW_PARKED);
    if (store.exists()) store.transaction(save => {
      for (const squad of store.active()) if (squad.pid === process.pid) {
        delete squad.pid;
        save(squad);
      }
    });
    store.close();
  }
  const nodes = () => store.plans().flatMap(p => p.workers.flatMap(worker => worker.machine?.nodeId ?? []));
  const executing = (squadId: string) => store.plans(squadId).flatMap(p => p.workers.flatMap(worker =>
    live.has(worker.fence) ? [{ sessionId: worker.sessionId, machine: worker.machine }] : []));
  return { list, openStatuses, executeAction, receiveAgentTurn, wake, shutdown, nodes, knowledge, executing, details: store.details };
}
