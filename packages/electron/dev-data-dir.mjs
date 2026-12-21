import os from 'node:os';
import path from 'node:path';
import { assignInjectedEnv } from '@ling/web/server/lib/injected-env.js';

export function configureDevDataDir(env, packaged, home = os.homedir()) {
  if (packaged || env.LING_DATA_DIR?.trim()) return;
  assignInjectedEnv(env, {
    LING_DATA_DIR: path.join(home, '.config', 'ling-dev'),
  });
}
