import assert from 'node:assert/strict';
import test from 'node:test';

import {
  MIRROR_FAILURE_BACKOFF_MS,
  pickUpdaterSource,
  parseLoopbackUpdaterUrl,
  resolveUpdaterFeed,
} from './updater-feed.mjs';

const overrideEnvironment = {
  LING_E2E: '1',
  LING_UPDATER_E2E_URL: 'http://127.0.0.1:49152/updates/',
};

test('requires the complete E2E environment and embedded build-marker conjunction', () => {
  const cases = [
    {},
    { environment: overrideEnvironment },
    { environment: { LING_E2E: '1' }, testBuild: true },
    {
      environment: { LING_UPDATER_E2E_URL: overrideEnvironment.LING_UPDATER_E2E_URL },
      testBuild: true,
    },
    { environment: overrideEnvironment, testBuild: false },
  ];
  for (const input of cases) assert.equal(resolveUpdaterFeed(input), null);
});

test('accepts only credential-free loopback HTTP(S) URLs', () => {
  assert.equal(parseLoopbackUpdaterUrl('http://127.0.0.1:8080/feed'), 'http://127.0.0.1:8080/feed');
  assert.equal(parseLoopbackUpdaterUrl('https://127.255.0.1/feed/'), 'https://127.255.0.1/feed/');
  assert.equal(parseLoopbackUpdaterUrl('http://[::1]:8080/feed'), 'http://[::1]:8080/feed');

  for (const value of [
    'http://localhost:8080/feed',
    'http://0.0.0.0:8080/feed',
    'http://192.168.1.5:8080/feed',
    'https://example.com/feed',
    'file:///tmp/feed',
    'ftp://127.0.0.1/feed',
    'http://user:secret@127.0.0.1/feed',
    'http://127.0.0.1/feed?token=secret',
    'http://127.0.0.1/feed#fragment',
    'not-a-url',
  ]) assert.equal(parseLoopbackUpdaterUrl(value), null, value);
});

test('uses a generic feed only when every test-only gate is valid', () => {
  assert.deepEqual(resolveUpdaterFeed({
    environment: overrideEnvironment,
    testBuild: true,
  }), {
    provider: 'generic',
    url: 'http://127.0.0.1:49152/updates/',
  });
});

test('invalid URLs keep updates disabled even with both test gates', () => {
  for (const url of ['https://example.com/feed', 'http://localhost/feed', '']) {
    assert.equal(resolveUpdaterFeed({
      environment: { ...overrideEnvironment, LING_UPDATER_E2E_URL: url },
      testBuild: true,
    }), null);
  }
});

test('uses the mirror by default and GitHub for an hour after the mirror failed', () => {
  const now = 10 * MIRROR_FAILURE_BACKOFF_MS;
  assert.equal(pickUpdaterSource({ now }), 'mirror');
  assert.equal(pickUpdaterSource({ mirrorFailedAt: now - 1000, now }), 'github');
  assert.equal(pickUpdaterSource({ mirrorFailedAt: now - MIRROR_FAILURE_BACKOFF_MS, now }), 'mirror');
});
