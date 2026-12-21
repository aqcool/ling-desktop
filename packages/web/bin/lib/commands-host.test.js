import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createHostCommand } from './commands-host.js';

describe('host command', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('refuses in enterprise mode before starting a server or signing in', async () => {
    vi.stubEnv('LING_ACCOUNT_API_URL', 'https://api.example.test');
    vi.stubEnv('LING_ENTERPRISE_MODE', '1');
    vi.stubEnv('LING_DATA_DIR', path.join(os.tmpdir(), 'ling-host-test-absent'));
    const serveCommand = vi.fn();
    const startupStatus = vi.fn();
    const host = createHostCommand({ serveCommand, startupStatus });

    await expect(host({ json: true })).rejects.toMatchObject({
      message: expect.stringContaining("organization's policy turns off Ling accounts"),
      exitCode: 2,
    });
    expect(serveCommand).not.toHaveBeenCalled();
    expect(startupStatus).not.toHaveBeenCalled();
  });
});
