import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assignInjectedEnv } from '@ling/web/server/lib/injected-env.js';

export const devModeFile = (home) => path.join(home, '.config', 'ling-desktop-dev-mode.json');

export function devDataDirectory(home, mode) {
  const root = path.join(home, '.config');
  const original = path.join(root, 'ling-dev');
  if (mode === 'shared') return path.join(root, 'ling');
  if (mode === 'separate') {
    return fs.lstatSync(original, { throwIfNoEntry: false })?.isSymbolicLink() ? path.join(root, 'ling-dev-local') : original;
  }
  if (/^ling-dev-copy-[0-9a-f-]{36}$/.test(mode)) return path.join(root, mode);
  return original;
}

export function selectedDevDirectory(home) {
  let preference;
  try {
    preference = JSON.parse(fs.readFileSync(devModeFile(home), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return devDataDirectory(home, preference?.mode);
}

export function configureDevDataDir(env, packaged, home = os.homedir()) {
  if (packaged || env.LING_DATA_DIR?.trim()) return;
  assignInjectedEnv(env, {
    LING_DATA_DIR: selectedDevDirectory(home),
  });
}
