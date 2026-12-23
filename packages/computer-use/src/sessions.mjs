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

export function createSessions({ call, checkAccess, canTarget, changed }) {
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
  const clear = (disconnected = false) => { for (const id of sessions.keys()) stop(id, disconnected); };
  function arm(id, message) {
    if (!id || !message || sessions.get(id)?.message === message) return;
    stop(id);
    const session = { id, message, key: randomUUID(), controller: new AbortController(), queue: Promise.resolve(), turn: randomUUID(), windows: [] };
    session.timeout = setTimeout(() => stop(id), 30 * 60_000);
    session.timeout.unref();
    sessions.set(id, session);
  }
  function matchesWindow(windows, { pid, window_id }, label) {
    return windows?.some((w) => w.pid === pid && w.window_id === window_id && (w.app_name || String(pid)) === label);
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
      const label = window.app_name || String(pid);
      const previous = session.windows.find((item) => item.target.pid === pid && item.target.window_id === window_id && item.label === label);
      // A window borrowed by another turn must disappear from the previous turn's previews.
      for (const other of sessions.values()) {
        other.windows = other.windows.filter(({ target }) =>
          target.pid !== pid || (other === session && target.window_id !== window_id));
      }
      session.target = { pid, window_id };
      session.label = label;
      session.windows.unshift({ id: session.id, turn: session.turn, key: previous?.key ?? randomUUID(), label, target: session.target });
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
      const windows = (await run('list_windows', { pid: target.pid })).data?.windows;
      if (target !== session.target || !canTarget(target.pid) || !matchesWindow(windows, target, session.label)) {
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
        const allowed = await checkAccess(signal);
        signal.throwIfAborted();
        if (!allowed) {
          stop(sessionID);
          throw new Error('Computer control denied');
        }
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
    .map(({ id, windows, target }) => ({ id, label: windows[0]?.label, target }));
  const previews = () => Array.from(sessions.values()).flatMap((session) => session.windows);
  async function preview(id, target = sessions.get(id)?.target) {
    const session = sessions.get(id);
    const item = session?.windows.find((entry) => entry.target === target);
    if (!item) return;
    const { signal } = session.controller;
    const current = () => !signal.aborted && session.windows.includes(item);
    const capture = () => call('get_window_state', {
      ...target, include_screenshot: true, max_image_dimension: 400, include_accessibility_tree: false,
    }, signal);
    // Validate a past window before reading it. For the bound window only probe after a missed frame.
    const bound = target === session.target;
    if (bound) {
      const result = await capture().catch(() => null);
      if (!current()) return;
      if (result?.image) return result.image;
    }
    const { pid } = target;
    const windows = (await call('list_windows', { pid }, signal)).data?.windows;
    if (!current() || !Array.isArray(windows)) return;
    if (!canTarget(pid) || !matchesWindow(windows, target, item.label)) {
      session.windows = session.windows.filter((entry) => entry !== item);
      if (target === session.target) {
        session.target = undefined;
        session.label = undefined;
      }
      changed();
      return;
    }
    if (bound) return;
    const result = await capture();
    if (current()) return result.image;
  }
  async function takeover({ id, target, label }) {
    stop(id);
    if (!target) return;
    const { pid } = target;
    const windows = (await call('list_windows', { pid })).data?.windows;
    if (!canTarget(pid) || !matchesWindow(windows, target, label) || list().some((s) => s.target?.pid === pid)) return;
    await call('bring_to_front', target);
  }
  return { arm, stop, clear, execute, cancel, list, previews, preview, takeover };
}
