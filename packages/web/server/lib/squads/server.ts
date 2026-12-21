import { z } from 'zod';
import { machineAgentPort, workflowAgentResults } from '../nodes/workflow-agents.js';
import type { SessionClient } from '../ling-sessions/opencode-client-contract.js';
import type { IndexedSession } from '../session-index/index.js';
import type { SettingsDocument } from '../settings/settings-helpers.js';
import { isRecord } from '../shared/object-guards.js';
import type { createWorkflowAgentSessions } from '../workflows/agent-session.js';
import type { createWorkflowServices } from '../workflows/services.js';
import { createSquadRuntime } from './runtime.js';
import { createSquadMailbox, receiveSquadKnowledge } from './mailbox.js';
import { knowledgeInput } from './contracts.js';

export function createSquadServer(
  dataDir: string,
  local: ReturnType<typeof createWorkflowAgentSessions>,
  workflows: ReturnType<typeof createWorkflowServices>,
  client: () => SessionClient,
  settings: () => Promise<SettingsDocument>,
  changed: Parameters<typeof createSquadRuntime>[0]['changed'],
  indexed: (sessionId: string) => Pick<IndexedSession, 'tokens' | 'cost' | 'updated'> | null | undefined = () => null,
) {
  const mailbox = createSquadMailbox();
  const enabled = async () => (await settings()).agentControlToolEnabled !== false;
  const squads = createSquadRuntime({
    dataDir, local, machines: machineAgentPort, postSynthetic: local.postSynthetic, changed, enabled,
    usageOf: (id, nodeId) => {
      const entry = nodeId ? null : indexed(id);
      return entry ? { tokens: entry.tokens, cost: entry.cost, updatedAt: entry.updated } : null;
    },
    ownerDirectory: async (sessionID) => {
      const owner = await client().session.get({ sessionID });
      const link = owner.metadata?.ling;
      if (owner.parentID || (isRecord(link) && link.kind === 'workflow-agent')) throw new Error('Only a primary session can own a squad');
      return owner.location.directory;
    },
  });
  const turns = workflowAgentResults(turn => turn.runId.startsWith('squad_')
    ? squads.receiveAgentTurn(turn) : workflows.receiveAgentTurn(turn));
  return {
    ...squads, mailbox,
    async executeAction(...args: Parameters<typeof squads.executeAction>) {
      const [action, input, session] = args;
      if (action === 'squad.knowledge' && session && mailbox.active(session) && await enabled()) {
        return mailbox.exchange(session, z.string().min(1).parse(input.squadId), knowledgeInput.parse(input.squad ?? {}));
      }
      return squads.executeAction(...args);
    },
    receive: receiveSquadKnowledge(turns, squads, machineAgentPort, enabled),
    pendingWorkflowNodes: async () => new Set([...await workflows.pendingWorkflowNodes(), ...squads.nodes()]),
    shutdown() {
      squads.shutdown();
      return workflows.shutdown();
    },
  };
}
