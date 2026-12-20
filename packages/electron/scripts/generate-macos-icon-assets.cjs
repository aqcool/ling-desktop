const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const iconName = 'AppIcon';
const iconsDir = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, '..', 'resources', 'icons');
const desktopIcon = path.join(iconsDir, 'icon-macos.png');
const outputAssetsPath = path.join(iconsDir, 'Assets.car');
const outputIcnsPath = path.join(iconsDir, 'icon.icns');

const resolveActool = () => {
  try {
    return execFileSync('xcrun', ['--find', 'actool'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    const xcodeActool = '/Applications/Xcode.app/Contents/Developer/usr/bin/actool';
    if (fs.existsSync(xcodeActool)) return xcodeActool;
    throw new Error('Unable to find actool. Install Xcode or set DEVELOPER_DIR to a full Xcode installation.');
  }
};

// LING ships a flat macOS icon. The shared Icon Composer document also serves iOS.
const desktopCatalog = (tmpDir) => {
  const catalog = path.join(tmpDir, 'Desktop.xcassets');
  const set = path.join(catalog, `${iconName}.appiconset`);
  fs.mkdirSync(set, { recursive: true });
  const info = { version: 1, author: 'xcode' };
  fs.writeFileSync(path.join(catalog, 'Contents.json'), JSON.stringify({ info }));
  const images = [];
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const filename = `icon_${size}@${scale}x.png`;
      execFileSync('sips', ['-Z', String(size * scale), desktopIcon, '--out', path.join(set, filename)]);
      images.push({ idiom: 'mac', size: `${size}x${size}`, scale: `${scale}x`, filename });
    }
  }
  fs.writeFileSync(path.join(set, 'Contents.json'), JSON.stringify({ info, images }));
  return catalog;
};

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openchamber-app-icon-'));
try {
  const sourceIconPath = fs.existsSync(desktopIcon) ? desktopCatalog(tmpDir) : path.join(iconsDir, `${iconName}.icon`);
  execFileSync(resolveActool(), [
    sourceIconPath,
    '--compile', tmpDir,
    '--app-icon', iconName,
    '--platform', 'macosx',
    '--target-device', 'mac',
    '--minimum-deployment-target', '13.0',
    '--output-partial-info-plist', path.join(tmpDir, 'partial.plist'),
  ], { stdio: 'inherit' });

  const generatedAssetsPath = path.join(tmpDir, 'Assets.car');
  if (!fs.existsSync(generatedAssetsPath)) {
    throw new Error(`actool did not generate Assets.car at ${generatedAssetsPath}`);
  }

  fs.copyFileSync(generatedAssetsPath, outputAssetsPath);
  console.log(`Generated ${outputAssetsPath}`);

  const generatedIcnsPath = path.join(tmpDir, `${iconName}.icns`);
  if (!fs.existsSync(generatedIcnsPath)) {
    throw new Error(`actool did not generate ${iconName}.icns at ${generatedIcnsPath}`);
  }
  fs.copyFileSync(generatedIcnsPath, outputIcnsPath);
  console.log(`Generated ${outputIcnsPath}`);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
