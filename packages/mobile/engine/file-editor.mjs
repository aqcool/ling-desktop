import fs from 'node:fs/promises';
import path from 'node:path';
import { registerFileEditorRoutes } from '../../web/server/lib/fs/file-editor-routes.ts';

export function registerPhoneFileEditor(app, workspace) {
  registerFileEditorRoutes(app, '/api/file-editor', async (_req, requested) => {
    if (
      /[\\:\0]/.test(requested) ||
      requested.split('/').some((part) => !part || part === '.' || part === '..') ||
      (await fs.realpath(workspace)) !== workspace
    )
      throw new Error('Invalid file');
    return { root: workspace, target: path.join(workspace, requested) };
  });
}
