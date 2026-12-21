// Canary uses the alternate fold-coral palette with the same tray states.
import { join } from 'node:path';
import { appIconSvg } from './geometry.mjs';
import { composeOnSquare, encodeIco, svgToPng } from './raster.mjs';

export const canaryImageOutputs = async ({ iconsDir, releaseIconsDir, images }) => {
  const icon = appIconSvg({ radius: 6, coral: true });
  const outputs = new Map([
    [join(iconsDir, 'icon.png'), await svgToPng(icon, 1024)],
    [join(iconsDir, 'app-icon.png'), await svgToPng(icon, 512)],
    [join(iconsDir, 'icon-macos.png'), await composeOnSquare({
      png: await svgToPng(icon, 824), size: 1024, inset: 100, background: { r: 0, g: 0, b: 0, alpha: 0 },
    })],
    [join(iconsDir, 'icon.ico'), encodeIco(await Promise.all([16, 20, 24, 32, 40, 48, 64, 128, 256].map(async size => ({
      size, png: await svgToPng(icon, size),
    }))))],
  ]);
  for (const [path, data] of images) {
    if (path.startsWith(join(releaseIconsDir, 'tray'))) outputs.set(path.replace(releaseIconsDir, iconsDir), data);
  }
  return outputs;
};
