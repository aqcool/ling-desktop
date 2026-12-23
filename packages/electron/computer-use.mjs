import { app, BrowserWindow, ipcMain, nativeImage } from 'electron';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createDriver } from '../computer-use/src/driver.mjs';
import { createSessions } from '../computer-use/src/sessions.mjs';
import { computerLabels } from './computer-locales.mjs';
import { createPermissionGuide } from './computer-permission.mjs';

export function createComputerUse({ mainWindow, local, locale, resources, refreshTools }) {
  const preferences = path.join(app.getPath('userData'), 'computer-use.json');
  let enabled = false;
  let refreshFailed = false;
  async function syncTools() {
    try {
      await refreshTools();
      refreshFailed = false;
    } catch {
      refreshFailed = true;
    }
  }
  function save(next) {
    fs.writeFileSync(preferences + '.tmp', JSON.stringify({ enabled: next }), { mode: 0o600 });
    fs.renameSync(preferences + '.tmp', preferences);
    enabled = next;
  }
  try {
    const saved = JSON.parse(fs.readFileSync(preferences, 'utf8'));
    enabled = saved.enabled === true;
    if (Object.hasOwn(saved, 'projects')) save(enabled);
  } catch {
    enabled = false;
  }
  const available = () => enabled && local();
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
    directory, prepare: prepareDriver, available, locale, resources,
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
    call: driver.call,
    changed: (focus, capture) => {
      changed(focus, capture);
      if (local()) mainWindow().webContents.send('ling:emit', {
        event: 'ling:computer-sessions',
        detail: sessions.list().map(({ id, label }) => ({ id, label })),
      });
    },
    canTarget: (pid) => available() && pid !== process.pid && !app.getAppMetrics().some((p) => p.pid === pid),
    async checkAccess(signal) {
      if (!available()) return false;
      if (!guide) return true;
      const grants = await guide.read();
      signal.throwIfAborted();
      if (!grants.accessibility || !grants.screen_recording) {
        throw new Error('Grant Accessibility and Screen Recording in Computer control settings');
      }
      return available();
    },
  });
  const frames = new Map();
  const rtl = () => ['ar', 'he'].includes(locale());
  function positionPreview(win, width, height) {
    const bounds = win.getParentWindow()?.getContentBounds();
    if (!bounds) return;
    win.setBounds({ x: bounds.x + (rtl() ? 0 : bounds.width - width), y: bounds.y + 34, width, height });
  }
  function openPreview() {
    const owner = mainWindow();
    const win = new BrowserWindow({
      parent: owner, title: labels().title, width: 248, height: 304,
      show: false, frame: false, transparent: true, hasShadow: false, resizable: false, skipTaskbar: true,
      acceptFirstMouse: true,
      webPreferences: { preload: path.join(app.getAppPath(), 'computer-preview.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    preview = win;
    win.setContentProtection(true);
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    const position = () => positionPreview(win, ...win.getSize());
    let ready = false;
    const hide = () => { win.hide(); changed(); };
    const show = () => {
      if (!ready || !owner.isVisible() || owner.isMinimized()) return;
      position();
      win.showInactive();
      changed();
    };
    const events = { move: position, resize: position, minimize: hide, hide, restore: show, show };
    for (const [event, listener] of Object.entries(events)) owner.on(event, listener);
    win.once('closed', () => {
      for (const [event, listener] of Object.entries(events)) owner.off(event, listener);
      if (preview === win) { preview = undefined; hidden = true; changed(); }
    });
    win.webContents.once('did-finish-load', () => { ready = true; show(); });
    void win.loadFile(path.join(app.getAppPath(), 'computer-preview.html')).catch(() => win.destroy());
  }
  function changed(focus, capture) {
    const items = sessions.previews();
    // Keep only the latest three thumbnails per turn, including while the stack is hidden.
    const counts = new Map();
    const retained = new Set();
    for (const { turn, key } of items) {
      const count = counts.get(turn) ?? 0;
      if (count < 3 || key === selected?.key) retained.add(key);
      counts.set(turn, count + 1);
    }
    for (const key of frames.keys()) if (!retained.has(key)) frames.delete(key);
    if (!items.length || hidden || !available()) {
      clearTimeout(stream?.timer);
      stream = undefined;
      selected = undefined;
      if (!sessions.list().length) hidden = false;
      const win = preview;
      preview = undefined;
      win?.destroy();
      return;
    }
    const bound = items.find((item) => item.id === focus);
    if (bound && selected?.id === focus) selected = bound;
    if (!items.some((item) => item.key === selected?.key)) {
      selected = items.find((item) => item.id === selected?.id) ?? bound ?? items[0];
    }
    if (!preview) openPreview();
    const win = preview;
    const stack = [selected, ...items.filter((item) => item.id === selected.id && item.key !== selected.key)].slice(0, 3);
    const publish = ({ key, id }, image) => {
      if (preview !== win || !frames.has(key)) return;
      const frame = image ? 'data:' + image.mimeType + ';base64,' + image.dataBase64 : null;
      frames.set(key, frame);
      if (win.isVisible() && selected?.id === id) win.webContents.send(channel, { key, frame });
    };
    for (const key of retained) if (!frames.has(key)) frames.set(key, null);
    if (capture && bound) {
      const initial = frames.get(bound.key);
      void capture.then(({ image }) => {
        if (image && frames.get(bound.key) === initial && sessions.previews().includes(bound)) publish(bound, image);
      }, () => {});
    }
    if (win.isVisible()) {
      win.webContents.send(channel, {
        turn: selected.turn, windows: items.map(({ key, label }) => ({ key, label })),
        stack: stack.map(({ key }) => ({ key, frame: frames.get(key) })),
        labels: labels(), rtl: rtl(),
      });
    }
    if (win.isVisible() && stream?.item === selected) return;
    clearTimeout(stream?.timer);
    stream = undefined;
    if (!win.isVisible()) return;
    const item = selected;
    const current = { item };
    stream = current;
    let missed = false;
    const refresh = async () => {
      if (current !== stream || !available()) return;
      const image = await sessions.preview(item.id, item.target).catch(() => null);
      if (current !== stream) return;
      if (image || missed) publish(item, image);
      missed = !image;
      current.timer = setTimeout(refresh, 900);
    };
    if (frames.get(item.key) || (capture && item === bound)) current.timer = setTimeout(refresh, 900);
    else void refresh();
  }
  ipcMain.on(channel, (event, action, key) => {
    if (!preview || event.sender !== preview.webContents || !available()) return;
    if (action === 'fit' && process.platform === 'darwin') {
      const { width, height } = key ?? {};
      if (Number.isInteger(width) && width > 0 && width <= 248 && Number.isInteger(height) && height > 0 && height <= 304) {
        positionPreview(preview, width, height);
      }
      return;
    }
    if (action === 'shape' && process.platform === 'linux') {
      if (Array.isArray(key) && key.length <= 4 && key.every((r) => r &&
        [r.x, r.y, r.width, r.height].every((n) => Number.isInteger(n) && Math.abs(n) <= 512))) {
        preview.setShape(key);
      }
      return;
    }
    if (action === 'passthrough' && process.platform === 'win32') {
      preview.setIgnoreMouseEvents(key === true, { forward: true });
      return;
    }
    if (action === 'stop') {
      const session = sessions.previews().find((entry) => entry.turn === key);
      if (session) sessions.stop(session.id);
      return;
    }
    const item = sessions.previews().find((entry) => entry.key === key);
    if (!item) return;
    if (action === 'switch') { selected = item; changed(); return; }
    if (key !== selected?.key) return;
    if (action === 'hide') { hidden = true; changed(); }
    if (action === 'takeover') void sessions.takeover(item).catch(() => {});
  });
  function close() {
    if (guide) guide.close();
    sessions.clear();
    driver.close();
  }
  async function command(name, args) {
    if (!local()) throw new Error('Local desktop only');
    if (name === 'enabled') return enabled;
    if (name === 'enable') {
      save(args.enabled === true);
      if (!enabled) close();
      mainWindow().webContents.send('ling:computer-enabled', enabled);
      await syncTools();
    } else if (name === 'status' && refreshFailed) {
      await syncTools();
    } else if (name === 'arm') {
      if (available() && typeof args.sessionID === 'string' && typeof args.messageID === 'string') sessions.arm(args.sessionID, args.messageID);
      return;
    } else if (name === 'show') {
      const item = sessions.previews().find((entry) => entry.id === args.id);
      if (item) {
        selected = item;
        hidden = false;
        changed();
      }
      return true;
    } else if (name === 'stop') {
      sessions.stop(args.id);
      return true;
    }
    let info;
    if (available() && guide) {
      info = name === 'permission' ? await guide.show(args.kind) : await guide.read().catch(() => null);
      if (info && available() && (!info.accessibility || !info.screen_recording)) driver.close();
    } else if (available()) {
      info = await driver.call('check_permissions', {}).catch(() => null);
    }
    const permissions = guide ? info : info?.data;
    return { enabled, platform: process.platform, sessions: sessions.list(),
      accessibilityLabel: guide ? labels().accessibility : undefined,
      permissionApps: guide ? guide.apps : undefined,
      ready: Boolean(info) && !refreshFailed, accessibility: permissions?.accessibility, screen: permissions?.screen_recording,
      missingWtype: Boolean(permissions?.wayland && process.env.SWAYSOCK && !(process.env.PATH || '').split(path.delimiter)
        .some((dir) => path.isAbsolute(dir) && fs.existsSync(path.join(dir, 'wtype')))),
      x11: permissions?.x11, wayland: permissions?.wayland, atspi: permissions?.atspi };
  }
  async function request(message) {
    if (message.type === 'enabled') return enabled;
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
