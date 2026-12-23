#!/usr/bin/env node
/**
 * Writes every logo and icon file of ling from scripts/brand/geometry.mjs.
 *
 * Usage:
 *   bun run brand:generate          write everything; on macOS also compile the app icon
 *   bun run brand:generate --check  fail if a text output (SVG, XML, inline markup,
 *                                   generated TS, Icon Composer document) is out of date
 *
 * Images are rendered with sharp; their bytes depend on the libvips build, so
 * only text outputs are checked.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';


import { FLAT_LOGO, appIconDocument, appIconSvg, flatLogoInner, flatLogoSvg, glyphSvg } from './geometry.mjs';
import { composeOnSquare, encodeIco, svgToPng } from './raster.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const at = (...parts) => join(repoRoot, ...parts);

const ELECTRON_ICONS = at('packages/electron/resources/icons');
const WEB_PUBLIC = at('packages/web/public');
const VSCODE_ASSETS = at('packages/vscode/assets');
const MOBILE_ASSETS = at('packages/mobile/assets');

const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

// ---------------------------------------------------------------------------
// Text outputs: whole files, and marked regions inside hand-written files.

const FLAT_MARK_START = '<!-- brand:flat-logo:start -->';
const FLAT_MARK_END = '<!-- brand:flat-logo:end -->';

/** In-app logo paths for a page script to animate: each tier carries its resting and lit opacity. */
const flatLogoInlineMarkup = () => flatLogoInner({ color: 'currentColor' })
  .replace(/<path data-tier="(\d)"/g, (match, i) => `${match} data-rest="${FLAT_LOGO.tierRest[i]}" data-lit="${FLAT_LOGO.tierLit[i]}"`);

const INLINE_LOGO_FILES = [
  'packages/vscode/src/webviewHtml.ts',
  'packages/web/server/lib/server-frame/static-routes-runtime.ts',
];

const replaceMarked = (source, file, markup) => {
  const start = source.indexOf(FLAT_MARK_START);
  const end = source.indexOf(FLAT_MARK_END);
  if (start < 0 || end < start) throw new Error(`${file}: missing ${FLAT_MARK_START} ... ${FLAT_MARK_END}`);
  return source.slice(0, start + FLAT_MARK_START.length) + markup + source.slice(end);
};

const flatLogoArtModule = () => "export const OPEN_CHAMBER_LOGO_ART = " + toTypeScript(FLAT_LOGO) + " as const;\n";

// A literal in the repository's style: unquoted keys, single quotes, short
// arrays of numbers on one line.
const toTypeScript = (value, indent = '') => {
  const inner = `${indent}  `;
  if (typeof value === 'string') return `'${value}'`;
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) {
    if (value.every((item) => typeof item === 'number')) return `[${value.join(', ')}]`;
    if (value.every((item) => Array.isArray(item))) return `[${value.map((item) => toTypeScript(item)).join(', ')}]`;
    return `[\n${value.map((item) => `${inner}${toTypeScript(item, inner)},`).join('\n')}\n${indent}]`;
  }
  return `{\n${Object.entries(value).map(([key, item]) => `${inner}${key}: ${toTypeScript(item, inner)},`).join('\n')}\n${indent}}`;
};

const glyphWithSchemeColors = () => glyphSvg({
  size: 32,
  color: 'currentColor',
  style: '<style>:root{color:#111111}@media (prefers-color-scheme: dark){:root{color:#f5f5f5}}</style>',
});

const desktopSvg = appIconSvg({ radius: 6 });
// Monochrome silhouette of fold-indigo. Leave the top right clear for the unread dot.
const traySvg = (opacity = 1, unseen = false) => `<svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
  <path fill-rule="evenodd" opacity="${opacity}" d="M2 3.7Q2 3 2.7 2.6L6 .8Q6.7 .4 6.7 1.3V4.7H13Q13.8 4.7 14.3 5.3L15.6 6.8Q16 7.3 16 8V16Q16 17 15 17H5Q4.3 17 3.8 16.4L2.4 14.8Q2 14.4 2 13.7ZM6.7 8.4V12Q6.7 12.8 7.5 12.8H11.6V9.2Q11.6 8.4 10.8 8.4Z"/>${unseen ? '<circle cx="14.5" cy="2" r="1.8"/>' : ''}
</svg>
`;

const textOutputs = () => {
  const files = new Map([
    [join(ELECTRON_ICONS, 'AppIcon.icon/icon.json'), `${JSON.stringify(appIconDocument(), null, 2)}\n`],
    [join(ELECTRON_ICONS, 'icon-win.svg'), desktopSvg],
    [join(ELECTRON_ICONS, 'app-icon.svg'), desktopSvg],
    [join(ELECTRON_ICONS, 'tray/tray-glyph.svg'), traySvg()],
    [join(WEB_PUBLIC, 'favicon.svg'), glyphWithSchemeColors()],
    [join(WEB_PUBLIC, 'apple-touch-icon.svg'), appIconSvg()],
    [join(WEB_PUBLIC, 'logo-dark-512x512.svg'), flatLogoSvg({ color: '#f5f5f7' })],
    [join(WEB_PUBLIC, 'logo-light-512x512.svg'), flatLogoSvg({ color: '#100f0f' })],
    [at('docs/references/badges/ling-logo-dark.svg'), flatLogoSvg({ color: '#f5f5f7', size: 100 })],
    [at('docs/references/badges/ling-logo-light.svg'), flatLogoSvg({ color: '#100f0f', size: 100 })],
    [join(VSCODE_ASSETS, 'icon.svg'), glyphSvg({ size: 24, color: 'currentColor' })],
    [join(VSCODE_ASSETS, 'icon-titlebar.svg'), glyphSvg({ size: 24, color: '#73C991' })],
    [join(VSCODE_ASSETS, 'icon-scm-titlebar.svg'), glyphSvg({ size: 24, color: '#C5C5C5' })],
    [at('packages/ui/src/components/ui/lingLogoArt.ts'), flatLogoArtModule()],
  ]);
  for (const file of INLINE_LOGO_FILES) {
    const path = at(file);
    files.set(path, replaceMarked(readFileSync(path, 'utf8'), file, flatLogoInlineMarkup()));
  }
  return files;
};

// ---------------------------------------------------------------------------
// Image outputs.


export const desktopImageOutputs = async () => {
  const images = new Map();
  const resize = (size) => svgToPng(desktopSvg, size);
  images.set(join(ELECTRON_ICONS, 'icon.png'), await resize(1024));
  const mac = await composeOnSquare({ png: await resize(824), size: 1024, background: TRANSPARENT, inset: 100 });
  images.set(join(ELECTRON_ICONS, 'icon-macos.png'), mac);
  images.set(join(ELECTRON_ICONS, 'app-icon.png'), await resize(512));
  const entries = await Promise.all([16, 20, 24, 32, 40, 48, 64, 128, 256].map(async size => ({
    size, png: await resize(size),
  })));
  images.set(join(ELECTRON_ICONS, 'icon.ico'), encodeIco(entries));

  const tray = (name, svg) => [18, 36].map(async (size) => images.set(
    join(ELECTRON_ICONS, 'tray', `trayTemplate-${name}${size === 36 ? '@2x' : ''}.png`),
    await svgToPng(svg, size),
  ));
  await Promise.all([
    ...tray('idle', traySvg()),
    ...tray('unseen', traySvg(1, true)),
    ...[0, 3, 6, 9, 12, 15].flatMap(i => tray(`breath-${String(i).padStart(2, '0')}`, traySvg(1 - i / 30))),
  ]);
  return images;
};

const imageOutputs = async () => {
  const images = await desktopImageOutputs();
  const put = (path, buffer) => images.set(path, buffer);

  put(join(ELECTRON_ICONS, 'AppIcon.icon/Assets/fold.png'), await svgToPng(appIconSvg({ background: 'none' }), 1024));
  put(join(MOBILE_ASSETS, 'icon.png'), await svgToPng(appIconSvg({ share: 0.6 }), 1024));
  put(join(MOBILE_ASSETS, 'foreground.png'), await svgToPng(appIconSvg({ share: 0.6, background: 'none' }), 1024));

  const noTile = appIconSvg({ radius: 6 });
  // Web: favicons for browsers without SVG favicons, home screen and PWA icons.
  put(join(WEB_PUBLIC, 'favicon-16.png'), await svgToPng(noTile, 16));
  put(join(WEB_PUBLIC, 'favicon-32.png'), await svgToPng(noTile, 32));
  put(join(WEB_PUBLIC, 'favicon.png'), await svgToPng(noTile, 64));
  const onTile = (share) => appIconSvg({ share });
  for (const size of [120, 152, 167, 180]) put(join(WEB_PUBLIC, `apple-touch-icon-${size}x${size}.png`), await svgToPng(onTile(0.7), size));
  put(join(WEB_PUBLIC, 'apple-touch-icon.png'), await svgToPng(onTile(0.7), 180));
  for (const size of [192, 512]) {
    put(join(WEB_PUBLIC, `pwa-${size}.png`), await svgToPng(onTile(0.7), size));
    // Maskable: the system may crop to a circle of 80% of the square.
    put(join(WEB_PUBLIC, `pwa-maskable-${size}.png`), await svgToPng(onTile(0.56), size));
  }
  put(join(WEB_PUBLIC, 'logo-dark-192x192.png'), await svgToPng(flatLogoSvg({ color: '#f5f5f7' }), 192));
  put(join(WEB_PUBLIC, 'logo-light-192x192.png'), await svgToPng(flatLogoSvg({ color: '#100f0f' }), 192));
  put(at('docs/references/badges/ling-logo-dark.png'), await svgToPng(flatLogoSvg({ color: '#f5f5f7' }), 512));

  // VS Code Marketplace and chat avatar.
  put(join(VSCODE_ASSETS, 'app-icon.png'), await svgToPng(noTile, 512));

  return images;
};

// ---------------------------------------------------------------------------

const writeFile = (path, data) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
};

const check = () => {
  const stale = [...textOutputs()].filter(([path, text]) => !existsSync(path) || readFileSync(path, 'utf8') !== text);
  if (stale.length) {
    console.error(`Out of date, run \`bun run brand:generate\`:\n${stale.map(([path]) => `  ${relative(repoRoot, path)}`).join('\n')}`);
    process.exit(1);
  }
  console.log('Brand assets are up to date.');
};

const generate = async () => {
  const layers = join(ELECTRON_ICONS, 'AppIcon.icon/Assets');
  for (const name of readdirSync(layers)) {
    if (/^(?:roof|shell|t?tier[0-2])\.png$/.test(name)) rmSync(join(layers, name));
  }
  for (const [path, text] of textOutputs()) writeFile(path, text);
  const images = await imageOutputs();
  for (const [path, buffer] of images) writeFile(path, buffer);
  console.log('Wrote brand assets.');

  // The icon sprite draws the glyph from geometry.mjs too.
  execFileSync('bun', ['run', at('scripts/generate-icon-sprite.mjs')], { stdio: 'inherit' });

  if (process.platform === 'darwin') {
    execFileSync('node', [at('packages/electron/scripts/generate-macos-icon-assets.cjs'), ELECTRON_ICONS], { stdio: 'inherit' });
  }
};

export { textOutputs };

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) check();
  else await generate();
}
