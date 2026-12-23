import crypto from 'node:crypto';
import { once } from 'node:events';
import { createGlobalMessageStreamHub } from '../../web/server/lib/event-stream/global-hub.ts';
import {
  materializePermissionHookPlugin,
  registerPermissionEvaluateRoute,
} from '../../web/server/lib/permission-auto-accept/hook.ts';
import { teamPlugin, teamActions } from './team.mjs';
import { createHiddenSessionRegistry } from '../../web/server/lib/opencode/hidden-sessions.ts';
import { createQuietCompaction } from '../../web/server/lib/event-stream/quiet-compaction.ts';
import { connectSessionServices } from './session-services.mjs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { OpenCode } from '@opencode/client';
import express from 'express';
import { createAgentToolRuntime, managedPermissionRules } from '../../web/server/lib/agent-tool/runtime.ts';
import {
  createPageAnswers,
  createRenderPageAction,
  isAgentPrompt,
  renderPageImageSources,
} from '../../web/server/lib/ling-control/render-page.ts';
import { createLaterPages } from '../../web/server/lib/ling-control/later-pages.ts';
import { createProjectKnowledgeActions } from '../../web/server/lib/ling-control/project-knowledge.ts';
import { localProject } from './project.mjs';

let request;
export function agentRequest(operation) {
  if (!request) throw new Error('Phone tools unavailable');
  return request(operation);
}

const defaults = { agentKnowledgeToolEnabled: true, agentRenderToolEnabled: true, agentWorkflowToolEnabled: false };
async function readTools(file) {
  const flags = { ...defaults };
  try {
    const saved = JSON.parse(await fsPromises.readFile(file, 'utf8'));
    for (const key of Object.keys(flags)) {
      if (typeof saved[key] !== 'boolean') throw new Error('Invalid tool settings');
      flags[key] = saved[key];
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return flags;
}

export async function startAgentTools(home, workspace) {
  const dataDir = path.join(home, 'config', 'ling');
  await fsPromises.mkdir(dataDir, { recursive: true, mode: 0o700 });
  const file = path.join(dataDir, 'agent-tools.json');
  const installed = await readTools(file);
  let flags = installed;
  const enabled = (key) => installed[key] && flags[key];
  let sdk;
  async function readSession(sessionID, signal) {
    if (!sdk || typeof sessionID !== 'string' || !sessionID) throw new Error('Missing session');
    const row = await sdk.session.get({ sessionID }, { signal });
    if (row.id !== sessionID || row.location.directory !== workspace) throw new Error('Session changed');
    return row;
  }
  async function requireSession(sessionId, signal) {
    const session = await readSession(sessionId, signal);
    if (session.time.archived !== undefined) throw new Error('Archived session');
    return session;
  }

  const waiting = new Map();
  let guestPageChange;
  function onWaitChange(change) {
    team?.lead.waitingPage(change);
    guestPageChange?.(change);
    const key = JSON.stringify([change.sessionId, change.callId]);
    if (change.type === 'waiting') waiting.set(key, change);
    else waiting.delete(key);
  }
  const pageAnswers = createPageAnswers({ onWaitChange });
  const knowledge = createProjectKnowledgeActions({
    projectContextRuntime: localProject().context,
    resolveProjectContextId: async (dir) => (dir === workspace ? 'phone' : null),
    isEnabled: async () => enabled('agentKnowledgeToolEnabled'),
    resolveDirectory: async ({ projectId }) => {
      if (projectId !== 'phone') throw new Error('Unknown project');
      return workspace;
    },
    showPlan: null,
  });

  let render, later, workflows;
  const app = express();
  app.disable('x-powered-by');
  const agent = createAgentToolRuntime({
    crypto,
    fsPromises,
    path,
    instanceDir: dataDir,
    getActiveHost: () => '127.0.0.1',
    getActivePort: () => server.address().port,
    async executeAction(action, input, directory, options) {
      const { contextSessionId: sessionId, contextCallId: callId, signal, onAccepted } = options;
      if (directory && directory !== workspace) throw new Error('Unknown workspace');
      await requireSession(sessionId, signal);
      if (teamActions.has(action)) return team.execute(action, input, options);
      if (action.startsWith('knowledge.')) return knowledge.execute(action, input, workspace, sessionId);
      if (action === 'render.page') {
        if (typeof input.html === 'string' && renderPageImageSources(input.html).length)
          throw new Error('Use embedded images on this device');
        return render(input, { sessionId, callId, directory: workspace, signal, onAccepted });
      }
      if (action.startsWith('workflow.') && enabled('agentWorkflowToolEnabled')) {
        const runtime = await workflows;
        await runtime.bind(sessionId);
        return runtime.executeAction(action, input, { sessionId, directory: workspace });
      }
      throw new Error('Unavailable on this device');
    },
  });
  app.use((req, res, next) => {
    if (!agent.authorizeRequest(req)) return res.sendStatus(401);
    next();
  });
  let routing, team;
  registerPermissionEvaluateRoute(app, express, {
    authorizeRequest: agent.authorizeRequest,
    async evaluate(event) {
      await requireSession(event.sessionID);
      return routing.evaluateHookPermission(event);
    },
  });
  agent.registerRoutes(app, express);
  app.use((_error, _req, res, _next) => res.sendStatus(400));
  const plugins = [
    await teamPlugin(dataDir),
    await materializePermissionHookPlugin({ fsPromises, path, instanceDir: dataDir }),
  ];
  if (Object.values(installed).some(Boolean)) {
    plugins.push(
      await agent.materializePlugin({
        includeControl: false,
        includeWeb: false,
        includeMemory: false,
        includeKnowledge: installed.agentKnowledgeToolEnabled,
        includeRender: installed.agentRenderToolEnabled,
        includeWorkflow: installed.agentWorkflowToolEnabled,
      })
    );
  }
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  Object.assign(process.env, agent.createChildEnv());
  const config = JSON.parse(process.env.OPENCODE_CONFIG_CONTENT);
  config.permissions.push(
    ...managedPermissionRules({ includeControl: true, includeWorkflow: installed.agentWorkflowToolEnabled })
  );
  process.env.OPENCODE_CONFIG_CONTENT = JSON.stringify({ ...config, plugins });

  let saving = false;
  function state() {
    return { ...flags, restart: Object.keys(flags).some((key) => flags[key] !== installed[key]) };
  }
  request = async ({ resource, method, name, value }) => {
    if (resource === 'agent-tools') {
      if (method === 'GET') return state();
      if (saving || method !== 'PATCH' || !Object.hasOwn(defaults, name) || typeof value?.enabled !== 'boolean')
        throw new Error('Invalid tool update');
      saving = true;
      try {
        const next = { ...flags, [name]: value.enabled };
        await fsPromises.writeFile(file + '.tmp', JSON.stringify(next), { mode: 0o600 });
        await fsPromises.rename(file + '.tmp', file);
        flags = next;
        return state();
      } finally {
        saving = false;
      }
    }
    const sessionId = value?.sessionId;
    await requireSession(sessionId);
    if (resource === 'render-pages' && method === 'GET') {
      await later.load();
      const pending = [...waiting.values()]
        .filter((row) => row.sessionId === sessionId)
        .map(({ callId, title }) => ({ id: callId, title }));
      return { pending, later: later.snapshot(sessionId) };
    }
    if (resource === 'render-answer' && method === 'POST') {
      if (value.drawn === true || pageAnswers.isWaiting(sessionId, value.callId)) return pageAnswers.answer(value);
      return later.answer(value);
    }
    if (resource === 'workflows') {
      if (!workflows) throw new Error('Workflows unavailable');
      const runtime = await workflows;
      await runtime.bind(sessionId);
      const runs = (await runtime.list({ sessionId })).filter((row) => row.directory === workspace);
      if (method === 'GET') return { runs, enabled: enabled('agentWorkflowToolEnabled') };
      const row = runs.find((run) => run.id === name);
      if (
        method !== 'POST' ||
        !row ||
        row.state !== value.state ||
        row.attempt !== value.attempt ||
        JSON.stringify(row.questions) !== JSON.stringify(value.questions)
      )
        throw new Error('Workflow changed');
      const action = value.action;
      if (action === 'stop' || action === 'decline') return runtime[action]({ runId: name });
      if (!enabled('agentWorkflowToolEnabled')) throw new Error('Workflows disabled');
      if (action === 'approve' || action === 'resume') return runtime[action]({ runId: name }, { sessionId });
      if (typeof action?.key === 'string')
        return runtime.answer({ runId: name, key: action.key, choice: action.choice, note: action.note });
    }
    throw new Error('Invalid tool operation');
  };

  return (baseUrl, authorization) => {
    const auth = {
      dataDir,
      getOpenCodeAuthHeaders: () => ({ authorization, 'x-opencode-directory': encodeURIComponent(workspace) }),
      buildOpenCodeUrl: (pathname, query) => new URL(pathname + (query || ''), baseUrl).href,
    };
    sdk = OpenCode.make({ baseUrl, headers: auth.getOpenCodeAuthHeaders() });
    later = createLaterPages({
      ...auth,
      readArchiveState: async (id, { signal }) =>
        (await readSession(id, signal)).time.archived === undefined ? 'active' : 'archived',
      warn: () => {},
    });
    const hiddenSessions = createHiddenSessionRegistry();
    const quiet = createQuietCompaction({ client: () => sdk });
    const hub = createGlobalMessageStreamHub({
      ...auth,
      isHiddenPayload: hiddenSessions.isHiddenPayload,
      admitPayload: quiet.admit,
      replayLimit: 128,
      replayByteLimit: 1024 * 1024,
    });
    ({ routing, team } = connectSessionServices(auth, hub, workspace, requireSession, sdk, {
      observeWaitingPages(listener) {
        guestPageChange = listener;
        for (const change of waiting.values()) listener({ ...change, restored: true });
      },
      workflowReads: {
        isEnabled: async () => enabled('agentWorkflowToolEnabled'),
        resolveSessionDirectory: async (id) => (await requireSession(id)).location.directory,
        resolveProjectId: async (dir) => (dir === workspace ? 'phone' : null),
        async list({ sessionId }) {
          await requireSession(sessionId);
          const runtime = await workflows;
          await runtime.bind(sessionId);
          return (await runtime.list({ sessionId })).filter((run) => run.directory === workspace);
        },
      },
      quiet,
      hiddenSessions,
      readTools: () => ({ ...flags, agentWorkflowToolEnabled: enabled('agentWorkflowToolEnabled') }),
    }));
    team.lead.registerRoutes(app, express, agent.authorizeRequest);
    later.start(hub);
    hub.subscribeEvent((event) => {
      for (const payload of event.translated()) {
        const id = payload.properties?.sessionID;
        if (!id) continue;
        agent.processSessionEvent(payload);
        if (['session.archived', 'session.deleted', 'session.error', 'session.idle'].includes(payload.type)) {
          agent.abortSession(id);
          pageAnswers.release(id);
        }
      }
    });
    hub.start();
    render = createRenderPageAction({
      pageAnswers,
      laterPages: later,
      readSession,
      isEnabled: async () => enabled('agentRenderToolEnabled'),
      async hasUnreadChat(sessionID) {
        const rows = await sdk.session.inbox.list({ sessionID });
        return rows.some(
          (row) => row.type === 'user' && row.delivery === 'steer' && !isAgentPrompt(row.payload?.metadata)
        );
      },
    });
    // Disabled tools still expose existing runs so the user can decline or stop them.
    workflows = import('./workflows.mjs').then(({ startWorkflows }) =>
      startWorkflows(auth, hub, workspace, () => enabled('agentWorkflowToolEnabled'), onWaitChange)
    );
    // Preserve startup errors for the caller without bringing down the chat engine.
    workflows.catch(() => {});
  };
}
