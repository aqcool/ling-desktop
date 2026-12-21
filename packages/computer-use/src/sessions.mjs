import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const pointer = ['element_token', 'x', 'y'];
const fields = {
  click: pointer, double_click: pointer, right_click: pointer,
  type_text: [...pointer, 'text'],
  set_value: ['element_token', 'value'], press_key: ['key'], hotkey: ['keys'],
  scroll: [...pointer, 'direction', 'amount'],
  drag: ['from_x', 'from_y', 'to_x', 'to_y', 'duration_ms'],
};
const positive = (value) => Number.isSafeInteger(value) && value > 0;
const screenshot = { include_screenshot: true, max_image_dimension: 1440 };

export function createSessions({ call, approve, canTarget, changed }) {
  const sessions = new Map();
  let foreground = Promise.resolve();
  function stop(id, disconnected = false) {
    const session = sessions.get(id);
    if (!session) return;
    sessions.delete(id);
    session.controller.abort();
    clearTimeout(session.timeout);
    if (session.started && !disconnected) void call('end_session', { session: session.key }).catch(() => {});
    if (session.started) changed();
  }
  function revoke(directory) {
    for (const session of sessions.values()) {
      if (session.directory === directory) stop(session.id);
    }
  }
  const clear = (disconnected = false) => { for (const id of sessions.keys()) stop(id, disconnected); };
  function arm(id, message) {
    if (!id || !message || sessions.get(id)?.message === message) return;
    stop(id);
    const session = { id, message, key: randomUUID(), controller: new AbortController(), queue: Promise.resolve() };
    session.timeout = setTimeout(() => stop(id), 30 * 60_000);
    session.timeout.unref();
    sessions.set(id, session);
  }
  async function perform(session, input, signal) {
    signal.throwIfAborted();
    const run = (name, args = {}) => call(name, { ...args, session: session.key }, signal);
    const { pid, window_id } = input;
    const action = input.action === 'paste' ? 'type_text' : input.action;
    if (action === 'wait') {
      if (!positive(input.ms) || input.ms > 5000) throw new Error('Use 1–5000 ms');
      await delay(input.ms, undefined, { signal });
      return { text: 'Waited' };
    }
    if (action === 'list_apps') return run(action);
    if (action === 'list_windows') {
      if (pid !== undefined && !positive(pid)) throw new Error('Invalid pid');
      return run(action, pid === undefined ? {} : { pid });
    }
    if (action === 'launch_app') {
      if (typeof input.name !== 'string' || !/^[\p{L}\d][\p{L}\d ._-]{0,100}$/u.test(input.name)) throw new Error('Use an installed application name');
      const apps = (await run('list_apps')).data?.apps;
      if (!apps?.some((app) => app.name === input.name)) throw new Error('Choose a name from list_apps');
      return run(action, { name: input.name });
    }
    if (action === 'bind') {
      if (!positive(pid) || !positive(window_id) || !canTarget(pid)) throw new Error('Choose another application window');
      const windows = (await run('list_windows', { pid })).data?.windows;
      const window = windows?.find((item) => item.pid === pid && item.window_id === window_id);
      if (!window) throw new Error('Window closed or unavailable');
      signal.throwIfAborted();
      for (const other of sessions.values()) {
        if (other !== session && other.target?.pid === pid) throw new Error('Another session controls this application');
      }
      session.target = { pid, window_id };
      session.label = window.app_name || String(pid);
    }
    const target = session.target;
    if (!target) throw new Error('Bind a window first');
    if (action === 'bind' || action === 'state' || action === 'capture') {
      const capture = run('get_window_state', { ...target, ...screenshot, include_accessibility_tree: action !== 'capture', max_elements: 250 });
      if (action === 'bind') changed(session.id, capture);
      return capture;
    }
    if (!Object.hasOwn(fields, action)) throw new Error('Unsupported computer action');
    const args = {};
    for (const key of fields[action]) {
      if (input[key] === undefined) continue;
      const value = input[key];
      const valid = key === 'keys' ? Array.isArray(value) && value.length <= 8 && value.every((k) => typeof k === 'string' && k.length <= 48)
        : ['element_token', 'key', 'text', 'value', 'direction'].includes(key) ? typeof value === 'string' && value.length <= 16000
        : Number.isFinite(value) && value >= 0 && value <= (key === 'duration_ms' ? 3000 : 32768);
      if (!valid) throw new Error('Invalid ' + key);
      args[key] = value;
    }
    const deliver = async () => {
      signal.throwIfAborted();
      if (input.foreground === true && !await approve('foreground', session.label, signal)) throw new Error('Foreground input denied');
      const windows = (await run('list_windows', { pid: target.pid })).data?.windows;
      if (!windows?.some((w) => w.pid === target.pid && w.window_id === target.window_id && (w.app_name || String(w.pid)) === session.label)) {
        throw new Error('The bound window is no longer available');
      }
      signal.throwIfAborted();
      if (action === 'set_value') return run(action, { ...args, ...target });
      if (action === 'type_text') args.literal = true;
      return run(action, {
        ...args, ...target,
        delivery_mode: input.foreground === true ? 'foreground' : 'background',
      });
    };
    if (input.foreground !== true) return deliver();
    const task = foreground.then(deliver);
    foreground = task.catch(() => {});
    return task;
  }
  async function execute({ sessionID, messageID, directory, input, requestID }) {
    const session = sessions.get(sessionID);
    if (!session || session.message !== messageID || !directory || (session.directory && directory !== session.directory)) {
      throw new Error('Send a new message from the local Ling desktop with computer control enabled');
    }
    session.directory = directory;
    const signal = session.controller.signal;
    const run = async () => {
      signal.throwIfAborted();
      if (!session.started) {
        if (!await approve('project', directory, signal)) {
          signal.throwIfAborted();
          stop(sessionID);
          throw new Error('Computer control denied');
        }
        signal.throwIfAborted();
        await call('start_session', { session: session.key }, signal);
        signal.throwIfAborted();
        session.started = true;
        changed(session.id);
      }
      const steps = input.action === 'batch' ? input.steps : [input];
      if (!Array.isArray(steps) || !steps.length || steps.length > 12) throw new Error('Use 1–12 steps');
      const results = [];
      let image;
      for (const step of steps) {
        try {
          const result = await perform(session, step, signal);
          signal.throwIfAborted();
          results.push({ action: step.action, text: result.text?.slice(0, 20000), degraded: result.degraded, effect: result.effect });
          image = result.image;
          if (['Partial', 'Refused', 'SuspectedNoop'].includes(result.effect)) {
            return { results, image, failedStep: results.length };
          }
        } catch (error) {
          throw new Error('Completed ' + results.length + ' step(s). Check state before retrying. ' + error.message);
        }
      }
      return { results, image };
    };
    session.requests ??= new Set();
    session.requests.add(requestID);
    const task = session.queue.then(run);
    session.queue = task.catch(() => {});
    const deadline = setTimeout(() => cancel(sessionID, requestID), 170000);
    try { return await task; } finally {
      clearTimeout(deadline);
      session.requests.delete(requestID);
    }
  }
  function cancel(id, request) {
    if (sessions.get(id)?.requests?.has(request)) stop(id);
  }
  const list = () => Array.from(sessions.values()).filter((s) => s.started)
    .map(({ id, label, target }) => ({ id, label, target }));
  async function preview(id) {
    const session = sessions.get(id);
    if (!session?.target) return;
    const target = session.target;
    const result = await call('get_window_state', { ...target, ...screenshot, include_accessibility_tree: false }, session.controller.signal);
    if (sessions.get(id) === session && session.target === target) return result.image;
  }
  return { arm, stop, clear, revoke, execute, cancel, list, preview };
}
