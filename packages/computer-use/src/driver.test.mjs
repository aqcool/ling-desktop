import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { createDriver } from './driver.mjs';

test('one slow window cancels only its request, while a broken pipe disconnects everyone', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const input = new PassThrough();
  const output = new PassThrough();
  const sent = [];
  output.on('data', (line) => sent.push(JSON.parse(line)));
  const lost = t.mock.fn();
  const driver = createDriver(async () => '', lost, async () => ({ input, output, close: () => input.destroy() }));
  const slow = driver.call('get_window_state', { pid: 1 });
  await new Promise(setImmediate);
  t.mock.timers.tick(20000);
  const fast = driver.call('get_window_state', { pid: 2 });
  await new Promise(setImmediate);
  t.mock.timers.tick(10000);
  input.write(JSON.stringify({ id: sent[1].id, text: 'second' }) + '\n');
  await Promise.all([assert.rejects(slow, /timed out/), fast.then((data) => assert.equal(data.text, 'second'))]);
  assert.deepEqual(sent[2], { id: sent[0].id, name: 'cancel' });
  assert.equal(lost.mock.callCount(), 0);
  const next = driver.call('list_apps', {});
  await new Promise(setImmediate);
  input.destroy();
  await assert.rejects(next, /disconnected/);
  assert.equal(lost.mock.callCount(), 1);
});
