import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getNpmGlobalInstallPrefix, quotePosixShellArg } from './npm-install-prefix.js';
import { getNpmUpdatePermissionError } from './npm-update-permissions.js';

describe.skipIf(process.platform === 'win32')('getNpmGlobalInstallPrefix', () => {
  it('derives POSIX global prefixes and ignores checkouts, other managers, and local lib projects', () => {
    const noFiles = () => false;
    expect(getNpmGlobalInstallPrefix('/home/user/.ling/npm-global/lib/node_modules/@ling/web', noFiles))
      .toBe('/home/user/.ling/npm-global');
    expect(getNpmGlobalInstallPrefix('/usr/local/lib/node_modules/@ling/web', noFiles))
      .toBe('/usr/local');
    expect(getNpmGlobalInstallPrefix('/work/lib/node_modules/@ling/web', (file) => file === '/work/lib/package.json'))
      .toBeNull();
    expect(getNpmGlobalInstallPrefix('/work/app/node_modules/@ling/web', noFiles))
      .toBeNull();
    expect(getNpmGlobalInstallPrefix('/work/ling/packages/web', noFiles))
      .toBeNull();
    expect(getNpmGlobalInstallPrefix('/home/user/.local/share/pnpm/global/5/.pnpm/@ling+web@2.10.1/node_modules/@ling/web', noFiles))
      .toBeNull();
    expect(getNpmGlobalInstallPrefix('/home/user/.bun/install/global/node_modules/@ling/web', noFiles))
      .toBeNull();
    expect(getNpmGlobalInstallPrefix('/home/user/.volta/tools/image/packages/@ling/web/lib/node_modules/@ling/web', noFiles))
      .toBeNull();
    expect(getNpmGlobalInstallPrefix('/opt/volta-home/tools/image/packages/@ling/web/lib/node_modules/@ling/web', noFiles))
      .toBeNull();
  });

  it('quotes unsafe shell characters', () => {
    expect(quotePosixShellArg('/home/user/.ling/npm-global')).toBe('/home/user/.ling/npm-global');
    expect(quotePosixShellArg('/home/Alice Smith/.ling/npm-global')).toBe("'/home/Alice Smith/.ling/npm-global'");
    expect(quotePosixShellArg(String.raw`/home/CORP\alice/.ling/npm-global`)).toBe(String.raw`'/home/CORP\alice/.ling/npm-global'`);
    expect(quotePosixShellArg("/home/o'neil/npm")).toBe(String.raw`'/home/o'\''neil/npm'`);
  });
});

describe.skipIf(process.platform !== 'linux' || process.getuid?.() === 0)('Linux npm update permissions', () => {
  let prefix;
  let binDir;
  let scopeDir;

  beforeEach(() => {
    prefix = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-npm-update-'));
    binDir = path.join(prefix, 'bin');
    scopeDir = path.join(prefix, 'lib', 'node_modules', '@ling');
    for (const name of Object.keys(process.env)) {
      if (name.toLowerCase().startsWith('npm_config_')) vi.stubEnv(name, undefined);
    }
    vi.stubEnv('npm_config_prefix', prefix);
    vi.stubEnv('npm_config_userconfig', path.join(prefix, 'user.npmrc'));
    vi.stubEnv('npm_config_globalconfig', path.join(prefix, 'global.npmrc'));
    vi.stubEnv('npm_config_bin_links', 'false');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    for (const directory of [binDir, scopeDir]) {
      if (fs.existsSync(directory)) fs.chmodSync(directory, 0o755);
    }
    fs.rmSync(prefix, { recursive: true, force: true });
  });

  it('names the bin folder when npm must replace an existing link', () => {
    fs.mkdirSync(binDir);
    fs.mkdirSync(scopeDir, { recursive: true });
    const entry = path.join(scopeDir, 'cli.js');
    fs.writeFileSync(entry, '');
    fs.symlinkSync(entry, path.join(binDir, 'ling'));
    fs.chmodSync(binDir, 0o555);

    expect(getNpmUpdatePermissionError('npm')).toEqual({
      directory: binDir,
      message: `Can't write to ${binDir}.\nRun the update as root: sudo ling update`,
    });
  });

  it('names the package parent when bin linking is off and there is no old link', () => {
    fs.mkdirSync(binDir);
    fs.mkdirSync(scopeDir, { recursive: true });
    fs.chmodSync(binDir, 0o555);
    fs.chmodSync(scopeDir, 0o555);

    expect(getNpmUpdatePermissionError('npm')?.directory).toBe(scopeDir);
  });

  it('does not refuse when the install folders do not exist yet', () => {
    expect(getNpmUpdatePermissionError('npm')).toBeNull();
  });

  it('checks the running package prefix when npm prefix -g points to a read-only system prefix', () => {
    fs.mkdirSync(binDir);
    fs.mkdirSync(scopeDir, { recursive: true });
    const entry = path.join(scopeDir, 'cli.js');
    fs.writeFileSync(entry, '');
    fs.symlinkSync(entry, path.join(binDir, 'ling'));
    fs.chmodSync(binDir, 0o555);

    const userPrefix = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-user-npm-global-'));
    const userPackagePath = path.join(userPrefix, 'lib', 'node_modules', '@ling', 'web');
    fs.mkdirSync(path.join(userPrefix, 'bin'), { recursive: true });
    fs.mkdirSync(userPackagePath, { recursive: true });

    try {
      expect(getNpmUpdatePermissionError('npm', { packagePath: userPackagePath })).toBeNull();
      expect(getNpmUpdatePermissionError('npm', { packagePath: path.join(scopeDir, 'web') })).toEqual({
        directory: binDir,
        message: `Can't write to ${binDir}.\nRun the update as root: sudo ling update`,
      });
    } finally {
      fs.rmSync(userPrefix, { recursive: true, force: true });
    }
  });

  it.each([
    ['refuses a read-only bin without a link when only the default prefix turns bin linking off', 'default', 'bin'],
    ['skips a read-only bin without a link when the target prefix turns bin linking off', 'target', null],
  ])('%s', (_name, binLinksOffAt, deniedDirectory) => {
    const defaultPrefix = path.join(prefix, 'default');
    const targetPrefix = path.join(prefix, 'target');
    for (const name of ['npm_config_prefix', 'npm_config_globalconfig', 'npm_config_bin_links']) vi.stubEnv(name, undefined);
    fs.writeFileSync(path.join(prefix, 'user.npmrc'), `prefix=${defaultPrefix}\n`);
    for (const directory of [defaultPrefix, targetPrefix]) fs.mkdirSync(path.join(directory, 'etc'), { recursive: true });
    fs.writeFileSync(path.join(prefix, binLinksOffAt, 'etc', 'npmrc'), 'bin-links=false\n');
    const packagePath = path.join(targetPrefix, 'lib', 'node_modules', '@ling', 'web');
    fs.mkdirSync(packagePath, { recursive: true });
    binDir = path.join(targetPrefix, 'bin');
    fs.mkdirSync(binDir);
    fs.chmodSync(binDir, 0o555);

    expect(getNpmUpdatePermissionError('npm', { packagePath })?.directory ?? null)
      .toBe(deniedDirectory && path.join(targetPrefix, deniedDirectory));
  });
});
