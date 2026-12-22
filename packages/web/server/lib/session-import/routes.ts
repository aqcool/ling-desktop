import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { z } from 'zod';
import { isDesktopLocalClientRequest } from '../client-auth/desktop-local-token.js';
import { resolvePrimaryWorktreeRoot, resolveWorktreeTopLevel } from '../git/index.js';
import { LingControlError } from '../ling-control/error.js';
import type { SessionClient } from '../ling-sessions/opencode-client-contract.js';
import { createRegisteredProjectLookup, holdsPath, toPathKey } from '../ling-sessions/project-paths.js';
import { isUnderNodesRoot } from '../nodes/paths.js';
import { OPENCODE_TRUST_REQUIRED } from '../opencode-trust/index.js';
import type { DirectoryValidation, SessionProject } from '../projects/contracts.js';
import type { Application, RequestHandler } from '../shared/http-contracts.js';
import { mapLimited } from '../shared/map-limited.js';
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
  listConfiguredProjects: () => Promise<SessionProject[]>;
  validateDirectoryPath: (directory: string) => Promise<DirectoryValidation>;
  chatRoots: string[];
  projectDirectory: (id: string) => Promise<string>;
  trusted: (directory: string) => Promise<boolean>;
}

const registeredProject = createRegisteredProjectLookup({ resolvePrimaryWorktreeRoot, resolveWorktreeTopLevel });

export function registerSessionImportRoutes(app: Application, deps: Dependencies) {
  const home = toPathKey(os.homedir());
  const chatRoots = deps.chatRoots.map(toPathKey);
  const localFolder = (directory: string) => {
    if (directory.trim() !== directory || (process.platform !== 'win32' && directory.includes('\\'))) return null;
    const key = toPathKey(directory).replace(/^\/\/\?\/(?=[A-Za-z]:\/)/, '');
    const absolute = process.platform === 'win32' ? /^[A-Za-z]:\//.test(key) : key.startsWith('/') && !key.startsWith('//');
    if (!absolute || isSpaceDirectory(key) || isUnderNodesRoot(key) || chatRoots.some(root => holdsPath(root, key))) return null;
    return key;
  };

  const originalProjects = async (items: ReadonlyMap<string, { directory: string }>) => {
    const projects = (await deps.listConfiguredProjects()).filter(project => localFolder(project.path));
    const registered = new Set(projects.map(project => toPathKey(project.path)));
    const paths = new Map<string, string>();
    const directories = new Set(Array.from(items.values(), item => item.directory));
    await mapLimited([...directories], 4, async directory => {
      if (!directory) return;
      const key = localFolder(directory);
      if (!key) return;
      const source = await deps.validateDirectoryPath(key).catch(() => null);
      if (!source?.ok) return;
      const real = localFolder(source.directory);
      if (!real) return;
      if (registered.has(real)) {
        paths.set(directory, real);
        return;
      }
      if (real === home) return;
      const project = projects.length ? await registeredProject(source.directory, projects) : null;
      if (project) {
        paths.set(directory, toPathKey(project));
        return;
      }
      const primary = await resolvePrimaryWorktreeRoot(source.directory).catch(() => null);
      const root = primary && localFolder(primary.root);
      if (root && root !== home) paths.set(directory, root);
    });
    return paths;
  };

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
      const listing = await discover(input.data.source, deps.claudeDirectory()).catch(() => null);
      if (!listing) return res.status(500).json({ code: 'history_unreadable' });
      const { sources, active, items, unreadable } = listing;
      const paths = await originalProjects(items);
      const sessions = Array.from(items, ([id, { title, directory, updated, archived }]) =>
        ({ id, title, directory, projectPath: paths.get(directory) ?? null, updated, archived })).sort((a, b) => b.updated - a.updated);
      return res.json({ sources, active, sessions, unreadable });
    } catch {
      return res.status(500).json({ code: 'list_failed' });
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
      const paths = await originalProjects(items);
      for (const [id, item] of items) {
        if (paths.get(item.directory) !== toPathKey(directory)) items.delete(id);
      }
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
