import { expect, test } from 'bun:test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  beginGuestServiceHost,
  beginGuestServiceShutdown,
  getServiceStatus,
  proxyGuestServiceRequest,
  stopAllGuestServices,
  stopGuestService,
} from '../../web/server/lib/guests/service.ts';
import { stopHostCallbackListener } from '../../web/server/lib/guests/host-callback.ts';
import { launchGuestServiceWorker } from './guest-service-worker.mjs';

test('a phone service starts once for parallel requests, keeps data on restart, and stops independently', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'phone-guest-worker-'));
  const entry = path.join(root, 'service.mjs');
  await writeFile(
    entry,
    `
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
const instance = randomUUID();
const file = path.join(process.env.OPENCHAMBER_SERVICE_DATA_DIR, 'starts');
const started = fs.existsSync(file) ? Number(fs.readFileSync(file, 'utf8')) + 1 : 1;
fs.writeFileSync(file, String(started));
http.createServer((request, response) => {
  if (request.headers.authorization !== 'Bearer ' + process.env.OPENCHAMBER_SERVICE_TOKEN) {
    response.writeHead(401).end();
    return;
  }
  response.setHeader('content-type', 'application/json');
  response.end(JSON.stringify({ instance, started, secretInherited: !!process.env.TEST_PRIVATE_HOST_VALUE }));
}).listen(Number(process.env.OPENCHAMBER_SERVICE_PORT), '127.0.0.1');
`
  );
  const previous = process.env.TEST_PRIVATE_HOST_VALUE;
  process.env.TEST_PRIVATE_HOST_VALUE = 'host-only';
  beginGuestServiceHost({ launchService: launchGuestServiceWorker });
  const read = async () => {
    const result = await proxyGuestServiceRequest({
      guestId: 'phone-worker',
      packageRoot: root,
      service: { entry: 'service.mjs', runtime: 'host' },
      granted: ['service'],
      persistPath: path.join(root, 'extensions.json'),
      method: 'GET',
      path: '/ping',
    });
    expect(result.status).toBe(200);
    return JSON.parse(result.body);
  };
  try {
    const [first, concurrent] = await Promise.all([read(), read()]);
    expect(first).toEqual(concurrent);
    expect(first.started).toBe(1);
    expect(first.secretInherited).toBe(false);
    expect(getServiceStatus('phone-worker')).toBe('ready');
    await stopGuestService('phone-worker');
    expect(getServiceStatus('phone-worker')).toBe('stopped');
    const restarted = await read();
    expect(restarted.started).toBe(2);
    expect(restarted.instance).not.toBe(first.instance);
  } finally {
    if (previous === undefined) delete process.env.TEST_PRIVATE_HOST_VALUE;
    else process.env.TEST_PRIVATE_HOST_VALUE = previous;
    beginGuestServiceShutdown();
    await stopAllGuestServices();
    await stopHostCallbackListener();
    await rm(root, { recursive: true, force: true });
  }
});
