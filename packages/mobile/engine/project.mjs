import { realpathSync } from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { createProjectConfigRuntime } from '../../web/server/lib/projects/project-config.ts';
import { createProjectIdFromPath } from '../../web/server/lib/projects/project-id.ts';
import { createProjectContextRuntime } from '../../web/server/lib/project-context/runtime.ts';
import { createMagicPromptRuntime } from '../../web/server/lib/magic-prompts/runtime.ts';

export function phoneProject(home, workspace) {
  const root = path.join(home, 'config', 'ling');
  // iOS can relocate the container. The phone has exactly one persistent workspace.
  const options = { fsPromises, path, projectsDirPath: path.join(root, 'projects'), storageIdOf: () => 'phone' };
  const config = createProjectConfigRuntime(options);
  const context = createProjectContextRuntime(options);
  const prompts = createMagicPromptRuntime({ fsPromises, path, filePath: path.join(root, 'magic-prompts.json') });
  const project = createProjectIdFromPath(workspace);
  async function checkWorkspace() {
    if ((await fsPromises.realpath(workspace)) !== workspace) throw new Error('Workspace changed');
    for (const part of ['.ling', '.ling/project.json']) {
      const file = path.join(workspace, part);
      try {
        if ((await fsPromises.lstat(file)).isSymbolicLink()) throw new Error('Invalid project location');
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
  }
  const request = async ({ resource, method, name, value }) => {
    if (resource === 'magic-prompts') {
      if (method === 'GET') return prompts.readPromptState();
      if (typeof name !== 'string' || !/^session\.[a-zA-Z0-9._-]+$/.test(name)) throw new Error('Unknown prompt');
      if (method === 'PUT' && typeof value?.text === 'string') return prompts.setOverride(name, value.text);
      if (method === 'DELETE') return prompts.resetOverride(name);
    }
    if (resource === 'project-starters') {
      await checkWorkspace();
      if (method === 'GET') return config.readProjectSetup(project);
      if (method !== 'PUT' || !Array.isArray(value?.before) || !Array.isArray(value?.next))
        throw new Error('Invalid starter update');
      const patch = { draftStarters: { expected: value.before, next: value.next } };
      if (value.scope === 'shared') return config.updateSharedProjectSetup(project, patch);
      if (value.scope === 'personal') return config.updateProjectSetup(project, patch);
    }
    if (resource === 'project-context' && method === 'GET') {
      if (name !== undefined) {
        if (typeof name !== 'string' || !name) throw new Error('Plan required');
        const plan = await context.readPlan('phone', name);
        if (!plan) throw new Error('Plan not found');
        return { id: plan.id, title: plan.title, body: plan.body };
      }
      const { notes, todos, plans, sharedPlansError } = await context.readContext('phone');
      return { notes, todos, plans, sharedPlansError };
    }
    if (resource === 'notes') {
      if (method === 'POST') {
        const { note } = await context.createNote('phone', {
          body: value.body,
          source: value.source === 'selection' ? 'selection' : 'manual',
          origin: value.origin,
        });
        return { note };
      }
      if (method === 'PATCH') {
        const { note } = await context.updateNote(
          'phone',
          name,
          { body: value.body, pinned: value.pinned },
          { expectedBody: value.expectedBody }
        );
        return { note };
      }
      if (method === 'DELETE') {
        await context.deleteNote('phone', name);
        return {};
      }
    }
    if (resource === 'todos') {
      if (method === 'POST') {
        const { context: next } = await context.createTodo('phone', { text: value.text });
        return next;
      }
      if (method === 'PATCH') {
        return context.updateTodo(
          'phone',
          name,
          { text: value.text, completed: value.completed },
          { expectedText: value.expectedText }
        );
      }
      if (method === 'DELETE') {
        await context.deleteTodo('phone', name);
        return {};
      }
    }
    throw new Error('Invalid project operation');
  };
  return { request, context };
}

let project;
export function localProject() {
  const home = process.env.HOME;
  return (project ??= phoneProject(home, path.join(realpathSync(home), 'workspace')));
}
