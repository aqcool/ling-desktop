import { expect, test } from 'bun:test';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { extensionsPersistPath, readExtensionStore, writeExtensionStore } from '../../web/server/lib/guests/persist.ts';
import { guestServices } from './guest-services.mjs';

test('a moved container keeps the ZIP installation identity only for the registered manifest', async () => {
  const home = await realpath(await mkdtemp(path.join(tmpdir(), 'phone-guests-')));
  try {
    const dir = path.join(home, 'config', 'ling');
    const index = extensionsPersistPath(dir);
    const old = '/previous/config/ling/extensions/';
    const storageId = randomUUID();
    for (const id of ['notes', 'different']) {
      const root = path.join(dir, 'extensions', id);
      await mkdir(path.join(root, 'panel'), { recursive: true });
      await writeFile(path.join(root, 'panel', 'index.html'), '<html></html>');
      await writeFile(
        path.join(root, 'package.json'),
        JSON.stringify({
          name: 'notes',
          version: '1.0.0',
          openchamber: {
            apiVersion: 1,
            contributes: { panel: { id: 'notes', name: 'Notes', icon: 'window', entry: 'panel/index.html' } },
          },
        })
      );
    }
    await writeExtensionStore(index, {
      paths: [old + 'notes', old + 'different'],
      sources: { [old + 'notes']: 'zip', [old + 'different']: 'zip' },
      installedIds: { [old + 'notes']: 'notes', [old + 'different']: 'different' },
      storageIds: { notes: storageId },
      disabledGuests: { notes: true },
    });
    await guestServices(dir, path.join(home, 'workspace'));
    const store = await readExtensionStore(index);
    const moved = path.join(dir, 'extensions', 'notes');
    expect(store.paths).toEqual([moved, old + 'different']);
    expect(store.installedIds[moved]).toBe('notes');
    expect(store.storageIds.notes).toBe(storageId);
    expect(store.disabledGuests.notes).toBe(true);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
