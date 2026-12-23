import assert from 'node:assert/strict';
import test from 'node:test';
import { createSessions } from './sessions.mjs';

function fixture(checkAccess = () => true, changed = () => {}, effect) {
  const calls = [];
  const windows = [1, 2, 3].map((pid) => ({ pid, window_id: pid + 10, app_name: 'App ' + pid }));
  const call = async (name, args, signal) => {
    signal?.throwIfAborted();
    calls.push({ name, ...args });
    if (name === 'list_windows') return { data: { windows } };
    if (name === 'get_window_state') return { image: { dataBase64: String(args.pid) } };
    if (name === 'press_key') throw new Error('Unconfirmed input');
    if (name === 'click' && effect) return { effect };
    return { text: name };
  };
  const sessions = createSessions({ call, checkAccess, canTarget: (pid) => pid !== 3, changed });
  const run = (sessionID, input, messageID = 'local') => sessions.execute({
    sessionID, messageID, input, directory: '/project', requestID: 'request',
  });
  const bind = (id, index) => run(id, { action: 'bind', ...windows[index] });
  sessions.arm('a', 'local');
  sessions.arm('b', 'local');
  return { sessions, calls, run, bind, windows };
}

test('invalid filters never turn into an unfiltered window list', async () => {
  const { calls, run } = fixture();
  for (const pid of [-1, 0, null, '1', 1.5]) {
    await assert.rejects(run('a', { action: 'list_windows', pid }), /pid/);
  }
  await run('a', { action: 'list_windows' });
  await run('a', { action: 'list_windows', pid: 2 });
  assert.deepEqual(calls.filter((c) => c.name === 'list_windows').map((c) => c.pid), [undefined, 2]);
});

test('binding supplies the first preview and an unused turn never resets it', async () => {
  const changes = [];
  const { sessions, bind, calls, run } = fixture(undefined, (...args) => changes.push(args));
  const result = await bind('a', 0);
  assert.equal(changes.at(-1)[0], 'a');
  assert.equal((await changes.at(-1)[1]).image, result.image);
  const count = changes.length;
  sessions.stop('b');
  assert.equal(changes.length, count);
  assert.equal(calls.filter((c) => c.name === 'get_window_state').length, 1);
  await run('a', { action: 'paste', text: 'hello' });
  const paste = calls.at(-1);
  await run('a', { action: 'type_text', text: 'hello' });
  assert.deepEqual(calls.at(-1), paste);
  assert.equal(paste.literal, true);
});

test('uncertain input reports the failed step and never executes the tail', async () => {
  for (const effect of ['Partial', 'Refused', 'SuspectedNoop']) {
    const { run, bind, calls } = fixture(undefined, undefined, effect);
    await bind('a', 0);
    const result = await run('a', { action: 'batch', steps: [
      { action: 'state' }, { action: 'click', x: 1, y: 2 }, { action: 'type_text', text: 'hello' },
    ] });
    assert.equal(result.results.at(-1).effect, effect);
    assert.equal(result.failedStep, 2);
    assert.equal(calls.some((c) => c.name === 'type_text'), false);
  }
});

test('a local prompt and a successful permission check precede driver access', async () => {
  const { calls, run } = fixture(() => false);
  await assert.rejects(run('remote', { action: 'list_apps' }), /local Ling/);
  await assert.rejects(run('a', { action: 'list_apps' }, 'remote'), /local Ling/);
  await assert.rejects(run('a', { action: 'list_apps' }), /denied/);
  assert.deepEqual(calls, []);
});

test('concurrent sessions keep their targets across preview switches and cannot inject driver options', async () => {
  const { bind, sessions, calls, run } = fixture();
  await Promise.all([bind('a', 0), bind('b', 1)]);
  await assert.rejects(bind('a', 1), /Another session/);
  await assert.rejects(bind('a', 2), /another application/);
  assert.equal((await sessions.preview('b')).dataBase64, '2');
  await run('a', { action: 'click', x: 4, y: 9, pid: 2, target: { kind: 'desktop' }, delivery_mode: 'foreground', session: 'b' });
  const click = calls.at(-1);
  assert.deepEqual(click, { name: 'click', pid: 1, window_id: 11, x: 4, y: 9, session: calls[0].session, delivery_mode: 'background' });
  sessions.stop('a');
  await assert.rejects(run('a', { action: 'capture' }));
  await bind('b', 0);
  sessions.clear();
});

test('a missing window never redirects foreground or background clicks', async () => {
  const { bind, run, calls, windows } = fixture();
  await bind('a', 0);
  windows.shift();
  await assert.rejects(run('a', { action: 'click', foreground: true }), /no longer available/);
  await assert.rejects(run('a', { action: 'click' }), /no longer available/);
  assert.ok(!calls.some((c) => c.name === 'click'));
});

test('a failed batch reports partial execution and does not replay input', async () => {
  const { bind, run, calls } = fixture();
  await bind('a', 0);
  await assert.rejects(run('a', { action: 'batch', steps: [
    { action: 'type_text', text: 'hello' }, { action: 'press_key', key: 'Return' }, { action: 'click' },
  ] }), /Completed 1 step/);
  assert.equal(calls.filter((c) => c.name === 'type_text').length, 1);
  assert.equal(calls.filter((c) => c.name === 'click').length, 0);
});

test('cancelling during the permission check prevents queued input, preserving other sessions', async () => {
  const pending = Promise.withResolvers();
  let checks = 0;
  const { bind, run, calls, sessions } = fixture(() => ++checks === 1 || pending.promise);
  await bind('b', 1);
  const tasks = [bind('a', 0), run('a', { action: 'click', foreground: true }), run('a', { action: 'click' })];
  await new Promise((resolve) => setImmediate(resolve));
  sessions.cancel('a', 'request');
  pending.resolve(true);
  await Promise.all(tasks.map((task) => assert.rejects(task)));
  await run('b', { action: 'click', x: 4, y: 5 });
  assert.deepEqual(calls.filter((c) => c.name === 'click').map((c) => c.pid), [2]);
});

test('late denial from a previous turn cannot stop its replacement', async () => {
  const first = Promise.withResolvers();
  let requests = 0;
  const { run, sessions } = fixture(() => ++requests === 1 ? first.promise : true);
  const previous = run('a', { action: 'list_windows' });
  await new Promise((resolve) => setImmediate(resolve));
  sessions.arm('a', 'next');
  first.resolve(false);
  await assert.rejects(previous);
  const response = await run('a', { action: 'list_windows' }, 'next');
  assert.equal(response.results.length, 1);
});

test('access is checked once per turn and input only takes focus when requested', async () => {
  let checks = 0;
  const { bind, run, sessions, calls } = fixture(() => {
    checks++;
    return true;
  });
  await bind('a', 0);
  const click = { action: 'click', x: 4, y: 5 };
  await run('a', { ...click, foreground: true });
  await run('a', click);
  assert.deepEqual(calls.filter((c) => c.name === 'click').map((c) => c.delivery_mode), ['foreground', 'background']);
  assert.equal(checks, 1);
  sessions.arm('a', 'next');
  await run('a', { action: 'list_apps' }, 'next');
  assert.equal(checks, 2);
});
