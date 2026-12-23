import { afterEach, beforeEach, expect, test } from 'bun:test';
import { mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { phoneProject } from './project.mjs';

let home, workspace;
beforeEach(async () => {
  home = await realpath(await mkdtemp(path.join(tmpdir(), 'ling-phone-')));
  workspace = path.join(home, 'workspace');
  await mkdir(workspace);
});
afterEach(() => rm(home, { recursive: true, force: true }));

test('the phone panel shares the project lock and records with the agent', async () => {
  const { request, context } = phoneProject(home, workspace);
  const { note } = await request({
    resource: 'notes',
    method: 'POST',
    value: { body: 'quote', source: 'selection', origin: { sessionId: 'session', messageId: 'message' } },
  });
  await context.updateNote('phone', note.id, { body: 'newer' });
  await expect(
    request({ resource: 'notes', method: 'PATCH', name: note.id, value: { expectedBody: 'quote', body: 'stale' } })
  ).rejects.toMatchObject({ status: 409 });
  const { todo } = await context.createTodo('phone', { text: 'first' });
  await request({ resource: 'todos', method: 'PATCH', name: todo.id, value: { completed: true } });
  const reopened = await phoneProject(home, workspace).request({ resource: 'project-context', method: 'GET' });
  expect(reopened.notes[0]).toMatchObject({ body: 'newer', origin: { sessionId: 'session', messageId: 'message' } });
  expect(reopened.todos[0]).toMatchObject({ id: todo.id, completed: true });
});

test('a starter write compares the old list and refuses a redirected project folder', async () => {
  const { request } = phoneProject(home, workspace);
  const next = [{ type: 'command', name: 'debug' }];
  const update = { resource: 'project-starters', method: 'PUT', value: { scope: 'personal', before: [], next } };
  expect((await request(update)).personal.draftStarters).toEqual(next);
  await expect(request(update)).rejects.toThrow();
  await symlink(home, path.join(workspace, '.ling'));
  await expect(request({ ...update, value: { ...update.value, scope: 'shared' } })).rejects.toThrow(
    'Invalid project location'
  );
});
