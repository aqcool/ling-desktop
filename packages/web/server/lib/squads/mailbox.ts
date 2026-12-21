import { z } from 'zod';
import { createMessageId } from '../dispatch-results/message.js';
import type { DispatchOutboxStore } from '../node-self/outbox.js';
import type { WorkflowAgentResults } from '../nodes/result-delivery.js';
import type { MachineAgentPort } from '../workflows/machine-agents.js';
import { knowledgeInput } from './contracts.js';
import { knowledgePage } from './knowledge.js';
import type { createSquadRuntime } from './runtime.js';

const request = z.object({
  kind: z.literal('squad-knowledge'), fence: z.string().min(1), directory: z.string().min(1), input: knowledgeInput,
});
export const reply = z.object({
  id: z.string(), directory: z.string(), page: knowledgePage.nullable(),
});
export interface Route {
  runId: string;
  agentKey: string;
  hub: string;
  directory: string;
  requestId?: string | undefined;
}

export function createSquadMailbox() {
  const claims = new Map<string, { route: Route; outbox: () => DispatchOutboxStore | null }>();
  const pending = new Map<string, { hub: string; session: string; resolve: (page: z.infer<typeof reply>['page']) => void }>();

  function bind(session: string, route: Route, outbox: () => DispatchOutboxStore | null) {
    const entry = { route, outbox };
    claims.set(session, entry);
    return () => {
      if (claims.get(session) !== entry) return;
      claims.delete(session);
      for (const wait of pending.values()) if (wait.session === session) wait.resolve(null);
    };
  }
  async function exchange(session: string, squadId: string, input: z.infer<typeof knowledgeInput>) {
    const claim = claims.get(session);
    if (!claim || claim.route.runId !== squadId) throw new Error('No current claim for this squad');
    const { hub, runId, agentKey, requestId, directory } = claim.route;
    const store = claim.outbox();
    if (!store) throw new Error('The machine outbox is unavailable');
    const outcome = request.parse({ kind: 'squad-knowledge', fence: requestId, directory, input: input ?? {} });
    const id = createMessageId(Date.now());
    const response = new Promise<z.infer<typeof reply>['page']>(resolve => pending.set(id, { hub, session, resolve }));
    const timeout = setTimeout(() => pending.get(id)?.resolve(null), 45000);
    try {
      await store.write({
        id, hub, sessionId: session, recipient: { kind: 'workflow-agent', runId, agentKey },
        metadata: { source: 'ling-session', sessionID: session, state: 'completed', outcome },
        text: '', description: 'Squad knowledge', wake: false, at: new Date().toISOString(), acked: false,
      });
      const page = await response;
      if (!page || claims.get(session) !== claim) throw new Error('No current squad answer from the hub. Check the claim and connection.');
      return page;
    } finally {
      clearTimeout(timeout);
      pending.delete(id);
      await store.ack(hub, [id]).catch(() => undefined);
    }
  }
  function answer(hub: string, input: z.infer<typeof reply>) {
    const wait = pending.get(input.id);
    if (wait?.hub === hub) wait.resolve(input.page);
  }
  return { bind, exchange, answer, active: (session: string) => claims.has(session) };
}

export function receiveSquadKnowledge(
  fallback: WorkflowAgentResults, squads: ReturnType<typeof createSquadRuntime>,
  machines: () => MachineAgentPort | null, enabled: () => Promise<boolean>,
): WorkflowAgentResults {
  return async (entry, node) => {
    const { recipient } = entry;
    if (recipient.kind !== 'workflow-agent' || !recipient.runId.startsWith('squad_')) return fallback(entry, node);
    const data = request.safeParse(entry.metadata.outcome);
    if (!data.success) return fallback(entry, node);
    const port = machines();
    if (!port || !node.agents) return 'skipped';
    const { input, fence, directory } = data.data;
    let page = null;
    if (await enabled()) {
      try {
        page = squads.knowledge(entry.sessionId, recipient.runId, input, { nodeId: node.id, key: recipient.agentKey, fence });
      } catch {
        page = null;
      }
    }
    await port.call(node.id, { action: 'workflow-agent.squad-reply', input: { directory, id: entry.id, page } });
    return 'delivered';
  };
}
