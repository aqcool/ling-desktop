import { app, BrowserWindow, nativeImage, screen, shell } from 'electron';
import path from 'node:path';
import { macHelperPath, macPermissions } from '../computer-use/src/driver.mjs';
import { computerLabels } from './computer-locales.mjs';

const channel = 'ling:computer-permission';
const panes = { accessibility: 'Accessibility', screen: 'ScreenCapture' };

export function createPermissionGuide({ directory, prepare, available, locale, resources, changed }) {
  const helper = macHelperPath(directory);
  // macOS attributes screen capture to the enclosing app. The dev helper lives outside it.
  const targets = { accessibility: helper, screen: app.isPackaged ? path.resolve(resources, '../..') : helper };
  const apps = { accessibility: path.basename(targets.accessibility), screen: path.basename(targets.screen) };
  let guide;
  let pending;
  let generation = 0;

  function close() {
    generation++;
    guide?.destroy();
    guide = undefined;
  }

  function read() {
    pending ??= prepare().then(macPermissions).finally(() => { pending = undefined; });
    return pending;
  }

  async function show(kind) {
    if (!Object.hasOwn(panes, kind)) throw new Error('Unknown permission');
    close();
    const request = generation;
    let status = await read();
    if (request !== generation || !available() || (status.accessibility && status.screen_recording)) return status;
    const icon = nativeImage.createFromPath(path.join(resources, 'icons/icon.png')).resize({ width: 160 });
    const dragIcon = icon.resize({ width: 64 });
    const root = app.getAppPath();
    const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
    const win = new BrowserWindow({
      width: 320, height: 296, x: area.x + 18, y: area.y + Math.max(0, Math.round((area.height - 296) / 2)),
      titleBarStyle: 'hiddenInset', show: false, resizable: false, minimizable: false,
      fullscreenable: false, alwaysOnTop: true, skipTaskbar: true,
      webPreferences: { preload: path.join(root, 'computer-permission.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    guide = win;
    const current = () => guide === win && !win.isDestroyed() && available();
    let timer;
    let selected = kind;
    const open = () => shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_' + panes[selected]);
    win.once('closed', () => {
      clearTimeout(timer);
      if (guide === win) guide = undefined;
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    win.webContents.ipc.on(channel, (event, action) => {
      if (!current() || event.senderFrame !== win.webContents.mainFrame) return;
      if (action === 'drag') win.webContents.startDrag({ file: targets[selected], icon: dragIcon });
      if (action === 'reveal') shell.showItemInFolder(targets[selected]);
      if (action === 'settings') void open().catch(() => {});
    });
    const present = async () => {
      const copy = computerLabels(locale());
      if (status.accessibility) selected = 'screen';
      if (status.screen_recording) selected = 'accessibility';
      win.webContents.send(channel, {
        title: copy.title, permission: copy[selected], appName: apps[selected], instruction: copy.instruction, reveal: copy.reveal,
        rtl: ['ar', 'he'].includes(locale()), icon: icon.toDataURL(),
      });
      await open();
      if (current()) win.showInactive();
    };
    const poll = async () => {
      if (!current()) return;
      const next = await read().catch(() => null);
      if (!current()) return;
      if (next && (next.accessibility !== status.accessibility || next.screen_recording !== status.screen_recording)) {
        status = next;
        changed();
        if (next.accessibility && next.screen_recording) return close();
        await present().catch(() => {});
      }
      if (current()) timer = setTimeout(poll, 1500);
    };
    try {
      await win.loadFile(path.join(root, 'computer-permission.html'));
      if (current()) await present();
      if (current()) timer = setTimeout(poll, 1500);
      return status;
    } catch (error) {
      if (guide === win) close();
      throw error;
    }
  }
  return { read, show, close, apps };
}
