#!/usr/bin/env node
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { resolveBunExecutable } from '../../../scripts/lib/bun-executable.mjs';
if (!process.versions.bun) await import('./register-server-sources.mjs');
const { assignInjectedEnv, injectedEnvKeys, withoutInjectedEnv } = await import('../server/lib/injected-env.js');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webRoot = path.resolve(__dirname, '..');

export function createDevServerWatchCommand(options = {}) {
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  const bunExecutable = options.bunExecutable ?? resolveBunExecutable({ env, platform });
  const configuredPort = env.LING_PORT?.trim();
  const port = configuredPort || '3001';
  const entry = env.LING_ELECTRON_DEV === '1' && env.LING_HMR_COMPUTER_KEY ? '../electron/scripts/hmr-api.mjs' : 'server/index.js';
  const childEnv = withoutInjectedEnv(env);
  if (env.LING_ELECTRON_DEV === '1' && env.LING_ELECTRON_DEV_DATA_DIR && injectedEnvKeys(env).has('LING_DATA_DIR')) {
    assignInjectedEnv(childEnv, { LING_DATA_DIR: env.LING_ELECTRON_DEV_DATA_DIR });
  }
  delete childEnv.LING_ELECTRON_DEV_DATA_DIR;

  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error(`Invalid LING_PORT: ${port}`);
  }

  return {
    command: bunExecutable,
    args: platform === 'win32'
      ? ['--watch', entry, '--port', port]
      : [
          'x',
          'nodemon',
          '--watch',
          'server',
          '--ext',
          'js,ts',
          '--exec',
          `bun ${entry} --port ${port}`,
        ],
    spawnOptions: {
      cwd: webRoot,
      stdio: 'inherit',
      env: {
        ...childEnv,
        LING_RELAY_HOST: env.LING_RELAY_HOST || 'off',
        LING_ALLOW_DEV_ORIGINS: '1',
      },
      windowsHide: true,
    },
  };
}

export function runDevServerWatch(options = {}) {
  const runner = options.runner ?? spawn;
  const { command, args, spawnOptions } = createDevServerWatchCommand(options);
  const child = runner(command, args, spawnOptions);

  child.on('error', (error) => {
    console.error('[dev:web:server] Failed to start server watcher:', error);
    process.exitCode = 1;
  });
  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exitCode = code ?? 1;
  });
  return child;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  try {
    runDevServerWatch();
  } catch (error) {
    console.error('[dev:web:server] Unable to configure server watcher:', error);
    process.exitCode = 1;
  }
}
