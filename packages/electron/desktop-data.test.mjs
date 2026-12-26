import { afterEach, beforeEach, expect, test } from 'bun:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { desktopDataCommand, prepareDesktopData } from './desktop-data.mjs';
import { configureDevDataDir, selectedDevDirectory } from './dev-data-dir.mjs';

let home, directory, settings, backups, context;
const command = (action, id) => desktopDataCommand(context, { action, id });
const read = (file) => fs.readFile(file, 'utf8').then(JSON.parse);
beforeEach(async () => {
  home = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'ling-storage-')));
  directory = path.join(home, '.config', 'ling');
  backups = path.join(directory, '.desktop-backups');
  settings = path.join(directory, 'settings.json');
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(settings, '{"projects":["first"]}');
  await fs.symlink(directory, path.join(home, '.config', 'ling-dev'), 'junction');
  const env = {};
  configureDevDataDir(env, false, home);
  context = { home, env, probeWindows: null, directory: env.LING_DATA_DIR, packaged: false, version: '1', session: { getCacheSize: async () => 25 } };
  await prepareDesktopData(context);
});
afterEach(async () => {
  await fs.rm(home, { recursive: true, force: true });
});

test('first adoption and version changes snapshot settings under the real shared directory', async () => {
  await prepareDesktopData(context);
  expect(await command('inspect')).toMatchObject({ directory, shared: true, canSwitch: true, cache: 25, peer: false });
  expect((await command('inspect')).backups).toHaveLength(1);
  await prepareDesktopData({ ...context, version: '2' });
  expect((await command('inspect')).backups).toHaveLength(2);
});

test('a snapshot is private and scoped, and restore runs before next startup with an undo snapshot', async () => {
  await fs.writeFile(path.join(directory, 'relay-identity.json'), '{}');
  await fs.writeFile(path.join(directory, 'preferences.json'), '{"theme":"dark"}');
  const { backups: [id] } = await command('backup');
  const file = path.join(backups, id);
  expect(Object.keys((await read(file)).data).sort()).toEqual(['preferences.json', 'settings.json']);
  if (process.platform !== 'win32') expect((await fs.stat(file)).mode & 0o077).toBe(0);
  await fs.writeFile(settings, '{"projects":["second"]}');
  expect((await command('restore', id)).restore).toBe(id);
  expect(await read(settings)).toEqual({ projects: ['second'] });
  await prepareDesktopData(context);
  expect(await read(settings)).toEqual({ projects: ['first'] });
  const result = await command('inspect');
  expect(result.restore).toBeNull();
  expect(result.backups).toHaveLength(3);
  expect((await read(path.join(backups, result.backups[0]))).data['settings.json'].projects).toEqual(['second']);
});

test('a second writer blocks restore, including when it connects before restart', async () => {
  const id = (await command('inspect')).backups[0];
  const marker = path.join(backups, 'owner-' + process.ppid);
  await fs.writeFile(marker, 'true');
  expect((await command('inspect')).peer).toBe(true);
  await expect(command('restore', id)).rejects.toThrow('Close other instances');
  await fs.unlink(marker);
  await command('restore', id);
  await fs.writeFile(marker, 'true');
  await prepareDesktopData(context);
  expect((await command('inspect')).restore).toBe(id);
  expect((await command('cancel')).restore).toBeNull();
});

test('Windows checks for legacy writers both when scheduling and when applying a restore', async () => {
  const id = (await command('inspect')).backups[0];
  context.probeWindows = async () => '1';
  await expect(command('restore', id)).rejects.toThrow('Close other instances');
  context.probeWindows = async () => { throw new Error('process query failed'); };
  expect((await command('inspect')).peer).toBe(true);
  context.probeWindows = async () => '0';
  await command('restore', id);
  await fs.writeFile(settings, '{"projects":["new"]}');
  context.probeWindows = async () => '1';
  await prepareDesktopData(context);
  expect((await command('inspect')).restore).toBe(id);
  expect(await read(settings)).toEqual({ projects: ['new'] });
});

test('a legacy Windows writer also blocks restoring a custom data root with no default link', async () => {
  const custom = path.join(home, 'custom');
  await fs.mkdir(custom);
  await fs.writeFile(path.join(custom, 'settings.json'), '{"projects":[]}');
  await fs.unlink(context.directory);
  for (const packaged of [false, true]) {
    const runtime = { ...context, directory: custom, packaged, env: { LING_DATA_DIR: custom }, probeWindows: async () => '1' };
    await prepareDesktopData(runtime);
    const result = await desktopDataCommand(runtime, { action: 'inspect' });
    expect(result.peer).toBe(true);
    await expect(desktopDataCommand(runtime, { action: 'restore', id: result.backups[0] })).rejects.toThrow('Close other instances');
  }
});

test('independent and copied modes never replace the original symlink or an existing copy', async () => {
  const separate = await command('separate');
  expect(separate.next).toBe(path.join(home, '.config', 'ling-dev-local'));
  const first = await command('copy');
  expect(first.next).toBe(selectedDevDirectory(home));
  expect(await read(path.join(first.next, 'settings.json'))).toEqual({ projects: ['first'] });
  await fs.writeFile(settings, '{"projects":["new"]}');
  expect((await command('copy')).next).not.toBe(first.next);
  expect((await command('shared')).next).toBeNull();
  expect((await fs.lstat(context.directory)).isSymbolicLink()).toBe(true);
  expect(await read(path.join(first.next, 'settings.json'))).toEqual({ projects: ['first'] });
});

test('explicit and packaged data roots win over dev settings', async () => {
  for (const runtime of [{ ...context, packaged: true }, { ...context, env: { LING_DATA_DIR: directory } }]) {
    expect((await desktopDataCommand(runtime, { action: 'inspect' })).canSwitch).toBe(false);
    await expect(desktopDataCommand(runtime, { action: 'copy' })).rejects.toThrow();
  }
});

test('rejects path traversal, corrupted snapshots, links and unexpected keys before writing', async () => {
  const id = (await command('inspect')).backups[0];
  await expect(command('restore', '../settings.json')).rejects.toThrow();
  await fs.writeFile(path.join(backups, id), '{"format":1,"data":{"settings.json":{},"extra":{}}}');
  await expect(command('restore', id)).rejects.toThrow();
  await fs.unlink(path.join(backups, id));
  await fs.symlink(settings, path.join(backups, id));
  await expect(command('restore', id)).rejects.toThrow();
  expect(await read(settings)).toEqual({ projects: ['first'] });
});

test('measures draft attachments and database separately and clears only the HTTP cache', async () => {
  const db = path.join(home, '.local', 'share', 'opencode');
  await fs.mkdir(db, { recursive: true });
  await fs.writeFile(path.join(db, 'opencode.db'), 'db');
  await fs.writeFile(path.join(db, 'opencode.db-wal'), 'wal');
  const drafts = path.join(directory, 'session-drafts', 'draft');
  await fs.mkdir(drafts, { recursive: true });
  await fs.writeFile(path.join(drafts, 'file'), 'image');
  context.session.clearCache = async () => { context.session.getCacheSize = async () => 0; };
  expect(await command('clear')).toMatchObject({ database: 5, attachments: 5, cache: 0 });
  expect(await read(settings)).toEqual({ projects: ['first'] });
});
