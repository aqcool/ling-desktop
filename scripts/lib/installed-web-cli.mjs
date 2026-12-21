import fs from 'node:fs';
import path from 'node:path';

export function installedWebCli(directory) {
  const root = path.join(directory, 'node_modules', '@ling', 'web');
  let cli = path.join(root, 'bin', 'cli.js');
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    cli = path.resolve(root, manifest.bin?.ling || 'bin/cli.js');
  } catch {
    // A partial legacy install may still have a CLI that can stop its server.
  }
  return fs.existsSync(cli) ? cli : '';
}
