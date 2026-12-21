import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import path from 'node:path';

async function launch(directory) {
  if (process.platform !== 'darwin') {
    const env = { ELECTRON_RUN_AS_NODE: '1' };
    for (const key of ['PATH', 'HOME', 'USER', 'USERPROFILE', 'TEMP', 'TMP', 'SystemRoot', 'WINDIR', 'APPDATA',
      'LOCALAPPDATA', 'ProgramFiles', 'ProgramFiles(x86)', 'ProgramData', 'LANG', 'LC_ALL', 'DISPLAY', 'WAYLAND_DISPLAY',
      'XAUTHORITY', 'XDG_SESSION_TYPE', 'XDG_RUNTIME_DIR', 'XDG_CURRENT_DESKTOP', 'XDG_DATA_DIRS', 'XDG_DATA_HOME',
      'DBUS_SESSION_BUS_ADDRESS', 'AT_SPI_BUS_ADDRESS', 'SWAYSOCK', 'HYPRLAND_INSTANCE_SIGNATURE']) {
      if (process.env[key] !== undefined) env[key] = process.env[key];
    }
    if (process.platform === 'linux' && env.WAYLAND_DISPLAY) env.CUA_DRIVER_RS_ENABLE_WAYLAND = '1';
    const child = spawn(process.execPath, [path.join(directory, 'worker.mjs')], {
      env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
    });
    child.on('error', () => child.stdout.destroy());
    return { input: child.stdout, output: child.stdin, close: () => child.kill() };
  }
  return launchMac(directory);
}

export const macHelperPath = (directory) => path.join(directory, 'Ling Computer Use.app');

async function launchMac(directory, ...args) {
  const folder = await mkdtemp('/tmp/ling-cua-');
  const socketPath = path.join(folder, 'worker');
  const server = createServer();
  try {
    const socket = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Computer control did not start')), 12000);
      server.on('error', reject);
      server.once('close', () => clearTimeout(timer));
      server.once('connection', resolve);
      server.listen(socketPath, () => {
        const child = spawn('/usr/bin/open', ['-g', '-n', '-W', macHelperPath(directory), '--args', socketPath, ...args], { stdio: 'ignore' });
        child.on('error', reject);
        child.on('exit', () => reject(new Error('Computer control closed')));
      });
    });
    return { input: socket, output: socket, close: () => socket.destroy() };
  } finally {
    server.close();
    await rm(folder, { recursive: true, force: true });
  }
}

export async function macPermissions(directory) {
  const { input } = await launchMac(directory, '--permissions');
  input.setTimeout(3000, () => input.destroy(new Error('Permission check timed out')));
  let reply = '';
  for await (const chunk of input) reply += chunk;
  const data = JSON.parse(reply);
  if (![true, false].includes(data?.accessibility) || ![true, false].includes(data.screen_recording)) {
    throw new Error('Invalid computer permission status');
  }
  return data;
}

export function createDriver(prepare, disconnected, open = launch) {
  let connection;
  let sequence = 0;
  const pending = new Map();
  function close() {
    const previous = connection;
    connection = undefined;
    if (!previous) return;
    void previous.then((channel) => channel.close(), () => {});
    for (const request of pending.values()) request.reject(new Error('Computer control disconnected. Check the window before retrying.'));
    pending.clear();
    disconnected();
  }
  function connect() {
    const opening = prepare().then(open);
    connection = opening;
    const lost = () => { if (opening === connection) close(); };
    opening.then(({ input, output }) => {
      input.on('error', lost);
      output.on('error', lost);
      input.on('close', lost);
      const reader = createInterface({ input });
      reader.on('error', lost);
      reader.on('line', (line) => {
        try {
          const result = JSON.parse(line);
          const request = pending.get(result.id);
          if (result.isError) request?.reject(new Error([result.errorCode, result.text].filter(Boolean).join(' ').slice(0, 1000)));
          else request?.resolve(result);
        } catch { lost(); }
      });
    }, lost);
    return opening;
  }
  async function call(name, args, signal) {
    signal?.throwIfAborted();
    const opening = connection ?? connect();
    const { output } = await opening;
    signal?.throwIfAborted();
    if (connection !== opening) throw new Error('Computer control stopped');
    const id = ++sequence;
    const cancel = (message) => {
      output.write(JSON.stringify({ id, name: 'cancel' }) + '\n');
      pending.get(id)?.reject(new Error(message));
    };
    const abort = () => cancel('Computer control stopped');
    const timer = setTimeout(cancel, 30000, 'Computer request timed out. Check the window before retrying.');
    try {
      return await new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        signal?.addEventListener('abort', abort, { once: true });
        output.write(JSON.stringify({ id, name, args }) + '\n');
      });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      pending.delete(id);
    }
  }
  return { call, close };
}
