import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { cp, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { bundleOpenCodeServer } from '../../web/scripts/prepare-opencode-server.mjs';

const version = '24.22.1-0';
const hashes = {
  ios: '3fa1b8fb0720768b01c2e0dae3a17e788476e8c1613a1d9a54e206793b45326e',
  android: 'd6fd9f610fe5d81fede8f0d400c5a62723247725a19831835f15abf4f0604250',
};
const root = fileURLToPath(new URL('../modules/ling-engine/vendor/', import.meta.url));
const platform = process.argv[2];
if (!Object.hasOwn(hashes, platform)) throw new Error('Choose ios or android');
await mkdir(root, { recursive: true });
const file = 'nodejs-mobile-' + platform + '-' + version + '.zip';
const archive = path.join(root, file);
const marker = path.join(root, platform, '.sdk');
if (
  (await Bun.file(marker)
    .text()
    .catch(() => '')) !== hashes[platform]
) {
  if (!(await Bun.file(archive).exists())) {
    const response = await fetch('https://github.com/fogtape/nodejs-mobile/releases/download/v' + version + '/' + file);
    if (!response.ok) throw new Error('Unable to download the NodeMobile SDK (' + response.status + ')');
    await Bun.write(archive, response);
  }
  const hash = createHash('sha256');
  for await (const chunk of Bun.file(archive).stream()) hash.update(chunk);
  if (hash.digest('hex') !== hashes[platform]) {
    await rm(archive);
    throw new Error('NodeMobile SDK checksum mismatch');
  }
  const stage = path.join(root, platform + '-new');
  await rm(stage, { recursive: true, force: true });
  execFileSync('unzip', ['-q', archive, '-d', stage]);
  await writeFile(path.join(stage, '.sdk'), hashes[platform]);
  await rm(path.join(root, platform), { recursive: true, force: true });
  await rename(stage, path.join(root, platform));
}
const outputDir = path.join(root, 'assets', 'LingRuntime.bundle');
await bundleOpenCodeServer({
  entry: fileURLToPath(new URL('./engine.mjs', import.meta.url)),
  outputDir,
});

// The sandbox runs in a worker with an empty environment. It resolves the interpreter by URL.
const resolveWeb = createRequire(new URL('../../web/package.json', import.meta.url));
// Shared server modules resolve these runtime files outside the static bundle graph.
await cp(resolveWeb.resolve('./package.json'), path.join(outputDir, 'package.json'));
await cp(resolveWeb.resolve('./server/lib/settings/settings-registry.json'), path.join(outputDir, 'chunks', 'settings-registry.json'));
const luxonRoot = path.dirname(resolveWeb.resolve('luxon/package.json'));
const luxonTarget = path.join(outputDir, 'node_modules', 'luxon');
await mkdir(luxonTarget, { recursive: true });
await cp(path.join(luxonRoot, 'package.json'), path.join(luxonTarget, 'package.json'));
await cp(path.join(luxonRoot, 'build'), path.join(luxonTarget, 'build'), { recursive: true });
const interpreter = resolveWeb.resolve('psychoscript');
for (const [name, entry] of [
  ['psychoscript', interpreter],
  ['acorn', createRequire(interpreter).resolve('acorn')],
]) {
  const source = path.dirname(path.dirname(entry));
  const target = path.join(outputDir, 'node_modules', name);
  await mkdir(target, { recursive: true });
  await cp(path.join(source, 'package.json'), path.join(target, 'package.json'));
  await cp(path.join(source, 'dist'), path.join(target, 'dist'), { recursive: true });
}
