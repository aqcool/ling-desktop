import { describe, expect, it } from 'vitest';

import { createDevServerWatchCommand } from './dev-server-watch.mjs';

describe('createDevServerWatchCommand', () => {
  it('preserves the injected desktop dev data directory for the HMR server', () => {
    const command = createDevServerWatchCommand({
      platform: 'linux', bunExecutable: 'bun',
      env: {
        LING_ELECTRON_DEV: '1',
        LING_DATA_DIR: '/dev-data',
        LING_ELECTRON_DEV_DATA_DIR: '/dev-data',
        LING_INJECTED_ENV: 'LING_DATA_DIR,LING_UI_PASSWORD',
        LING_UI_PASSWORD: 'secret',
      },
    });
    expect(command.spawnOptions.env.LING_DATA_DIR).toBe('/dev-data');
    expect(command.spawnOptions.env.LING_INJECTED_ENV).toBe('LING_DATA_DIR');
    expect(command.spawnOptions.env.LING_UI_PASSWORD).toBeUndefined();
    expect(command.spawnOptions.env.LING_ELECTRON_DEV_DATA_DIR).toBeUndefined();
  });

  it('retains an explicitly supplied desktop data directory without marking it injected', () => {
    const command = createDevServerWatchCommand({
      platform: 'linux', bunExecutable: 'bun',
      env: {
        LING_ELECTRON_DEV: '1',
        LING_DATA_DIR: '/custom',
        LING_ELECTRON_DEV_DATA_DIR: '/custom',
      },
    });
    expect(command.spawnOptions.env.LING_DATA_DIR).toBe('/custom');
    expect(command.spawnOptions.env.LING_INJECTED_ENV).toBeUndefined();
    expect(command.spawnOptions.env.LING_ELECTRON_DEV_DATA_DIR).toBeUndefined();
  });
  it('uses the package default port and disables relay hosting by default', () => {
    const command = createDevServerWatchCommand({
      platform: 'win32',
      env: {},
      bunExecutable: '/opt/bun/bin/bun',
    });

    expect(command.command).toBe('/opt/bun/bin/bun');
    expect(command.args).toEqual(['--watch', 'server/index.js', '--port', '3001']);
    expect(command.spawnOptions.env.LING_RELAY_HOST).toBe('off');
    expect(command.spawnOptions.windowsHide).toBe(true);
  });

  it('passes the configured port and relay host to the Bun watcher', () => {
    const command = createDevServerWatchCommand({
      platform: 'win32',
      env: {
        LING_PORT: '58992',
        LING_RELAY_HOST: 'relay.example.test',
      },
      bunExecutable: 'C:\\Tools\\Bun\\bun.exe',
    });

    expect(command.args).toEqual(['--watch', 'server/index.js', '--port', '58992']);
    expect(command.spawnOptions.env.LING_RELAY_HOST).toBe('relay.example.test');
  });

  it('rejects an invalid configured port before spawning', () => {
    expect(() => createDevServerWatchCommand({
      platform: 'win32',
      env: { LING_PORT: 'not-a-port' },
      bunExecutable: 'bun',
    })).toThrow(/Invalid LING_PORT/);
  });

  it('watches JavaScript and TypeScript server changes outside Windows', () => {
    const command = createDevServerWatchCommand({
      platform: 'linux',
      env: { LING_PORT: '4200' },
      bunExecutable: '/opt/bun/bin/bun',
    });

    expect(command.command).toBe('/opt/bun/bin/bun');
    expect(command.args).toEqual([
      'x',
      'nodemon',
      '--watch',
      'server',
      '--ext',
      'js,ts',
      '--exec',
      'bun server/index.js --port 4200',
    ]);
  });

  it('drops what an Ling app put into the shell and keeps the user\'s own exports', () => {
    const command = createDevServerWatchCommand({
      platform: 'linux',
      env: {
        PATH: '/usr/bin',
        LING_PORT: '4200',
        LING_UI_PASSWORD: 'desktop-secret',
        LING_RUNTIME: 'desktop',
        OPENCODE_PASSWORD: 'theirs',
        LING_INJECTED_ENV: 'LING_UI_PASSWORD,LING_RUNTIME',
      },
      bunExecutable: 'bun',
    });

    const { env } = command.spawnOptions;
    expect(env).not.toHaveProperty('LING_UI_PASSWORD');
    expect(env).not.toHaveProperty('LING_RUNTIME');
    expect(env).not.toHaveProperty('LING_INJECTED_ENV');
    expect(env).toMatchObject({ PATH: '/usr/bin', LING_PORT: '4200', OPENCODE_PASSWORD: 'theirs' });
  });
});
