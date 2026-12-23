import { expect, test } from 'bun:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createPhoneOpenCodePlugins } from './opencode-plugins.mjs';

test('extension options replace only contributed plugins and skills and a failed location reload is retried', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'phone-plugins-'));
  try {
    const file = path.join(root, 'managed.json');
    let entries = [{ package: '/extension-a/plugin', options: { count: 2 } }];
    let skills = ['/extension-a/skills'];
    let reads = 0;
    let failures = 0;
    let reloads = 0;
    const base = {
      plugins: ['/internal-tool'],
      skills: ['/internal-skills'],
      permissions: [{ action: 'shell', effect: 'deny' }],
    };
    const plugins = createPhoneOpenCodePlugins({
      file,
      base,
      async pluginEntries() {
        reads++;
        return entries;
      },
      async skillDirectories() {
        return skills;
      },
    });
    expect(await plugins.refresh()).toEqual({ updated: true });
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({
      ...base, plugins: [...base.plugins, ...entries], skills: [...base.skills, ...skills],
    });
    plugins.connect(async () => {
      reloads++;
      if (failures-- > 0) throw new Error('Offline');
    });
    entries = [{ package: '/extension-a/plugin', options: { count: 3 } }];
    failures = 1;
    expect(await plugins.refresh()).toEqual({ updated: false });
    expect(await plugins.retry()).toEqual({ updated: true, reloaded: true });
    expect(reloads).toBe(2);
    expect(JSON.parse(await readFile(file, 'utf8')).plugins).toEqual([...base.plugins, ...entries]);
    entries = [];
    skills = [];
    expect(await plugins.refresh()).toEqual({ updated: true, reloaded: true });
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual(base);
    const after = reads;
    expect(await plugins.retry()).toEqual({ updated: true });
    expect(reads).toBe(after);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
