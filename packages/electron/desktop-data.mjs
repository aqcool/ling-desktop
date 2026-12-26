import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { injectedEnvKeys } from '@ling/web/server/lib/injected-env.js';
import { withSettingsFileLock } from '@ling/web/server/lib/settings/settings-lock.js';
import { publishSettingsFile } from '@ling/web/server/lib/settings/settings-publication.js';
import { devDataDirectory, devModeFile, selectedDevDirectory } from './dev-data-dir.mjs';
import { replaceFileWithRetry } from './windows-file-replace.mjs';

const files = ['settings.json', 'preferences.json', 'project-identities.json'];
const snapshotName = z.string().regex(/^\d{13}-[0-9a-f-]{36}\.json$/);
const document = z.looseObject({});
const backupDir = (root) => path.join(root, '.desktop-backups');
const requestFile = (root, packaged) => path.join(backupDir(root), packaged ? 'restore' : 'restore-dev');
const lock = (root, run) => withSettingsFileLock(path.join(root, 'settings.json'), run);
const absent = (error) => {
  if (error.code === 'ENOENT') return null;
  throw error;
};
const physical = async (file) => await fs.realpath(file).catch(absent) ?? path.resolve(file);
async function regular(file) {
  const stat = await fs.lstat(file).catch(absent);
  if (stat && !stat.isFile()) throw new Error('Expected a regular data file');
  return stat;
}

async function read(file) {
  if (!await regular(file)) return null;
  return JSON.parse(await fs.readFile(file, 'utf8'));
}

async function write(file, data) {
  await regular(file);
  await publishSettingsFile(file, JSON.stringify(data, null, 2), { replaceFile: replaceFileWithRetry });
}

async function ensurePrivateFolder(location) {
  await fs.mkdir(location, { recursive: true, mode: 0o700 });
  if (!(await fs.lstat(location)).isDirectory()) throw new Error('Invalid storage directory');
}

async function collect(root) {
  const data = {};
  for (const name of files) {
    const file = path.join(root, name);
    if (await regular(file)) data[name] = document.parse(await read(file));
  }
  return data;
}

async function save(root, data) {
  const id = Date.now() + '-' + randomUUID() + '.json';
  await write(path.join(backupDir(root), id), { format: 1, data });
  return id;
}

async function load(root, id) {
  const snapshot = await read(path.join(backupDir(root), snapshotName.parse(id)));
  const { data } = z.object({ format: z.literal(1), data: z.partialRecord(z.enum(files), document) }).parse(snapshot);
  if (!files.some((name) => data[name])) throw new Error('Empty snapshot');
  return data;
}

async function apply(root, data) {
  for (const name of files) {
    const file = path.join(root, name);
    if (data[name]) await write(file, data[name]);
    else if (await regular(file)) await fs.unlink(file);
  }
}

function alive(pid) {
  if (!Number.isSafeInteger(pid) || pid < 1 || pid === process.pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== 'ESRCH';
  }
}

const windowsCount = async (packaged) => {
  const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const filter = packaged
    ? 'Get-CimInstance Win32_Process -Filter "Name = \'electron.exe\'" | Where-Object { !$_.CommandLine -or $_.CommandLine -like \'*entry.mjs*\' }'
    : 'Get-CimInstance Win32_Process -Filter "Name = \'ling.exe\'"';
  const script = "$ErrorActionPreference = 'Stop'; @(" + filter + ').Count';
  const result = await promisify(execFile)(powershell, ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 4000 });
  return result.stdout.trim();
};

async function hasPeer(root, { packaged, appData, probeWindows = process.platform === 'win32' ? windowsCount : null }) {
  const dir = backupDir(root);
  for (const file of await fs.readdir(dir)) {
    if (!/^owner-\d+$/.test(file)) continue;
    const pid = Number(file.slice(6));
    if (pid === process.pid) continue;
    if (alive(pid)) return true;
    await fs.rm(path.join(dir, file), { force: true });
  }
  if (probeWindows) return await probeWindows(packaged).catch(() => null) !== '0';
  if (!appData || process.env.LING_DESKTOP_USER_DATA_DIR) return false;
  const marker = path.join(appData, packaged ? 'ling Dev' : 'ling Desktop', 'SingletonLock');
  const link = await fs.readlink(marker).catch(() => null);
  return link ? alive(Number(link.split('-').at(-1))) : false;
}

export async function registerDesktopData(directory) {
  const dir = backupDir(await physical(directory));
  await ensurePrivateFolder(dir);
  await write(path.join(dir, 'owner-' + process.pid), true);
}

export async function prepareDesktopData({ directory, version, packaged = false, appData, hmr = false, probeWindows }) {
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const root = await physical(directory);
  const dir = backupDir(root);
  await ensurePrivateFolder(dir);
  await lock(root, async () => {
    if (!hmr) await registerDesktopData(root);
    const stamp = path.join(dir, 'version');
    const request = requestFile(root, packaged);
    const restore = await read(request);
    if (restore && !await hasPeer(root, { packaged, appData, probeWindows })) {
      const data = await load(root, restore).catch(async () => {
        await fs.rename(request, path.join(dir, 'invalid-' + randomUUID()));
        return null;
      });
      if (!data) return;
      const previous = await collect(root);
      if (Object.keys(previous).length) await save(root, previous);
      try {
        await apply(root, data);
        await fs.unlink(request);
      } catch (error) {
        await apply(root, previous);
        throw error;
      }
    }
    if (!restore && await read(stamp) !== version) {
      const data = await collect(root).catch(() => null);
      if (!data) return;
      if (Object.keys(data).length) await save(root, data);
      await write(stamp, version);
    }
  });
}

async function sizes(root, names) {
  let bytes = 0;
  for (const name of names) bytes += (await regular(path.join(root, name)))?.size ?? 0;
  return bytes;
}

async function draftBytes(root) {
  let total = 0;
  const entries = await fs.readdir(root, { withFileTypes: true }).catch(absent);
  for (const entry of entries ?? []) {
    if (entry.isDirectory()) total += await draftBytes(path.join(root, entry.name));
    if (entry.isFile()) total += await sizes(root, [entry.name]);
  }
  return total;
}

export async function desktopDataCommand({ directory, packaged, version, session, shell, appData, probeWindows, env = process.env, home = os.homedir() }, { action, id }) {
  const root = await physical(directory);
  const dir = backupDir(root);
  await ensurePrivateFolder(dir);
  const installed = devDataDirectory(home, 'shared');
  const canSwitch = !packaged && (!env.LING_DATA_DIR?.trim() || injectedEnvKeys(env).has('LING_DATA_DIR'));
  const request = requestFile(root, packaged);
  const peer = () => hasPeer(root, { packaged, appData, probeWindows });
  if (action === 'open') {
    if (await shell.openPath(root)) throw new Error('Could not open data folder');
  } else if (action === 'clear') {
    await session.clearCache();
  } else if (action === 'backup') {
    await lock(root, async () => {
      const data = await collect(root);
      if (!Object.keys(data).length) throw new Error('No data to back up');
      await save(root, data);
    });
  } else if (action === 'restore') {
    await lock(root, async () => {
      if (await peer()) throw new Error('Close other instances before restoring');
      await load(root, id);
      await write(request, id);
    });
  } else if (action === 'cancel') {
    await fs.rm(request, { force: true });
  } else if (canSwitch && ['shared', 'separate', 'copy'].includes(action)) {
    if (await read(request)) throw new Error('Restore pending');
    const mode = action === 'copy' ? 'ling-dev-copy-' + randomUUID() : action;
    const target = devDataDirectory(home, mode);
    if (action === 'copy') {
      const source = await fs.realpath(installed);
      const data = await lock(source, () => collect(source));
      if (!Object.keys(data).length) throw new Error('No installed data');
      await fs.mkdir(target, { mode: 0o700 });
      try {
        await apply(target, data);
      } catch (error) {
        await fs.rm(target, { recursive: true, force: true });
        throw error;
      }
    }
    if (action === 'separate' && await physical(target) === await physical(installed)) throw new Error('Directory is shared');
    await write(devModeFile(home), { mode });
  } else if (action !== 'inspect') {
    throw new Error('Unknown data action');
  }

  const db = path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'opencode');
  const shared = await physical(installed) === root;
  const next = canSwitch ? await physical(selectedDevDirectory(home)) : root;
  const backups = (await fs.readdir(dir)).filter((file) => snapshotName.safeParse(file).success).sort().reverse();
  return {
    directory: root, version, packaged, shared, canSwitch, peer: await peer(),
    next: next === root ? null : next, restore: await read(request), backups,
    settings: await sizes(root, files).catch(() => null),
    cache: await session.getCacheSize().catch(() => null),
    database: await sizes(db, ['opencode.db', 'opencode.db-wal', 'opencode.db-shm']).catch(() => null),
    attachments: await draftBytes(path.join(root, 'session-drafts')).catch(() => null),
  };
}
