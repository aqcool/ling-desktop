import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import archives from '../../electron/scripts/locked-npm-archive.cjs';
import manifest from '../package.json' with { type: 'json' };

const root = path.resolve(import.meta.dirname, '..');
const cache = path.resolve(root, '../electron/.cache/computer-use');
export const prepare = async (destination, platform, arch, devExecutable) => {
  const suffix = { darwin: '', linux: '-gnu', win32: '-msvc' }[platform];
  if (suffix === undefined || !['x64', 'arm64'].includes(arch)) throw new Error('Unsupported computer control platform');
  const triple = platform + '-' + arch + suffix;
  const install = async (name, version) => {
    const archivePath = path.join(cache, name + '-' + version + '.tgz');
    await archives.fetchLockedArchive({ name, version, archivePath });
    const target = path.join(destination, 'node_modules', name);
    archives.extractArchive(archivePath, target, { stripPackage: true });
    return JSON.parse(fs.readFileSync(path.join(target, 'package.json'), 'utf8'));
  };
  fs.mkdirSync(destination, { recursive: true });
  const sdk = await install('@trycua/cua-driver', manifest.dependencies['@trycua/cua-driver']);
  const native = '@trycua/cua-driver-' + triple;
  await install(native, sdk.optionalDependencies[native]);
  await install('@ubjs/core', sdk.dependencies['@ubjs/core']);
  const node = await install('@ubjs/node', sdk.dependencies['@ubjs/node']);
  const runtime = '@ubjs/node-' + triple;
  await install(runtime, node.optionalDependencies[runtime]);
  fs.copyFileSync(path.join(root, 'src/worker.mjs'), path.join(destination, 'worker.mjs'));
  if (platform !== 'darwin') return;
  const staging = fs.mkdtempSync(path.join(destination, '.build-'));
  try {
    const app = path.join(staging, 'Ling Computer Use.app');
    buildMacHelper(app, arch, devExecutable);
    const installed = path.join(destination, path.basename(app));
    if (fs.existsSync(installed)) {
      execFileSync('xcrun', ['swift', '-e', `import Darwin
        if renamex_np(CommandLine.arguments[1], CommandLine.arguments[2], UInt32(RENAME_SWAP)) != 0 {
          perror("Swap computer control app")
          exit(1)
        }`, app, installed]);
    } else {
      fs.renameSync(app, installed);
    }
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
};

function buildMacHelper(app, arch, devExecutable) {
  const contents = path.join(app, 'Contents');
  fs.mkdirSync(path.join(contents, 'MacOS'), { recursive: true });
  fs.mkdirSync(path.join(contents, 'Resources'), { recursive: true });
  const icons = process.env.LING_DESKTOP_CHANNEL === 'canary' ? 'icons-canary' : 'icons';
  fs.copyFileSync(path.join(root, '../electron/resources', icons, 'icon.icns'), path.join(contents, 'Resources/AppIcon.icns'));
  const plist = path.join(contents, 'Info.plist');
  fs.copyFileSync(path.join(root, 'native/macos/Info.plist'), plist);
  if (devExecutable) execFileSync('plutil', ['-insert', 'DevelopmentExecutable', '-string', devExecutable, plist]);
  execFileSync('xcrun', ['swiftc', '-O', '-target', (arch === 'arm64' ? 'arm64' : 'x86_64') + '-apple-macos13',
    path.join(root, 'native/macos/main.swift'), '-o', path.join(contents, 'MacOS/LingComputerUse')]);
  execFileSync('codesign', ['--force', '--sign', '-', app]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await prepare(process.argv[2] || path.resolve(root, '../electron/resources/computer-use'),
    process.argv[3] || process.platform, process.argv[4] || process.arch, process.argv[5]);
}
