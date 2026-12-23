import { equal } from 'node:assert/strict';
import { test } from 'node:test';
import { acceptsMobilePairing, directAddress, relayAddress } from './address.ts';

test('only a direct Ling session can receive a one-time pairing secret', () => {
  equal(acceptsMobilePairing(401, { authenticated: false, locked: true, tunnelLocked: true }), false);
  equal(acceptsMobilePairing(200, { authenticated: true, scope: 'tunnel' }), false);
  equal(acceptsMobilePairing(200, {}), false);
  equal(acceptsMobilePairing(503, { authenticated: false, locked: true }), false);
  equal(acceptsMobilePairing(401, { authenticated: false, locked: true }), true);
  equal(acceptsMobilePairing(200, { authenticated: true, disabled: true }), true);
});

test('direct pairing only accepts secure origins or literal loopback', () => {
  equal(directAddress('https://example.org:443/'), 'https://example.org');
  equal(directAddress('http://127.0.0.1:8080'), 'http://127.0.0.1:8080');
  for (const candidate of [
    'http://192.168.1.10',
    'http://127.0.0.1.example.org',
    'https://name@example.org',
    'https://example.org/?x=1',
    'https://example.org/path',
    'not an address',
  ]) {
    equal(directAddress(candidate), undefined);
  }
});

test('a desktop relay code offers only a secure relay with a server identity', () => {
  const serverId = 'a'.repeat(43);
  const route = { serverId, relayUrl: 'wss://relay.example.org/ws' };
  equal(relayAddress(route), 'wss://relay.example.org · aaaaaaaaaa');
  equal(relayAddress({ ...route, serverId: '' }), undefined);
  equal(relayAddress({ ...route, grant: 'unsupported' }), undefined);
  for (const relayUrl of ['ws://relay.example.org', 'wss://name@relay.example.org', 'wss://relay.example.org/?x=1'])
    equal(relayAddress({ ...route, relayUrl }), undefined);
});
