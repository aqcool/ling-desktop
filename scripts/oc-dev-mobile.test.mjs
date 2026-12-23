import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

test(
  'USB deployment targets the sole USB serial and never falls back to an emulator',
  { skip: process.platform === 'win32' },
  (t) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ling-usb-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const stub = (name, body) => writeFileSync(path.join(dir, name), '#!/bin/sh\n' + body, { mode: 0o755 });
    stub('adb', '[ "$*" = "-d get-serialno" ] && echo usb-test');
    stub('bun', 'echo "launch $*"');
    const deploy = () =>
      spawnSync(
        process.execPath,
        [path.join(import.meta.dirname, 'oc-dev.mjs'), 'mobile-tools', '--mobile-task', 'android-deploy-usb'],
        {
          env: { ...process.env, PATH: dir, HOME: dir, ANDROID_HOME: '', ANDROID_SDK_ROOT: '' },
          encoding: 'utf8',
        }
      );
    const result = deploy();
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /launch run android --device usb-test/);
    for (const failure of ['exit 1', 'echo unknown', 'echo ""']) {
      stub('adb', failure);
      const blocked = deploy();
      assert.notEqual(blocked.status, 0);
      assert.doesNotMatch(blocked.stdout, /launch run/);
    }
  }
);
