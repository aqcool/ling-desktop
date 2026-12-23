import path from 'node:path';
import fs from 'node:fs/promises';
import { createLingControlService } from '../../web/server/lib/ling-control/service.ts';
import { createLingSessionService } from '../../web/server/lib/ling-sessions/routes.ts';
import { reviewSetup } from '../../web/server/lib/opencode/review-plugin.ts';
import { LEAD_COMPACTION_HOOK } from '../../web/server/lib/session-lead/agent-tool-plugin.ts';
import { createSessionContext } from '../../web/server/lib/session-lead/composition.ts';
import { createSessionIndexRuntime } from '../../web/server/lib/session-index/runtime.ts';
import { createDispatchResultsRuntime } from '../../web/server/lib/dispatch-results/runtime.ts';
import { createWatchServer } from '../../web/server/lib/watch/server.ts';
import { createSquadRuntime } from '../../web/server/lib/squads/runtime.ts';
import { squadActions } from '../../web/server/lib/squads/actions.ts';
import { createWorkflowAgentSessions } from '../../web/server/lib/workflows/agent-session.ts';
import { ACTION_PARAMETER_NAMES } from '../../web/server/lib/agent-tool/action-parameters.ts';
import { localProject } from './project.mjs';
import {
  CONTROL_ONLY_PARAMETER_PROPERTIES,
  LING_AGENT_TOOL_ACTION_DEFINITIONS,
  REPORT_TOOL,
} from '../../web/server/lib/ling-control/actions.ts';
import { OPERATOR_CHILD_KIND } from '../../web/server/lib/session-lineage.ts';
import {
  MODEL_REQUEST_HOOKS,
  REPORT_PARAMETER_PROPERTIES,
  REPORT_TOOL_DESCRIPTION,
} from '../../web/server/lib/agent-tool/gated-tools.ts';
import { LingControlError } from '../../web/server/lib/ling-control/error.ts';

const leadTools = ['lead.brief', 'lead.digest', 'lead.team', 'lead.decisions', 'lead.publish'];
const dispatch = [
  'session.create',
  'session.send',
  'session.fork',
  'session.list',
  'session.status',
  'session.messages',
];
export const teamActions = new Set([
  ...leadTools,
  ...dispatch,
  ...squadActions.map(({ action }) => action),
  'report.send',
]);
const userActions = new Set([
  'lead.handover',
  'lead.answer',
  'lead.readBrief',
  'lead.overview',
  'lead.squadDetails',
  'lead.refreshOverview',
  'lead.strategy',
]);
const dispatchFields = {
  sessionId: { type: 'string' },
  prompt: { type: 'string' },
  model: { type: 'string' },
  agent: { type: 'string' },
  variant: { type: 'string' },
  title: { type: 'string' },
  messageId: { type: 'string' },
  directionId: CONTROL_ONLY_PARAMETER_PROPERTIES.directionId,
  ownWork: { type: 'boolean' },
  returnResult: { type: 'boolean' },
  lastAssistant: { type: 'boolean' },
  limit: { type: 'integer', minimum: 1 },
  mine: { type: 'boolean' },
  withStatus: { type: 'boolean' },
};
function parameterNames(action) {
  return ACTION_PARAMETER_NAMES.get(action).filter((key) =>
    dispatch.includes(action)
      ? Object.hasOwn(dispatchFields, key)
      : !['sessionId', 'directory', 'projectId'].includes(key)
  );
}
// OpenCode loads this module in its plugin process. Keep the callback capability out of the generated file.
async function setup(ctx, { definitions, hooks, report, childKind }) {
  for (const hook of hooks) {
    await ctx.session.hook(hook, async (draft) => {
      if (!draft.tools || !definitions.some(({ name }) => Object.hasOwn(draft.tools, name))) return;
      const result = await ctx.session.get({ sessionID: draft.sessionID }).catch(() => null);
      const session = result?.data ?? result;
      const owner = session?.metadata?.ling;
      if (session?.parentID || owner?.kind !== childKind || !owner.parentID) delete draft.tools[report];
      for (const { name, action } of definitions) {
        if (name === report || action === 'squad.knowledge') continue;
        if (
          !session ||
          session.parentID ||
          owner?.kind === 'workflow-agent' ||
          (!owner?.lead && !action.startsWith('squad.'))
        )
          delete draft.tools[name];
      }
    });
  }
  await ctx.tool.transform((tools) => {
    for (const { name, description, input, action, tool } of definitions) {
      tools.add({
        name,
        description,
        input,
        options: { codemode: false },
        async execute(args, context) {
          const response = await fetch(process.env.LING_AGENT_TOOL_URL, {
            method: 'POST',
            headers: {
              authorization: 'Bearer ' + process.env.LING_AGENT_TOOL_TOKEN,
              'content-type': 'application/json',
            },
            body: JSON.stringify({
              tool,
              input: { ...args, action },
              sessionID: context.sessionID,
              messageID: context.messageID,
              callID: context.id,
            }),
          });
          if (!response.ok) throw new Error('Team request failed');
          return { content: await response.text() };
        },
      });
    }
  });
}

export async function teamPlugin(dataDir) {
  const dir = path.join(dataDir, 'agent-tool', 'ling-team');
  const definitions = LING_AGENT_TOOL_ACTION_DEFINITIONS.filter(({ action }) => teamActions.has(action)).map(
    ({ action, description }) => {
      const keys = parameterNames(action);
      const properties = Object.fromEntries(
        keys.map((key) => [
          key,
          CONTROL_ONLY_PARAMETER_PROPERTIES[key] ?? dispatchFields[key] ?? { type: 'array', items: { type: 'string' } },
        ])
      );
      return {
        name: action.replace('.', '_'),
        tool: 'ling',
        action,
        description,
        input: { type: 'object', properties, additionalProperties: false },
      };
    }
  );
  definitions.push({
    name: REPORT_TOOL,
    tool: REPORT_TOOL,
    action: 'report.send',
    description: REPORT_TOOL_DESCRIPTION,
    input: { type: 'object', properties: REPORT_PARAMETER_PROPERTIES, additionalProperties: false },
  });
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  await fs.writeFile(
    path.join(dir, 'package.json'),
    JSON.stringify({ name: 'ling-team', type: 'module', private: true, exports: { '.': './index.js' } }),
    { mode: 0o600 }
  );
  await fs.writeFile(
    path.join(dir, 'index.js'),
    'const resolveConnection = () => ({ url: process.env.LING_AGENT_TOOL_URL, token: process.env.LING_AGENT_TOOL_TOKEN });\n' +
      'export default { id: "ling-team", setup: async ctx => {' +
      LEAD_COMPACTION_HOOK +
      reviewSetup('resolveConnection()') +
      '\nawait (' +
      setup.toString() +
      ')(ctx,' +
      JSON.stringify({ definitions, hooks: MODEL_REQUEST_HOOKS, report: REPORT_TOOL, childKind: OPERATOR_CHILD_KIND }) +
      ') } }',
    { mode: 0o600 }
  );
  return dir;
}

export function connectTeam({
  app,
  auth,
  globalEventHub,
  sdk,
  requireSession,
  store,
  read,
  update,
  workspace,
  quiet,
  hiddenSessions,
  readTools,
}) {
  const { dataDir } = auth;
  const settings = async () => ({
    ...readTools(),
    agentControlToolEnabled: true,
    projects: [{ id: 'phone', path: workspace }],
  });
  const projectContextRuntime = localProject().context;
  const resolveProjectId = async (directory) => (directory === workspace ? 'phone' : null);
  const client = () => sdk;
  const scoped = { directory: workspace };
  const persist = (id, patch) => store.setSessionMetadata(id, patch, scoped);
  // Native panels refresh from the authoritative HTTP snapshot while open.
  const broadcast = () => {};
  const readArchiveOverlay = () => sessions.archiveStore.getAll({ requireComplete: true });
  const index = createSessionIndexRuntime({
    ...auth,
    globalEventHub,
    hiddenSessions,
    readArchiveOverlay,
    observeHidden: (row) => lead.observeReview(row),
  });
  const agents = createWorkflowAgentSessions({ ...auth, globalEventHub });
  const squads = createSquadRuntime({
    dataDir,
    local: agents,
    postSynthetic: agents.postSynthetic,
    machines: () => null,
    enabled: async () => (await settings()).agentControlToolEnabled,
    async ownerDirectory(id) {
      const session = await requireSession(id);
      if (session.parentID || session.metadata?.ling?.kind === 'workflow-agent')
        throw new LingControlError('Only a primary session can own a squad', 403);
      return workspace;
    },
    usageOf(id) {
      const row = index.index.get(id);
      return row ? { tokens: row.tokens, cost: row.cost, updatedAt: row.updated } : null;
    },
    changed: (owner, squad) => lead.squadChanged(owner, squad),
  });
  let pending = Object.create(null);
  let epoch = 0;
  let connection = 0;
  async function refreshPending() {
    const generation = ++epoch;
    const options = { signal: AbortSignal.timeout(10000) };
    const [permissions, forms] = await Promise.all([
      sdk.permission.request.list(undefined, options),
      sdk.form.list(undefined, options),
    ]);
    if (generation !== epoch) return;
    const next = Object.create(null);
    for (const [key, page] of Object.entries({ permissions, forms })) {
      for (const row of page.data) (next[row.sessionID] ??= { permissions: [], forms: [] })[key].push(row);
    }
    pending = next;
  }
  const pendingRequests = () => pending;
  const {
    sessionLead: lead,
    guestInstructions,
    sessionKnowledgeRuntime,
    contextObligatoryRuntime,
    observeTeam,
  } = createSessionContext({
    ...auth,
    quiet,
    broadcast,
    hide: (id) => hiddenSessions.add(id),
    index: () => index,
    pendingRequests,
    readStoredSessionMetadata: read,
    updateSessionMetadataWith: update,
    persistSessionMetadataPatch: persist,
    squads: () => squads,
    dispatchResults: () => results,
    readWatch: (id, after) => watch.readQuota(id, after),
    resolveSessionDirectory: async (id) => (await requireSession(id)).location.directory,
    executeControl: (...args) => control.execute(...args),
    readArchiveOverlay,
    runInArchiveQueue: (id, work) => sessions.sessionArchive.runForSession(id, work),
    readWorkflowSettings: settings,
    readInstanceSettings: settings,
    readOverviewLocale: async () => undefined,
    context: {
      hasProjectActions: async () => false,
      isManagedOpenCode: () => true,
      readExternalBridgeToken: () => null,
      readSettings: settings,
      projectContextRuntime,
      isAgentMemoryEnabled: async () => false,
      resolveProjectId,
      isWorkflowToolEnabled: async () => readTools().agentWorkflowToolEnabled,
      hasMachinesForAgents: () => false,
      openCodeSessionClient: client,
    },
  });
  const shared = {
    ...auth,
    readSettingsFromDiskMigrated: settings,
    sanitizeProjects: (projects) => projects,
    updateSessionMetadata: update,
    isOpenCodeDirectoryTrusted: async (dir) => dir === workspace,
  };
  const sessions = createLingSessionService({
    ...shared,
    sessionKnowledgeRuntime,
    sessionMetadataStore: store,
    persistSessionMetadata: persist,
    validateDirectoryPath: async (directory) =>
      directory === workspace ? { ok: true, directory } : { ok: false, error: 'Unknown workspace' },
    emitSessionCreatedEvent: (event) => index.observeWirePayload(event),
    broadcastGlobalUiEvent: broadcast,
    onSessionArchived: (id) => index.noteArchiveChange(id),
  });
  const watch = createWatchServer({
    dataDir,
    client,
    readSettings: settings,
    broadcast,
    archiveState: (id) => sessions.sessionArchive.archiveState(id),
    recordReport: lead.recordReport,
    lead: { known: lead.actions.eligible, check: lead.isLead },
    readTeam: (id) => results.readTeam(id),
  });
  const results = createDispatchResultsRuntime({
    ...auth,
    globalEventHub,
    watchReports: watch.reports,
    readRemoteTeam: lead.readRemoteTeam,
    isSessionArchived: (id) => sessions.sessionArchive.isArchived(id),
  });
  const control = createLingControlService({
    ...shared,
    sessionService: sessions,
    dispatchResults: results,
    watchRuntime: watch,
    squadRuntime: squads,
    projectContextRuntime,
    resolveProjectContextId: resolveProjectId,
    leadActions: lead.actions,
    readPendingRequests: pendingRequests,
    isHiddenSession: (id, row) => hiddenSessions.has(id, row),
  });
  observeTeam(
    globalEventHub,
    () => null,
    () => []
  );
  globalEventHub.subscribeEvent((event) => {
    if (
      event.nodeId ||
      event.spaceId ||
      (event.directory && event.directory !== 'global' && event.directory !== workspace)
    )
      return;
    index.observeWirePayload(event.payload);
    for (const payload of event.translated()) {
      if (payload.type.startsWith('permission.') || payload.type.startsWith('form.'))
        void refreshPending().catch(() => {});
      lead.processPayload(payload, workspace);
      contextObligatoryRuntime.processPayload(payload, workspace);
      watch.processPayload(payload);
    }
  });
  globalEventHub.subscribeStatus((status) => {
    const generation = ++connection;
    if (status.type !== 'connect') {
      epoch++;
      lead.onStreamStatus(status);
      return;
    }
    void refreshPending()
      .catch(() => {})
      .then(() => {
        if (connection === generation) lead.onStreamStatus(status);
      });
    squads.wake();
    void watch.reconcile().catch(() => {});
  });
  results.start();
  app.post('/api/ling/sessions/:sessionId/links', async (req, res) => {
    if (req.body?.extension?.frameDirectory !== workspace || req.body.directory !== workspace)
      return res.sendStatus(403);
    res.json(await sessions.setSessionLinks(req.params.sessionId, req.body));
  });
  app.post('/api/ling/control', async (req, res) => {
    const { action, input } = req.body;
    if (!userActions.has(action)) return res.sendStatus(403);
    await requireSession(input.sessionId);
    if (action === 'lead.handover') await requireSession(input.leadId);
    res.json(await control.execute(action, input, workspace));
  });
  return {
    lead,
    results,
    control,
    guestInstructions,
    async execute(action, input, options) {
      const id = options.contextSessionId;
      const owner = await requireSession(id);
      if (!teamActions.has(action)) throw new LingControlError('Unknown team action', 403);
      if (action === 'report.send') return control.execute(action, input, workspace, options);
      if (action !== 'squad.knowledge' && (owner.parentID || owner.metadata?.ling?.kind === 'workflow-agent'))
        throw new LingControlError('Only the owner can dispatch work', 403);
      const keys = parameterNames(action);
      if (Object.keys(input).some((key) => key !== 'action' && !keys.includes(key)))
        throw new LingControlError('Unsupported team parameter', 400);
      if (input.squad?.roles?.some((role) => role.target && role.target.kind !== 'local'))
        throw new LingControlError('Only local workers are available', 403);
      if (dispatch.includes(action)) {
        if (!owner.metadata?.ling?.lead || owner.parentID) throw new LingControlError('Lead required', 403);
        if (action === 'session.create') input = { ...input, ownWork: true };
        else if (action === 'session.list') input = { ...input, mine: true };
        else {
          const child = await requireSession(input.sessionId);
          if (
            child.metadata?.ling?.kind !== OPERATOR_CHILD_KIND ||
            child.metadata.ling.parentID !== id ||
            child.parentID
          )
            throw new LingControlError('Session belongs to another team', 403);
        }
      }
      return control.execute(action, input, workspace, options);
    },
  };
}
