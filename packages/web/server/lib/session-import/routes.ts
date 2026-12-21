import path from 'node:path';
import express from 'express';
import { z } from 'zod';
import { isDesktopLocalClientRequest } from '../client-auth/desktop-local-token.js';
import { LingControlError } from '../ling-control/error.js';
import type { SessionClient } from '../ling-sessions/opencode-client-contract.js';
import { OPENCODE_TRUST_REQUIRED } from '../opencode-trust/index.js';
import type { Application, RequestHandler } from '../shared/http-contracts.js';
import { getBearerTokenFromRequest } from '../ui-auth/bearer-token.js';
import { isSpaceDirectory } from '../upstreams/remote-directory.js';
import { discover, importSelected, sourceSchema } from './runtime.js';

const query = z.object({ source: sourceSchema.optional() });
const batch = z.object({
  source: sourceSchema,
  projectId: z.string().trim().min(1),
  sessionIds: z.array(z.string().regex(/^ses_[a-f0-9]{26}$/)).min(1).max(1000),
});

interface Dependencies {
  client: () => SessionClient;
  ready: () => boolean;
  local: () => boolean;
  claudeDirectory: () => string | undefined;
  projectDirectory: (id: string) => Promise<string>;
  trusted: (directory: string) => Promise<boolean>;
}

export function registerSessionImportRoutes(app: Application, deps: Dependencies) {
  const desktopOnly: RequestHandler = (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!isDesktopLocalClientRequest(getBearerTokenFromRequest(req) ?? '', req)) return res.status(403).json({ code: 'desktop_only' });
    if (!deps.ready()) return res.status(503).json({ code: 'opencode_not_ready' });
    if (!deps.local()) return res.status(503).json({ code: 'local_runtime_required' });
    next();
  };

  app.get('/api/session-import/sessions', desktopOnly, async (req, res) => {
    const input = query.safeParse(req.query);
    if (!input.success) return res.status(400).json({ code: 'invalid_source' });
    try {
      const { sources, active, items, unreadable } = await discover(input.data.source, deps.claudeDirectory());
      const sessions = Array.from(items, ([id, { title, directory, updated, archived }]) =>
        ({ id, title, directory, updated, archived })).sort((a, b) => b.updated - a.updated);
      return res.json({ sources, active, sessions, unreadable });
    } catch {
      return res.status(500).json({ code: 'history_unreadable' });
    }
  });

  app.post('/api/session-import/import', desktopOnly, express.json({ limit: '128kb' }), async (req, res) => {
    const input = batch.safeParse(req.body);
    if (!input.success) return res.status(400).json({ code: 'invalid_import' });
    const { source, sessionIds, projectId } = input.data;
    try {
      const directory = await deps.projectDirectory(projectId);
      if (!path.isAbsolute(directory) || isSpaceDirectory(directory)) return res.status(403).json({ code: 'local_project_required' });
      if (!await deps.trusted(directory)) return res.status(403).json({ code: OPENCODE_TRUST_REQUIRED });
      const ids = new Set(sessionIds);
      const listing = await discover(source, deps.claudeDirectory(), ids).catch(() => null);
      if (!listing) return res.status(500).json({ code: 'history_unreadable' });
      const { items } = listing;
      const result = await importSelected(source, items, ids, directory, deps.client(), () => !res.destroyed && deps.local());
      return res.json(result);
    } catch (error) {
      if (error instanceof LingControlError && (error.statusCode === 400 || error.statusCode === 404)) {
        return res.status(error.statusCode).json({ code: 'project_unavailable' });
      }
      return res.status(500).json({ code: 'import_failed' });
    }
  });
}
