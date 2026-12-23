import express from 'express';
import { registerPhoneFileEditor } from './file-editor.mjs';
import { connectTeam } from './team.mjs';
import { createAutoReviewRuntime, registerAutoReviewRoutes } from '../../web/server/lib/auto-review/runtime.ts';
import {
  createOpenCodeSessionMetadata,
  createSessionMetadataStore,
  compareAndSetMetadata,
} from '../../web/server/lib/ling-sessions/session-metadata-store.ts';
import { createSessionGoalRuntime } from '../../web/server/lib/session-goal/runtime.ts';
import { createGoalPersistence, announcingGoalPatches } from '../../web/server/lib/session-goal/interruption.ts';
import { registerSessionGoalRoutes } from '../../web/server/lib/session-goal/routes.ts';
import { configureOpenCodeRuntimeProviders } from '../../web/server/lib/small-model/client.ts';
import { createPermissionAutoAcceptRuntime } from '../../web/server/lib/permission-auto-accept/runtime.ts';
import { PERMISSION_MODES } from '../../web/server/lib/permission-auto-accept/modes.ts';
import { readEnterprisePolicy } from '../../web/server/lib/enterprise-mode.ts';
import { createRoutingRuntime } from '../../web/server/lib/routing/runtime.ts';
import { createJevClient } from '../../web/server/lib/routing/jev.ts';

let services;
export function serveSessionRequest(req, res) {
  if (!services) return res.writeHead(503).end();
  return services(req, res);
}

export function connectSessionServices(auth, globalEventHub, workspace, requireSession, sdk, tools) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    if (req.headers['x-opencode-directory'] !== encodeURIComponent(workspace)) return res.sendStatus(403);
    next();
  });
  let guests;
  const openGuests = () => {
    guests ??= import('./guest-services.mjs')
      .then(({ guestServices }) => guestServices(auth.dataDir, workspace, tools.workflowReads, {
        auth, globalEventHub, requireSession, readSessionMetadata: read,
        control: team.control, instructions: team.guestInstructions, review,
        observeWaitingPages: tools.observeWaitingPages,
      }))
      .catch((error) => {
        guests = undefined;
        throw error;
      });
    return guests;
  };
  app.use(async (req, res, next) => {
    if (!/^\/api\/guests(?:\/|$)/.test(req.path)) return next();
    const handler = await openGuests();
    handler(req, res, next);
  });
  registerPhoneFileEditor(app, workspace);
  app.use(express.json({ limit: '2mb' }));
  const options = { directory: workspace };
  let team;
  const store = createSessionMetadataStore({
    dataDir: auth.dataDir,
    openCode: createOpenCodeSessionMetadata(auth),
    prepareTakeover: (...args) => team.results.prepareTakeover(...args),
  });
  const read = (id) => store.get(id, options);
  const update = (id, decide) => store.updateSessionMetadata(id, decide, options);
  const routing = createRoutingRuntime({ ...auth, broadcastGlobalUiEvent: () => {} });
  configureOpenCodeRuntimeProviders({ ...auth, getDefaultDirectory: () => workspace });
  const goals = createSessionGoalRuntime({
    ...auth,
    getSmallModelService: () => import('../../web/server/lib/small-model/index.ts'),
    classifierEndpoint: routing.classifierEndpoint,
    jev: createJevClient(),
    readSessionMetadata: read,
    persistSessionGoal: createGoalPersistence(store.setSessionMetadata, update),
  });
  const updateAndNotify = announcingGoalPatches(update, goals.notifyGoalChanged);
  globalEventHub.subscribeEvent((event) => {
    if (event.directory && event.directory !== 'global' && event.directory !== workspace) return;
    for (const payload of event.translated()) goals.processPayload(payload, workspace);
  });
  globalEventHub.subscribeStatus(({ type }) => {
    if (type === 'connect') void goals.recoverActiveGoals().catch(() => {});
    else if (type === 'disconnect') goals.cancelRecovery();
  });
  app.param('sessionId', async (_req, _res, next, id) => {
    await requireSession(id);
    next();
  });
  const getMetadata = async (sessionId) => ({ metadata: await read(sessionId) });
  registerSessionGoalRoutes(app, { getMetadata });
  const metadataPath = '/api/ling/sessions/:sessionId/metadata';
  app.get(metadataPath, async (req, res) => res.json(await getMetadata(req.params.sessionId)));
  app.post(metadataPath + '/compare-and-set', async (req, res) => {
    const { expected, patch } = req.body;
    if (!expected || !patch?.ling || Object.keys(patch).length !== 1) return res.sendStatus(400);
    const result = await compareAndSetMetadata(expected, patch, (decide) =>
      updateAndNotify(req.params.sessionId, decide, options)
    );
    res.json(result);
  });

  // A new phone has no legacy settings file. Session metadata owns the mode.
  const permissions = createPermissionAutoAcceptRuntime({
    ...auth,
    globalEventHub,
    updateMetadata: update,
    readSettingsFromDiskMigrated: async () => ({}),
  });
  permissions.start();
  const allowed = () => readEnterprisePolicy().permissionModes ?? PERMISSION_MODES;
  app.get('/api/permission-auto-accept', (_req, res) => res.json({ allowed: allowed() }));
  app.put('/api/permission-auto-accept/sessions/:sessionId', async (req, res) => {
    const id = req.params.sessionId;
    if (!allowed().includes(req.body.mode) || req.body.directory !== workspace) return res.sendStatus(403);
    const mode = await permissions.setSessionMode(id, req.body.mode, workspace);
    res.json({ sessions: { [id]: mode !== 'ask' }, modes: { [id]: mode } });
  });

  const review = createAutoReviewRuntime({ ...auth, globalEventHub });
  app.post('/api/auto-review/runs', async (req, res, next) => {
    const { originalSessionID, reviewSessionID, directory } = req.body;
    if (directory !== workspace) return res.sendStatus(403);
    const [owner, child] = await Promise.all([requireSession(originalSessionID), requireSession(reviewSessionID)]);
    const link = child.metadata?.ling;
    if (
      owner.metadata?.ling?.reviewSessionID !== child.id ||
      link?.originalSessionID !== owner.id ||
      link.kind !== 'review'
    )
      return res.sendStatus(409);
    next();
  });
  registerAutoReviewRoutes(app, review);
  review.start();
  team = connectTeam({
    app,
    auth,
    globalEventHub,
    sdk,
    requireSession,
    store,
    read,
    update: updateAndNotify,
    workspace,
    ...tools,
  });
  // Start approved keep-running services and session subscribers even before the first frame opens.
  void openGuests().catch(() => {});
  app.use((_error, _req, res, _next) => res.sendStatus(500));
  services = app;
  return { routing, team };
}
