import { expect, test } from 'bun:test';
import { nativeGuests, type ChatGuest } from './native-guests';
import { createNativeHost } from './native-host';

const service: ChatGuest = {
  id: 'local-service',
  storageId: '00000000-0000-4000-8000-000000000001',
  name: 'Local service',
  icon: 'icon.svg',
  entry: 'index.html',
  revision: 1,
  service: { runtime: 'host', granted: true },
  capabilities: { requested: ['service'], granted: ['service'] },
};

test('local extension events use the installed identity and current grant', async () => {
  let installed: ChatGuest = service;
  let requests = 0;
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(String(input));
    if (url.pathname === '/api/guests') return Response.json({ guests: [installed] });
    requests++;
    expect(url.pathname + url.search).toBe('/api/guests/local-service/service/events?after=6');
    return Response.json({ cursor: 7, events: [{ topic: 'updated', data: { version: 7 } }] });
  };
  const api = nativeGuests('http://127.0.0.1', fetcher, false, 'phone');
  const signal = new AbortController().signal;
  expect(await api.serviceEvents(service, '/phone', 6, signal)).toEqual({
    cursor: 7,
    events: [{ topic: 'updated', data: { version: 7 } }],
  });
  installed = { ...service, enabled: false };
  await expect(api.serviceEvents(service, '/phone', 7, signal)).rejects.toThrow('Extension changed');
  expect(requests).toBe(1);
});

test('the phone resolves extension mentions through the local host and refuses another workspace', async () => {
  const paths: string[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const path = new URL(String(input)).pathname;
    paths.push(path);
    expect(new Headers(init?.headers).get('x-opencode-directory')).toBe('%2Fphone');
    if (path.endsWith('/search')) {
      expect(JSON.parse(String(init?.body))).toEqual({ directory: '/phone', query: 'task' });
      return Response.json({
        groups: [{ guestId: 'local-service', label: 'Tasks', items: [{ id: '42', title: 'Task' }] }],
      });
    }
    expect(JSON.parse(String(init?.body))).toEqual({ id: '42' });
    return Response.json({ text: 'Current task details' });
  };
  const api = createNativeHost('http://127.0.0.1', fetcher, '/phone');
  const signal = new AbortController().signal;
  const [row] = await api.guestReferences('/phone', 'task', signal);
  expect(await api.resolveGuestReference('/phone', row, signal)).toMatchObject({
    text: 'Current task details',
    name: 'Task',
  });
  await expect(api.guestReferences('/elsewhere', 'task', signal)).rejects.toThrow('Unexpected workspace');
  expect(paths).toEqual(['/api/guests/mentions/search', '/api/guests/local-service/mentions/resolve']);
});
