import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { devComputer, listenForDevServer } from './scripts/computer-hmr.mjs';

test('the dev desktop accepts only its paired server', async () => {
  const id = randomUUID();
  const key = randomUUID();
  let calls = 0;
  const server = listenForDevServer(id, key, ({ sessionID }) => { calls++; return sessionID; });
  try {
    await once(server, 'listening');
    await assert.rejects(devComputer(id, randomUUID())({ sessionID: 'other' }));
    assert.equal(await devComputer(id, key)({ sessionID: 'local' }), 'local');
    assert.equal(calls, 1);
  } finally {
    server.close();
  }
});
