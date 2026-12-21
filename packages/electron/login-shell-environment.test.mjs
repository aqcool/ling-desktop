import { expect, test } from 'bun:test';

import { applyLoginShellEnvironment } from './login-shell-environment.mjs';

test('the login shell fills variables the process lacks and never overrides its own', () => {
  const env = { LING_DATA_DIR: '/profile/data', PATH: '/usr/bin:/bin' };
  applyLoginShellEnvironment(env, { LING_ENTERPRISE_MODE: '1', LING_DATA_DIR: '/shell/data', PATH: '/opt/tools/bin:/usr/bin', ARGV0: 'zsh' }, { platform: 'darwin', homeDir: '/Users/me' });
  expect(env.LING_ENTERPRISE_MODE).toBe('1');
  expect(env.LING_DATA_DIR).toBe('/profile/data');
  expect(env.ARGV0).toBe(undefined);
  expect(env.PATH.split(':')).toContain('/opt/tools/bin');
  applyLoginShellEnvironment(env, null);
  expect(env.LING_DATA_DIR).toBe('/profile/data');
});
