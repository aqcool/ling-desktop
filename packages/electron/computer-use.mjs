import { app, BrowserWindow, dialog, ipcMain, nativeImage } from 'electron';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createDriver } from '../computer-use/src/driver.mjs';
import { createSessions } from '../computer-use/src/sessions.mjs';
import { computerLabels } from './computer-locales.mjs';
import { createPermissionGuide } from './computer-permission.mjs';

export function createComputerUse({ mainWindow, local, locale, resources, refreshTools }) {
  const preferences = path.join(app.getPath('userData'), 'computer-use.json');
  let config = { enabled: false, projects: [] };
  let refreshFailed = false;
  async function syncTools() {
    try {
      await refreshTools();
      refreshFailed = false;
    } catch {
      refreshFailed = true;
    }
  }
  try {
    const saved = JSON.parse(fs.readFileSync(preferences, 'utf8'));
    if (typeof saved.enabled === 'boolean' && Array.isArray(saved.projects)) config = saved;
  } catch (error) {
    if (error.code !== 'ENOENT') config.enabled = false;
  }
  const save = (next) => {
    fs.writeFileSync(preferences + '.tmp', JSON.stringify(next), { mode: 0o600 });
    fs.renameSync(preferences + '.tmp', preferences);
    config = next;
  };
  const available = () => config.enabled && local();
  const directory = path.join(app.isPackaged ? resources : app.getPath('userData'), 'computer-use');
  let preparing;
  async function prepareDriver() {
    if (app.isPackaged) return directory;
    const script = path.resolve(app.getAppPath(), '../computer-use/scripts/prepare.mjs');
    const { prepare } = await import(pathToFileURL(script).href);
    preparing ??= prepare(directory, process.platform, process.arch, process.execPath)
      .catch((error) => { preparing = undefined; throw error; });
    await preparing;
    return directory;
  }
  const guide = process.platform === 'darwin' && createPermissionGuide({
    prepare: prepareDriver, available, locale, resources,
    changed: () => mainWindow().webContents.send('ling:emit', { event: 'ling:computer-permissions' }),
  });
  const driver = createDriver(prepareDriver, () => sessions.clear(true));
  let preview;
  let selected;
  let stream;
  let hidden = false;
  const channel = 'ling:computer-preview';
  const labels = () => computerLabels(locale());
  const sessions = createSessions({
    call: driver.call, changed,
    canTarget: (pid) => pid !== process.pid && !app.getAppMetrics().some((p) => p.pid === pid),
    async approve(kind, value, signal) {
      if (!available()) return false;
      if (guide && kind === 'project') {
        const grants = await guide.read();
        signal.throwIfAborted();
        if (!available() || !grants.accessibility || !grants.screen_recording) {
          throw new Error('Grant Accessibility and Screen Recording in Computer control settings');
        }
      }
      if (kind === 'project' && config.projects.includes(value)) return true;
      const copy = labels();
      const { response } = await dialog.showMessageBox(mainWindow(), {
        type: 'question', title: copy.title, message: copy[kind], detail: value, signal,
        buttons: kind === 'project' ? [copy.deny, copy.once, copy.always] : [copy.deny, copy.allow],
        cancelId: 0, defaultId: 0, noLink: true,
      });
      if (!available() || signal?.aborted || !response) return false;
      if (response === 2) save({ ...config, projects: [...new Set([...config.projects, value])] });
      return true;
    },
  });
  function changed(focus, capture) {
    const items = sessions.list();
    if (!items.length || hidden) {
      clearTimeout(stream?.timer);
      stream = undefined;
    }
    if (!items.length) {
      hidden = false;
      preview?.destroy();
      preview = undefined;
      selected = undefined;
      return;
    }
    if (hidden) return;
    if (!items.some((s) => s.id === selected)) selected = focus ?? items[0].id;
    if (!preview) {
      const root = app.getAppPath();
      const win = new BrowserWindow({
        title: labels().title, width: 380, height: 300, minWidth: 320, minHeight: 150,
        show: false, alwaysOnTop: true, frame: false, skipTaskbar: true,
        webPreferences: { preload: path.join(root, 'computer-preview.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false },
      });
      preview = win;
      win.setContentProtection(true);
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      win.webContents.on('will-navigate', (event) => event.preventDefault());
      win.once('closed', () => { if (preview === win) { preview = undefined; hidden = true; changed(); } });
      win.webContents.once('did-finish-load', () => {
        if (preview === win && !hidden) { win.showInactive(); changed(); }
      });
      void win.loadFile(path.join(root, 'computer-preview.html')).catch(() => win.destroy());
      return;
    }
    const target = items.find((item) => item.id === selected)?.target;
    const reset = stream?.target !== target;
    if (reset) {
      clearTimeout(stream?.timer);
      stream = target && { target, capture: focus === selected ? capture : undefined };
    }
    if (!preview.isVisible()) return;
    preview.webContents.send(channel, { sessions: items, selected, reset, labels: labels(), rtl: ['ar', 'he'].includes(locale()) });
    if (!stream || stream.running) return;
    const current = stream;
    current.running = true;
    const refresh = async () => {
      if (current !== stream || !preview?.isVisible() || !available()) return;
      const first = current.capture;
      current.capture = undefined;
      const image = await (first ? first.then((state) => state.image) : sessions.preview(selected)).catch(() => null);
      if (current !== stream || !preview?.isVisible()) return;
      preview.webContents.send(channel, { selected, frame: image ? 'data:' + image.mimeType + ';base64,' + image.dataBase64 : null });
      current.timer = setTimeout(refresh, 900);
    };
    void refresh();
  }
  ipcMain.on(channel, (event, action, id) => {
    if (!preview || event.sender !== preview.webContents || !available()) return;
    const item = sessions.list().find((s) => s.id === id);
    if (!item) return;
    if (action === 'switch') { selected = id; changed(); }
    if (action === 'hide') { hidden = true; preview.hide(); changed(); }
    if (action === 'stop' || action === 'takeover') {
      sessions.stop(id);
      if (action === 'takeover' && item.target) void driver.call('bring_to_front', item.target).catch(() => {});
    }
  });
  function close() {
    if (guide) guide.close();
    sessions.clear();
    driver.close();
  }
  async function command(name, args) {
    if (!local()) throw new Error('Local desktop only');
    if (name === 'enabled') return config.enabled;
    if (name === 'enable') {
      save({ ...config, enabled: args.enabled === true });
      if (!config.enabled) close();
      mainWindow().webContents.send('ling:computer-enabled', config.enabled);
      await syncTools();
    } else if (name === 'status' && refreshFailed) {
      await syncTools();
    } else if (name === 'revoke') {
      sessions.revoke(args.project);
      save({ ...config, projects: config.projects.filter((p) => p !== args.project) });
    } else if (name === 'arm') {
      if (available() && typeof args.sessionID === 'string' && typeof args.messageID === 'string') sessions.arm(args.sessionID, args.messageID);
      return;
    } else if (name === 'show') {
      selected = args.id;
      hidden = false;
      preview?.showInactive();
      changed();
    } else if (name === 'stop') {
      sessions.stop(args.id);
    }
    let info;
    if (available() && guide) {
      info = name === 'permission' ? await guide.show(args.kind) : await guide.read().catch(() => null);
      if (info && available() && (!info.accessibility || !info.screen_recording)) driver.close();
    } else if (available()) {
      info = await driver.call('check_permissions', {}).catch(() => null);
    }
    const permissions = guide ? info : info?.data;
    return { ...config, platform: process.platform, sessions: sessions.list(),
      accessibilityLabel: guide ? labels().accessibility : undefined,
      ready: Boolean(info) && !refreshFailed, accessibility: permissions?.accessibility, screen: permissions?.screen_recording,
      missingWtype: Boolean(permissions?.wayland && process.env.SWAYSOCK && !(process.env.PATH || '').split(path.delimiter)
        .some((dir) => path.isAbsolute(dir) && fs.existsSync(path.join(dir, 'wtype')))),
      x11: permissions?.x11, wayland: permissions?.wayland, atspi: permissions?.atspi };
  }
  async function request(message) {
    if (message.type === 'enabled') return config.enabled;
    if (message.type === 'stop') { sessions.stop(message.sessionID); return null; }
    if (message.type === 'cancel') { sessions.cancel(message.sessionID, message.requestID); return null; }
    if (message.type !== 'execute' || !available()) throw new Error('Enable computer control on the local Ling desktop');
    const response = await sessions.execute(message);
    // Keep the original pixel dimensions for clicks while fitting the service's 4 MiB frame.
    if (response.image?.dataBase64?.length > 2000000) {
      const image = nativeImage.createFromBuffer(Buffer.from(response.image.dataBase64, 'base64'));
      if (image.isEmpty()) throw new Error('Invalid computer capture');
      response.image = { mimeType: 'image/jpeg', dataBase64: image.toJPEG(75).toString('base64') };
    }
    if (Buffer.byteLength(JSON.stringify(response)) > 4000000) throw new Error('Computer capture too large. Use a smaller window.');
    return response;
  }
  return { command, close, request, syncTools };
}
