import { afterEach, mock, spyOn, test } from 'bun:test';
import assert from 'node:assert/strict';

import { checkDetachedDesktopUpdate } from './detached-update.mjs';
import * as updaterFeed from '../updater-feed.mjs';

const feedUrl = 'https://downloads.example.com/';

afterEach(() => mock.restore());

const serve = (manifests) => {
  spyOn(updaterFeed, 'resolveUpdaterFeed').mockReturnValue({ provider: 'generic', url: feedUrl });
  const requests = [];
  spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    requests.push({ url, method: init?.method ?? 'GET', body: init?.body });
    const version = manifests[url];
    return version
      ? new Response(`version: ${version}\nfiles: []\nreleaseDate: '2026-12-18T20:17:09.683Z'\n`)
      : new Response('', { status: 404 });
  });
  return requests;
};

const linux = { platform: 'linux', architecture: 'x64' };

test('offers the desktop release without asking npm or reporting usage', async () => {
  const requests = serve({ [`${feedUrl}latest-linux.yml`]: '2.10.0' });
  assert.deepEqual(await checkDetachedDesktopUpdate({ ...linux, currentVersion: '2.9.1' }), {
    available: true,
    currentVersion: '2.9.1',
    version: '2.10.0',
    body: null,
    date: '2026-12-18T20:17:09.683Z',
    installBlocked: 'desktop-host',
  });
  assert.equal(requests.some(({ url }) => url.includes('npm') || url.includes('/update/check')), false);
  assert.equal(requests.every(({ method, body }) => method === 'GET' && body === undefined), true);
});

test('does not offer an update without a configured feed', async () => {
  assert.deepEqual(await checkDetachedDesktopUpdate({ ...linux, currentVersion: '2.10.0' }), {
    available: false, currentVersion: '2.10.0', version: null,
  });
});

test('does not offer an older release', async () => {
  serve({ [`${feedUrl}latest-linux.yml`]: '2.10.0' });
  assert.equal((await checkDetachedDesktopUpdate({ ...linux, currentVersion: '2.11.0' })).available, false);
});

test('reads the manifest of the installed platform and architecture', async () => {
  const requests = serve({});
  for (const [platform, architecture, manifest] of [
    ['linux', 'x64', 'latest-linux.yml'],
    ['linux', 'arm64', 'latest-linux-arm64.yml'],
    ['darwin', 'arm64', 'latest-mac.yml'],
    ['win32', 'x64', 'latest.yml'],
    ['win32', 'arm64', 'latest-arm64.yml'],
  ]) {
    requests.length = 0;
    await assert.rejects(checkDetachedDesktopUpdate({ platform, architecture, currentVersion: '2.9.1' }));
    assert.deepEqual(requests.map(({ url }) => url), [`${feedUrl}${manifest}`]);
  }
});

test('reports a missing release', async () => {
  serve({});
  await assert.rejects(
    checkDetachedDesktopUpdate({ ...linux, currentVersion: '2.10.0' }),
    /^Error: Unable to check for updates \(HTTP 404\)$/,
  );
});

test('a manifest without a version is a failed check', async () => {
  serve({});
  spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('<html>Sign in</html>'));
  await assert.rejects(checkDetachedDesktopUpdate({ ...linux, currentVersion: '2.10.0' }), /no version/);
});
