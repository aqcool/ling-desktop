import fs from 'node:fs/promises';
import path from 'node:path';
import { createGuestAgentContext } from '../../web/server/lib/guests/agent-context.ts';
import { extensionsPersistPath } from '../../web/server/lib/guests/persist.ts';
import { registerEmbeddedPluginSecretVault } from '../../web/server/lib/guests/plugin-secret-vault.ts';
import { writePrivateFileAtomic } from '../../web/server/lib/opencode/atomic-write.ts';
import { OpenCode } from '@opencode/client';

let vault;
let plugins;

export function phonePluginSecretVault() {
  return vault;
}

export function createPhoneOpenCodePlugins({ file, base, pluginEntries, skillDirectories }) {
  let previous;
  let reload;
  let pending = false;
  let changes = Promise.resolve();

  async function apply(checkEntries) {
    try {
      if (checkEntries || previous === undefined) {
        const extensionPlugins = await pluginEntries();
        const extensionSkills = await skillDirectories();
        const text = JSON.stringify({
          ...base,
          plugins: [...(base.plugins ?? []), ...extensionPlugins],
          skills: [...(base.skills ?? []), ...extensionSkills],
        }, null, 2) + '\n';
        const changed = previous !== text;
        // A replaced contribution can have the same path and different content.
        if (!changed && extensionPlugins.length === 0 && extensionSkills.length === 0 && !pending)
          return { updated: true };
        if (changed) writePrivateFileAtomic(file, text);
        previous = text;
        pending = !!reload;
      }
      if (pending) {
        await reload();
        pending = false;
        return { updated: true, reloaded: true };
      }
      return { updated: true };
    } catch {
      // A catalog or write failure is retried from disk. A reload failure also keeps the retry pending.
      previous = undefined;
      pending = true;
      return { updated: false };
    }
  }

  const enqueue = (checkEntries) => {
    const next = changes.then(() => apply(checkEntries || previous === undefined));
    changes = next;
    return next;
  };
  return {
    refresh: () => enqueue(true),
    retry: () => enqueue(false),
    connect: (reloadLocation) => { reload = reloadLocation; },
  };
}

export async function preparePhoneOpenCodePlugins(dataDir, key) {
  await fs.mkdir(dataDir, { recursive: true, mode: 0o700 });
  vault = registerEmbeddedPluginSecretVault(dataDir, key);
  const { relocateGuests } = await import('./guest-services.mjs');
  const persistPath = extensionsPersistPath(dataDir);
  await relocateGuests(persistPath);
  const context = createGuestAgentContext({
    persistPath,
    instructions: { forDirectory: async () => [] },
    pluginSecretVault: vault,
  });
  const base = JSON.parse(process.env.OPENCODE_CONFIG_CONTENT ?? '{}');
  const file = path.join(dataDir, 'opencode.mobile-extensions.json');
  plugins = createPhoneOpenCodePlugins({
    file, base, pluginEntries: context.pluginEntries, skillDirectories: context.skillDirectories,
  });
  if (!(await plugins.refresh()).updated) throw new Error('Could not prepare the OpenCode plugin configuration');
  process.env.OPENCODE_CONFIG = file;
  delete process.env.OPENCODE_CONFIG_CONTENT;
}

export function connectPhoneOpenCodePlugins(url, authorization, directory) {
  const sdk = OpenCode.make({
    baseUrl: url,
    headers: { authorization, 'x-opencode-directory': encodeURIComponent(directory) },
  });
  plugins?.connect(() => sdk.location.reload({ signal: AbortSignal.timeout(30000) }));
}

export function refreshPhoneOpenCodePlugins() {
  return plugins?.refresh() ?? Promise.resolve({ updated: false });
}

export function retryPhoneOpenCodePlugins() {
  return plugins?.retry() ?? Promise.resolve({ updated: false });
}

export function phoneOpenCodePlugins() {
  return {
    delivery: () => 'file',
    supportsSecrets: () => vault?.available === true,
    readGlobalEntries: () => ({ path: '', targets: [] }),
    addGlobalEntry: () => { throw new Error('OpenCode is managed by Ling'); },
    refreshManagedConfig: refreshPhoneOpenCodePlugins,
  };
}
