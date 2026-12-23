import { test, expect } from 'bun:test';
import { spaceManager, runningSpace, spaceActions, type SpaceRow } from './native-spaces';
const row: SpaceRow = {
  id: '123abc456def',
  name: 'work',
  projectDirectory: '/repo',
  directory: '/spaces/123abc456def/repo',
  placeId: 'local',
  state: 'running',
  grants: [],
  needsAccess: [],
};

test('invalid directories do not hide healthy spaces and stopped spaces cannot be entered', async () => {
  const api = spaceManager(async () => ({ spaces: [row, { ...row, id: '000000000000' }] }));
  const inventory = await api.list(new AbortController().signal);
  expect(inventory.partial).toBe(true);
  expect(inventory.rows).toEqual([row]);
  expect(runningSpace({ ...row, state: 'exited' })).toBeUndefined();
  expect(spaceActions({ ...row, state: 'exited' })).toEqual(['start', 'remove']);
  expect(spaceActions({ ...row, damage: 'gatekeeper_gone' })).toEqual(['stop', 'remove']);
});

test('deletion is refused when the space has changed and never retries by discarding chats', async () => {
  const calls: string[] = [];
  const api = spaceManager(async (path, _signal, method) => {
    calls.push(method ?? 'GET');
    return { spaces: [{ ...row, state: 'exited' }] };
  });
  await expect(api.change(row, 'remove', new AbortController().signal)).rejects.toThrow('Space changed');
  expect(calls).toEqual(['GET']);
});
