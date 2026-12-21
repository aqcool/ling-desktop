import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it, vi } from 'vitest';
import { assertAuthenticatedNetworkExposure } from './cli-network.js';

const entrypoint = fileURLToPath(new URL('../../../../scripts/docker-entrypoint.sh', import.meta.url));

it.skipIf(process.platform === 'win32').each([
  ['no source', {}, 'unset', 'unset'],
  ['canonical and legacy', { LING_UI_PASSWORD: 'canonical', UI_PASSWORD: 'legacy' }, 'canonical', 'unset'],
  ['legacy only', { UI_PASSWORD: 'legacy' }, 'legacy', 'unset'],
  ['blank legacy', { UI_PASSWORD: '' }, '', 'unset'],
  ['file only', { LING_UI_PASSWORD_FILE: 'fixture' }, 'unset', 'fixture'],
])('passes %s to the Docker CLI without a password argument', (_source, options, password, filePath) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'docker-entrypoint-'));
  try {
    const marker = path.join(dir, '.ling-container-server');
    writeFileSync(marker, 'stale health target\n');
    writeFileSync(path.join(dir, 'fixture'), 'example-file-password\n');
    for (const command of ['mkdir', 'chmod', 'ssh-keygen', 'cat']) {
      writeFileSync(path.join(dir, command), '#!/bin/sh\nexit 0\n', { mode: 0o700 });
    }
    // The entrypoint uses a fixed container home; never remove a host file.
    writeFileSync(path.join(dir, 'rm'), `#!/bin/sh
set -eu
test "$#" -eq 2 && test "$1" = -f && test "$2" = /home/ling/.ling-container-server || exit 1
test -f ./.ling-container-server
/bin/rm -- ./.ling-container-server
printf 'cleanup %s %s\\n' "$1" "$2" >&2
`, { mode: 0o700 });
    symlinkSync(process.execPath, path.join(dir, 'node'));
    writeFileSync(path.join(dir, 'bun'), `#!/bin/sh
if [ -e ./.ling-container-server ]; then
  echo 'stale health marker at CLI startup' >&2
  exit 1
fi
printf 'cli argc=%s argv=%s password=<%s> file=<%s>\\n' "$#" "$*" "\${LING_UI_PASSWORD-unset}" "\${LING_UI_PASSWORD_FILE-unset}" >&2
if [ "$2" = --json ]; then
  printf '%s\\n' '{"port":31991,"messages":[]}'
fi
`, { mode: 0o700 });

    const result = spawnSync('/bin/sh', [entrypoint], {
      cwd: dir,
      env: { PATH: dir, ...options },
      encoding: 'utf8',
    });
    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(marker)).toBe(false);
    expect(result.stderr.split('\n').filter((line) => /^(cleanup|cli) /.test(line))).toEqual([
      'cleanup -f /home/ling/.ling-container-server',
      `cli argc=2 argv=packages/web/build/bin/cli.js --json password=<${password}> file=<${filePath}>`,
      `cli argc=4 argv=packages/web/build/bin/cli.js logs --port 31991 password=<${password}> file=<${filePath}>`,
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it.each(['', ' \t\n', '\u00a0'])('refuses a blank environment password (%j) even with the LAN override', (password) => {
  vi.stubEnv('LING_INJECTED_ENV', undefined);
  vi.stubEnv('LING_ALLOW_UNAUTHENTICATED_LAN', 'true');
  vi.stubEnv('LING_UI_PASSWORD', password);
  try {
    expect(() => assertAuthenticatedNetworkExposure({ host: '0.0.0.0' })).toThrow(/LING_UI_PASSWORD is blank/);
    vi.stubEnv('LING_UI_PASSWORD', undefined);
    expect(() => assertAuthenticatedNetworkExposure({ host: '0.0.0.0' })).not.toThrow();
  } finally {
    vi.unstubAllEnvs();
  }
});
