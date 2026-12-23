import express from 'express';
import path from 'node:path';
import { realpath } from 'node:fs/promises';
import { AsyncLocalStorage } from 'node:async_hooks';
import { isGuestApproved, requestedGuestCapabilities } from '@ling/sdk';
import { createGuestNotificationEmitter } from '../../web/server/lib/notifications/guest-notify.ts';
import { findInstalledGuest, inspectGuestPackage, listInstalledGuests } from '../../web/server/lib/guests/catalog.ts';
import { extensionsPersistPath, guestCopiesDir, updateExtensionStore } from '../../web/server/lib/guests/persist.ts';
import {
  beginGuestServiceHost,
  configureGuestOpenCodeProvider,
  getServiceStatus,
  holdGuestService,
  onGuestServiceEnded,
  proxyGuestServiceRequest,
  stopGuestService,
} from '../../web/server/lib/guests/service.ts';
import { registerServiceHostApi } from '../../web/server/lib/guests/service-host-api.ts';
import { guestMarks } from '../../web/server/lib/guests/marks.ts';
import { createGuestOpenCodeProvider } from '../../web/server/lib/guests/opencode-provider/index.ts';
import { createServiceLifetime } from '../../web/server/lib/guests/service-lifetime.ts';
import { createExtensionSessionEvents } from '../../web/server/lib/guests/session-events.ts';
import { createWaitingPageAnnouncer } from '../../web/server/lib/opencode/waiting-page-announcer.ts';
import { LingControlError } from '../../web/server/lib/ling-control/error.ts';
import { createProjectIdFromPath } from '../../ui/src/lib/projectId.ts';
import { version } from '../package.json';
import { phoneGuestCapabilities } from '../src/lib/guestCapabilities.ts';
import { registerGuestRoutes } from '../../web/server/lib/guests/routes.ts';
import { launchGuestServiceWorker } from './guest-service-worker.mjs';

// An iOS update may move the entire app container. Only rebind a managed ZIP with the same manifest id.
export async function relocateGuests(persistPath) {
  await updateExtensionStore(persistPath, async (store) => {
    if (!store.paths.length) return null;
    const root = await realpath(guestCopiesDir(persistPath)).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (!root) return null;
    let changed = false;
    for (const [index, previous] of store.paths.entries()) {
      if (store.sources[previous] !== 'zip') continue;
      const id = store.installedIds?.[previous];
      if (!id || path.basename(previous) !== id || !previous.endsWith('/config/ling/extensions/' + id)) continue;
      const next = path.join(root, id);
      if (
        store.paths.includes(next) ||
        path.dirname(next) !== root ||
        (await realpath(next).catch(() => null)) !== next
      )
        continue;
      const result = await inspectGuestPackage(next, { skipEngineCheck: true }).catch(() => null);
      if (!result?.ok || result.guest.id !== id) continue;
      store.paths[index] = next;
      for (const map of [store.installedIds, store.sources, store.portableSources]) {
        if (!map || !Object.hasOwn(map, previous)) continue;
        map[next] = map[previous];
        delete map[previous];
      }
      changed = true;
    }
    return changed ? store : null;
  });
}

// Local frames receive their notification in the response to the initiating app request.
function phoneNotifier(persistPath) {
  const deliveries = new AsyncLocalStorage();
  const emitter = createGuestNotificationEmitter({
    listGuests: () => listInstalledGuests({ persistPath }),
    readSettingsFromDiskMigrated: async () => ({ nativeNotificationsEnabled: false }),
    pushPluginNotification: async ({ title, body, pushTag }) => {
      deliveries.getStore().notice = { title, body, tag: pushTag };
    },
  });
  return {
    send: (id, input, options) =>
      deliveries.run({}, async () => {
        const outcome = await emitter.send(id, input, options);
        if (!outcome.ok || !outcome.result.delivered) return outcome;
        const { notice } = deliveries.getStore();
        if (!notice) throw new Error('Notification unavailable');
        return { ok: true, result: { delivered: true, notice } };
      }),
  };
}

const approvedService = (guest) =>
  guest?.enabled !== false &&
  guest?.service &&
  guest.capabilityGrants?.includes('service') &&
  isGuestApproved({ requested: requestedGuestCapabilities(guest), granted: guest.capabilityGrants });

export async function guestServices(lingDataDir, directory, workflowReads, runtime) {
  const persistPath = extensionsPersistPath(lingDataDir);
  await relocateGuests(persistPath);
  const { phoneOpenCodePlugins, phonePluginSecretVault, refreshPhoneOpenCodePlugins, retryPhoneOpenCodePlugins } =
    await import('./opencode-plugins.mjs');
  const app = express();
  app.disable('x-powered-by');
  const notifier = phoneNotifier(persistPath);
  const events = new Map();
  let sequence = 0;
  let noticeId = 0;
  let active = true;
  let notices = [];
  const listGuests = () => listInstalledGuests({ persistPath });
  const loadGuest = (id) => findInstalledGuest(id, persistPath);
  let reconcile = async () => {};

  if (runtime) {
    const { auth, globalEventHub, control, instructions, review, readSessionMetadata, requireSession } = runtime;
    beginGuestServiceHost({
      launchService: launchGuestServiceWorker,
      async authorizeService(id, packageRoot) {
        const guest = await loadGuest(id);
        return approvedService(guest) && guest.packageRoot === packageRoot;
      },
    });
    configureGuestOpenCodeProvider(
      createGuestOpenCodeProvider({
        ...auth,
        currentGuest: loadGuest,
      })
    );
    onGuestServiceEnded((id) => {
      events.delete(id);
      guestMarks.dropEnded(id);
    });
    const requireVisible = async (id) => {
      const row = await requireSession(id);
      if (row.metadata?.hidden === true) throw new LingControlError('Session not found', 404);
      return row;
    };
    const serviceControl = {
      async execute(action, input, _directory, options) {
        if (input.directory && input.directory !== directory) throw new LingControlError('Unknown workspace', 403);
        if (input.projectId && input.projectId !== 'phone' && input.projectId !== createProjectIdFromPath(directory))
          throw new LingControlError('Unknown project', 403);
        if (action !== 'session.create') await requireVisible(input.sessionId);
        const scoped = { ...input, directory, ...(input.projectId ? { projectId: 'phone' } : {}) };
        return control.execute(action, scoped, directory, options);
      },
      async resolveSessionDirectory(id) {
        await requireVisible(id);
        return directory;
      },
      async stopSession(id) {
        await requireVisible(id);
        return control.stopSession(id);
      },
      async dismissOpenForms(id) {
        await requireVisible(id);
        return control.dismissOpenForms(id);
      },
      async answerPermission(input) {
        await requireVisible(input.sessionID);
        return control.answerPermission(input);
      },
      async answerForm(input) {
        await requireVisible(input.sessionID);
        return control.answerForm(input);
      },
    };
    registerServiceHostApi({
      dataDir: lingDataDir,
      control: serviceControl,
      instructions: {
        set(id, target, text) {
          if (target !== null && target !== directory) throw new LingControlError('Unknown workspace', 403);
          return instructions.set(id, target, text);
        },
      },
      marks: guestMarks,
      providerAccounts: {
        list() {
          throw new LingControlError('Provider accounts are unavailable on this host.', 501);
        },
        activate() {
          throw new LingControlError('Provider accounts are unavailable on this host.', 501);
        },
      },
      pluginSecretVault: phonePluginSecretVault(),
      refreshManagedConfig: refreshPhoneOpenCodePlugins,
      supportsSecrets: () => phoneOpenCodePlugins().supportsSecrets?.() ?? false,
      notify: {
        async send(id, input, options) {
          const outcome = await notifier.send(id, input, options);
          if (!outcome.ok || !outcome.result.delivered) return outcome;
          notices.push({
            id: ++noticeId,
            guestId: id,
            ...outcome.result.notice,
            showWhenFocused: input.showWhenFocused === true,
            wasHidden: !active,
          });
          if (notices.length > 100) notices.shift();
          return { ok: true, result: { delivered: true } };
        },
      },
      broadcast(event) {
        if (event.type !== 'ling:guest-service-event') return;
        const { guestId, topic, data } = event.properties;
        let queue = events.get(guestId);
        if (!queue) events.set(guestId, (queue = []));
        queue.push({ cursor: ++sequence, topic, data });
        if (queue.length > 32) queue.shift();
      },
    });
    const lifetime = createServiceLifetime({
      listGuests,
      proxyServiceRequest: proxyGuestServiceRequest,
      holdService: holdGuestService,
      serviceStatus: getServiceStatus,
      persistPath,
    });
    const sessionEvents = createExtensionSessionEvents({
      ...auth,
      listGuests,
      proxyServiceRequest: proxyGuestServiceRequest,
      persistPath,
      readSessionMetadata,
      isInAutoReview: (id, at) => review.speaksFor(id, at),
      fetchLastAssistantMessageText: async (id, _messageId, limit) => {
        const { messages } = await serviceControl.execute('session.messages', {
          sessionId: id,
          role: 'assistant',
          limit: 1,
        });
        return (messages?.[0]?.text ?? '').slice(0, limit);
      },
    });
    reconcile = async () => {
      await Promise.all([lifetime.reconcile(), sessionEvents.reconcile()]);
    };
    globalEventHub.subscribeEvent((event) => {
      if (event.directory && event.directory !== 'global' && event.directory !== directory) return;
      for (const payload of event.translated()) sessionEvents.processPayload(payload, directory);
    });
    runtime.observeWaitingPages?.(
      createWaitingPageAnnouncer({
        trackWaitingPage: () => {},
        broadcast: () => {},
        push: async () => {},
        toExtensions: (event, target) => sessionEvents.processPayload(event, target ?? directory),
      })
    );
    void reconcile().catch(() => {});
  }
  // The private app channel authorizes every guest route before the shared handler.
  app.use((req, res, next) => {
    const path = req.path;
    if (
      req.method === 'GET' &&
      (path === '/api/guests' ||
        path === '/api/guests/marks' ||
        /^\/api\/guests\/[\w.-]+\/(service\/(status|failure|events)|opencode-plugin\/options)$/.test(path) ||
        /^\/api\/guests\/[\w.-]+\/(?!service\/|oauth\/(?!status$)|opencode-plugin\/).+/.test(path))
    )
      return next();
    if (
      req.method === 'POST' &&
      (path === '/api/guests/upload' ||
        path === '/api/guests/service-notices' ||
        path === '/api/guests/mentions/search' ||
        path === '/api/guests/opencode-plugin/reload' ||
        /^\/api\/guests\/[\w.-]+\/(service\/(request|transfer)|mentions\/resolve)$/.test(path) ||
        /^\/api\/guests\/[\w.-]+\/(request|storage|files|generate|workflow-reads|notify)$/.test(path))
    )
      return next();
    if (req.method === 'DELETE' && /^\/api\/guests\/[\w.-]+$/.test(path)) return next();
    if (req.method === 'PATCH' && /^\/api\/guests\/[\w.-]+\/settings$/.test(path)) return next();
    if (
      req.method === 'PUT' &&
      /^\/api\/guests\/[\w.-]+\/(enabled|capabilities|notify-enabled|opencode-plugin\/options)$/.test(path)
    )
      return next();
    res.sendStatus(403);
  });
  app.use('/api/guests/:id/service', async (req, res, next) => {
    if (!runtime || !approvedService(await loadGuest(req.params.id))) return res.sendStatus(403);
    next();
  });
  app.get('/api/guests/:id/service/events', (req, res) => {
    const raw = req.query.after;
    if (raw !== undefined && (typeof raw !== 'string' || !/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)))) {
      return res.sendStatus(400);
    }
    const after = raw === undefined ? sequence : Number(raw);
    res.json({
      cursor: sequence,
      events: (events.get(req.params.id) ?? [])
        .filter((event) => event.cursor > after)
        .map(({ topic, data }) => ({ topic, data })),
    });
  });
  app.post('/api/guests/service-notices', express.json({ limit: '16kb' }), async (req, res) => {
    const { active: visible, ack } = req.body ?? {};
    if (
      typeof visible !== 'boolean' ||
      !Array.isArray(ack) ||
      ack.length > 100 ||
      !ack.every((id) => Number.isSafeInteger(id) && id > 0)
    )
      return res.sendStatus(400);
    active = visible;
    const acknowledged = new Set(ack);
    notices = notices.filter((notice) => !acknowledged.has(notice.id));
    const pendingIds = new Set(notices.map((notice) => notice.id));
    const approved = new Set(
      (await listGuests())
        .filter(
          (guest) => approvedService(guest) && guest.notifyEnabled === true && guest.capabilityGrants.includes('notify')
        )
        .map((guest) => guest.id)
    );
    notices = notices.filter((notice) => !pendingIds.has(notice.id) || approved.has(notice.guestId));
    res.json({
      notices: notices.filter((notice) => pendingIds.has(notice.id)).map(({ guestId, ...notice }) => notice),
    });
  });
  app.post('/api/guests/opencode-plugin/reload', async (_req, res) => res.json(await retryPhoneOpenCodePlugins()));
  app.put('/api/guests/:id/capabilities', express.json({ limit: '16kb' }), (req, res, next) => {
    const granted = req.body?.granted;
    if (!Array.isArray(granted) || !granted.every((key) => phoneGuestCapabilities.has(key)) || req.body.urlSchemes)
      return res.sendStatus(403);
    next();
  });
  registerGuestRoutes(app, {
    lingDataDir,
    lingVersion: version,
    workflowReads,
    guestNotifier: notifier,
    opencodePlugins: phoneOpenCodePlugins(),
    pluginSecretVault: phonePluginSecretVault(),
    async onGuestActivated({ guestId }) {
      if (!approvedService(await loadGuest(guestId))) await stopGuestService(guestId);
      await Promise.all([refreshPhoneOpenCodePlugins(), reconcile()]);
    },
    async onGuestDeactivated({ guestId, removed }) {
      events.delete(guestId);
      guestMarks.clearGuest(guestId);
      notices = notices.filter((notice) => notice.guestId !== guestId);
      await Promise.all([
        removed ? runtime?.instructions.remove(guestId) : undefined,
        refreshPhoneOpenCodePlugins(),
        reconcile(),
      ]);
    },
    resolveGitBinaryForSpawn() {
      throw new Error('Repository installs unavailable on phone');
    },
    resolveOptionalProjectDirectory: () => ({ directory }),
    getSmallModelService: () => import('../../web/server/lib/small-model/index.ts'),
  });
  return app;
}
