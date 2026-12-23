import { expect, spyOn, test } from 'bun:test';
import { createNativeHost } from './native-host';
import { createProjectIdFromPath } from '../projectId';
import { guestKnowledge, guestPlan, guestShellHistory } from './native-guest-reads';

test('a frame cannot read another project or claim a partial knowledge snapshot is complete', async () => {
  const directory = '/phone';
  const projectId = createProjectIdFromPath(directory);
  const signal = new AbortController().signal;
  let reads = 0;
  const api = {
    guestKnowledge: async () => {
      reads++;
      return { plans: [{ id: 'a', title: 'Plan', createdAt: 1 }], todos: [], sharedPlansError: 'unavailable' };
    },
  };
  await expect(guestKnowledge(api, directory, { projectId: 'other' }, signal)).rejects.toThrow('Different project');
  await expect(guestPlan(api, directory, projectId, '../a', signal)).rejects.toThrow('Invalid plan');
  expect(reads).toBe(0);
  const page = await guestKnowledge(api, directory, { projectId }, signal);
  expect(page.complete).toBe(false);
  expect(page.plans[0]?.id).toBe('a');
});

test('shell exits survive polling gaps and remain scoped to the owning session', () => {
  const history = guestShellHistory();
  const shell = { id: 'a', sessionID: 'one', command: 'echo', startedAt: 1, background: true };
  const empty = { shells: [], ended: [] };
  history.snapshot({ shells: [shell, { ...shell, id: 'b', sessionID: 'two' }], ended: [] });
  history.stopped('b');
  expect(history.snapshot(empty, 'one').ended.map((row) => row.status)).toEqual(['unknown']);
  expect(history.snapshot(empty, 'two').ended.map((row) => row.status)).toEqual(['stopped']);
  expect(
    history.snapshot({ ...empty, ended: [{ ...shell, status: 'exited', exit: 0, endedAt: 3 }] }, 'one').ended[0]?.exit
  ).toBe(0);
});

test('guest worktrees omit integration checkouts and preserve missing directories', async () => {
  const fetch = spyOn(globalThis, 'fetch').mockImplementation(async () =>
    Response.json({
      projects: [
        {
          directory: '/work',
          worktrees: [
            { path: '/work' },
            { path: '/merge', integrateCheckout: true },
            { path: '/gone', branch: 'refs/heads/old', prunable: true },
          ],
        },
      ],
    })
  );
  try {
    const api = createNativeHost('https://host.test', globalThis.fetch);
    expect(await api.guestWorktrees('/work', new AbortController().signal)).toEqual([
      { directory: '/gone', name: 'gone', branch: 'old', status: 'missing' },
    ]);
  } finally {
    fetch.mockRestore();
  }
});

test('private lead reviews cannot appear as a chat or be opened by an extension', async () => {
  const hidden = {
    id: 'private',
    time: {},
    location: { directory: '/work' },
    metadata: { hidden: true, ling: { kind: 'lead-review' } },
  };
  const fetch = spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const path = new URL(typeof input === 'string' ? input : 'url' in input ? input.url : input.href).pathname;
    return path.endsWith('/private')
      ? Response.json({ data: hidden })
      : Response.json({
          data: [hidden, { id: 'visible', time: {}, location: hidden.location }],
          cursor: { next: null },
        });
  });
  try {
    const api = createNativeHost('https://host.test', globalThis.fetch);
    const signal = new AbortController().signal;
    expect((await api.list(signal)).items.map((row) => row.id)).toEqual(['visible']);
    await expect(api.lookup('private', signal)).rejects.toThrow('Session unavailable');
  } finally {
    fetch.mockRestore();
  }
});
