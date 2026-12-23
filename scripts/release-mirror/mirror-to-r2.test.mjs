import assert from 'node:assert/strict';
import test from 'node:test';

import { manifestFiles, planMirror, releaseVersionOf, retrying } from './mirror-to-r2.mjs';

const stable = (name) => `desktop/stable/${name}`;

test('reads every file a manifest names', () => {
  const manifest = `version: 2.7.0
files:
  - url: ling-2.7.0-mac-arm64.zip
    sha512: abc
    size: 1
  - url: 'ling-2.7.0-mac-x64.zip'
    size: 2
path: ling-2.7.0-mac-arm64.zip
releaseDate: '2026-11-08T01:46:33.163Z'
`;
  assert.deepEqual(manifestFiles(manifest), ['ling-2.7.0-mac-arm64.zip', 'ling-2.7.0-mac-x64.zip', 'ling-2.7.0-mac-arm64.zip']);
});

test('reads the release version from a package name', () => {
  assert.equal(releaseVersionOf('ling-2.7.0-win-x64.exe'), '2.7.0');
  assert.equal(releaseVersionOf('ling-2.7.0-rc.1-win-x64.exe'), null);
  assert.equal(releaseVersionOf('ling-2.7.0-123-ios-unsigned.ipa'), '2.7.0');
  assert.equal(releaseVersionOf('ling-2.7.0-arm64.zip'), '2.7.0');
  assert.equal(releaseVersionOf('latest.yml'), null);
});

test('The mirror keeps the previous release whole, deletes older files and keeps every blockmap', () => {
  const keys = ['2.6.0', '2.6.1', '2.7.0'].flatMap((version) => [stable(`ling-${version}-win-x64.exe`), stable(`ling-${version}-win-x64.exe.blockmap`)])
    .concat(stable('latest.yml'));
  assert.deepEqual(planMirror(keys, '2.7.0').remove, [stable('ling-2.6.0-win-x64.exe')]);
  // Mirroring the next release: 2.7.0 becomes the previous one and stays.
  assert.deepEqual(planMirror(keys, '2.7.1').remove, [stable('ling-2.6.0-win-x64.exe'), stable('ling-2.6.1-win-x64.exe')]);
});

test('the release the website links stays when a release in between was never published', () => {
  // 2.7.0 is live; 2.7.1 reached the mirror but was never published; now 2.7.2.
  const keys = ['2.7.0', '2.7.1'].map((version) => stable(`ling-${version}-win-x64.exe`));
  assert.deepEqual(planMirror(keys, '2.7.2', ['2.7.0']).remove, []);
  assert.deepEqual(planMirror(keys, '2.7.2').remove, [stable('ling-2.7.0-win-x64.exe')]);
});

test('an empty mirror takes the first build', () => {
  assert.deepEqual(planMirror([], '2.7.0').remove, []);
});

test('refuses a build older than one the mirror serves, and allows the same one again', () => {
  assert.match(planMirror([stable('ling-2.7.1-mac-arm64.zip')], '2.7.0').refuse, /2\.7\.1/);
  assert.deepEqual(planMirror([stable('ling-2.7.0-mac-arm64.zip')], '2.7.0').remove, []);
  assert.match(planMirror([stable('ling-2.10.0-win-x64.exe')], '2.9.0').refuse, /2\.10\.0/);
  // Nights order by day, then by run number.
});

test('an upload that fails is tried again, and the last failure comes through', () => {
  let calls = 0;
  const flaky = () => { calls += 1; if (calls < 3) throw new Error('InvalidPart'); return 'done'; };
  assert.equal(retrying(flaky, { pauseMs: 0 }), 'done');
  assert.equal(calls, 3);

  calls = 0;
  const broken = () => { calls += 1; throw new Error(`InvalidPart ${calls}`); };
  assert.throws(() => retrying(broken, { pauseMs: 0 }), /InvalidPart 3/);
  assert.equal(calls, 3);
});
