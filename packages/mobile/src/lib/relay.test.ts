import { equal } from 'node:assert/strict';
import { test } from 'node:test';
import { startRelayBridge } from '../../engine/relay.mjs';

test('the relay isolates local credentials and invalidates earlier connections', async (context) => {
  let retries = 0;
  let closed = 0;
  const bridge = await startRelayBridge(() => () => ({
    fetch(url: URL, init: RequestInit) {
      const headers = new Headers(init.headers);
      equal(headers.has('x-ling-relay'), false);
      equal(headers.has('cookie'), false);
      equal(headers.get('x-opencode-directory'), 'project');
      return new Response(url.pathname + url.search);
    },
    retry() {
      retries++;
    },
    close() {
      closed++;
    },
  }));
  context.after(() => {
    bridge.stop();
  });
  const send = (path: string, key: string, method = 'GET') =>
    fetch(bridge.url + path, {
      method,
      headers: { 'x-ling-relay': key, 'x-opencode-directory': 'project', cookie: 'example=1' },
      body: method === 'POST' ? '{}' : undefined,
    });
  const open = async () => {
    const response = await send('/relay', bridge.secret, 'POST');
    const data: unknown = await response.json();
    if (!data || typeof data !== 'object' || !('key' in data) || typeof data.key !== 'string')
      throw new Error('Missing relay capability');
    return data.key;
  };
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const first = await open();
  equal((await send('/api/session', bridge.secret)).status, 403);
  equal((await send('/other', first)).status, 403);
  equal(await (await send('/api/session?limit=1', first)).text(), '/api/session?limit=1');
  await send('/retry', first, 'POST');
  equal(retries, 1);
  const second = await open();
  equal(closed, 1);
  equal((await send('/api/session', first)).status, 403);
  equal((await send('/relay', first, 'DELETE')).status, 403);
  equal((await send('/auth/session', second)).status, 200);
  const read = () =>
    fetch(bridge.url + '/api/session', {
      headers: { 'x-ling-relay': second, 'x-opencode-directory': 'project', authorization: 'test' },
    }).then((response) => response.text());
  equal(await read(), '/api/session');
  context.mock.timers.tick(60_000);
  equal(closed, 2);
  equal(await read(), '/api/session');
  equal((await send('/relay', second, 'DELETE')).status, 204);
  equal(closed, 3);
  equal((await send('/api/session', second)).status, 403);
});

test('only the private app channel can reach the embedded session services', async (context) => {
  const bridge = await startRelayBridge(
    () => () => ({
      fetch: () => new Response('computer'),
      close() {},
    }),
    (_req: unknown, res: import('node:http').ServerResponse) => res.end('phone')
  );
  context.after(() => bridge.stop());
  const request = (path: string, key: string, method = 'GET') =>
    fetch(bridge.url + path, { method, headers: { 'x-ling-relay': key }, body: method === 'POST' ? '{}' : undefined });
  const paired: unknown = await (await request('/relay', bridge.secret, 'POST')).json();
  if (!paired || typeof paired !== 'object' || !('key' in paired) || typeof paired.key !== 'string')
    throw new Error('Missing relay capability');
  for (const path of ['/api/guests', '/api/permission-auto-accept', '/api/ling/sessions/one/metadata']) {
    equal((await request(path, '')).status, 403);
    equal(await (await request(path, bridge.secret)).text(), 'phone');
    equal(await (await request(path, paired.key)).text(), 'computer');
  }
});
