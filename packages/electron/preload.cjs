const { contextBridge, ipcRenderer, webUtils } = require('electron');

const eventListeners = new Map();

const readArgValue = (name) => {
  const prefix = `${name}=`;
  const entry = process.argv.find((value) => typeof value === 'string' && value.startsWith(prefix));
  if (!entry) {
    return '';
  }
  return entry.slice(prefix.length);
};

const localOrigin = readArgValue('--ling-local-origin');
const devUiOrigin = readArgValue('--ling-dev-ui-origin');
const apiBaseUrl = readArgValue('--ling-api-base-url');
const clientToken = readArgValue('--ling-client-token');
const runtimeHeadersRaw = readArgValue('--ling-runtime-headers');
const homeDirectory = readArgValue('--ling-home');
const macosMajorRaw = readArgValue('--ling-macos-major');
const macosMajor = Number.parseInt(macosMajorRaw, 10);
const trayEnabled = process.platform !== 'darwin' || readArgValue('--ling-tray-enabled') !== '0';
const nativeFrame = readArgValue('--ling-native-frame') === '1';
const transparentWindow = readArgValue('--ling-transparent-window') === '1';

const currentOrigin = (() => {
  try {
    return typeof location !== 'undefined' ? location.origin : '';
  } catch {
    return '';
  }
})();
const isLocalPage = currentOrigin !== 'null'
  && (currentOrigin === 'ling-ui://app'
  || (localOrigin && currentOrigin === localOrigin)
  || (devUiOrigin && currentOrigin === devUiOrigin));

if (localOrigin) {
  contextBridge.exposeInMainWorld('__LING_LOCAL_ORIGIN__', localOrigin);
}

if (apiBaseUrl) {
  contextBridge.exposeInMainWorld('__LING_API_BASE_URL__', apiBaseUrl);
}

if (clientToken && isLocalPage) {
  contextBridge.exposeInMainWorld('__LING_CLIENT_TOKEN__', clientToken);
}

if (isLocalPage) {
  contextBridge.exposeInMainWorld('__LING_READ_RUNTIME_CONFIG__', () => ipcRenderer.sendSync('ling:read-runtime-config'));
}

if (currentOrigin === 'ling-ui://app') {
  contextBridge.exposeInMainWorld('__LING_TAKE_BOOT_SESSION_STATUS__', () => ipcRenderer.sendSync('ling:take-boot-session-status'));
  contextBridge.exposeInMainWorld('__LING_STARTUP_CONTENT_READY__', () => ipcRenderer.send('ling:startup-content-ready'));
}

const relayHostId = readArgValue('--ling-relay-host-id');
const runtimeKey = readArgValue('--ling-runtime-key');
if (runtimeKey) contextBridge.exposeInMainWorld('__LING_RUNTIME_KEY__', runtimeKey);
if (relayHostId && isLocalPage) {
  contextBridge.exposeInMainWorld('__LING_RELAY_HOST_ID__', relayHostId);
}

if (readArgValue('--ling-explicit-runtime') === '1') {
  contextBridge.exposeInMainWorld('__LING_EXPLICIT_RUNTIME__', true);
}

if (runtimeHeadersRaw && isLocalPage) {
  try {
    const runtimeHeaders = JSON.parse(runtimeHeadersRaw);
    if (runtimeHeaders && typeof runtimeHeaders === 'object' && Object.keys(runtimeHeaders).length > 0) {
      contextBridge.exposeInMainWorld('__LING_RUNTIME_HEADERS__', runtimeHeaders);
    }
  } catch {
  }
}

if (isLocalPage && homeDirectory) {
  contextBridge.exposeInMainWorld('__LING_HOME__', homeDirectory);
}

if (Number.isFinite(macosMajor) && macosMajor > 0) {
  contextBridge.exposeInMainWorld('__LING_MACOS_MAJOR__', macosMajor);
}

const acrylicWorkspace = process.platform === 'win32' && readArgValue('--ling-acrylic') === '1';
const initialTransparency = readArgValue('--ling-window-transparency');
const transparencyChannel = 'ling:window-transparency';
let transparentWorkspace = initialTransparency !== '0';
const hasBackdrop = process.isMainFrame && !!initialTransparency && location.protocol !== 'data:' && location.pathname !== '/__splash';
if (hasBackdrop) {
  const apply = (enabled) => {
    if (typeof enabled !== 'boolean' || transparentWorkspace === enabled) return;
    transparentWorkspace = enabled;
    window.dispatchEvent(new Event(transparencyChannel));
  };
  ipcRenderer.on(transparencyChannel, (_, enabled) => apply(enabled));
  // Launch arguments survive reloads, including changes made in another window.
  ipcRenderer.invoke(transparencyChannel).then(apply).catch(() => {});
}
const appIconChannel = 'ling:app-icon';
const canSetAppIcon = process.isMainFrame && isLocalPage && location.pathname !== '/__splash';
let appIcon;
if (canSetAppIcon) {
  const updateIcon = (name) => {
    if (appIcon === name) return;
    appIcon = name;
    window.dispatchEvent(new Event(appIconChannel));
  };
  ipcRenderer.on(appIconChannel, (_, name) => updateIcon(name));
  ipcRenderer.invoke(appIconChannel).then(updateIcon).catch(() => {});
}
contextBridge.exposeInMainWorld('__LING_ELECTRON__', {
  runtime: 'electron',
  arch: process.arch,
  trayEnabled,
  nativeFrame,
  transparentWindow,
  acrylic: acrylicWorkspace,
  ...(canSetAppIcon && {
    appIcon: () => appIcon,
    setAppIcon: name => ipcRenderer.invoke(appIconChannel, name),
  }),
  ...(hasBackdrop && { windowTransparency: () => transparentWorkspace }),
  ...(hasBackdrop && isLocalPage && { setWindowTransparency: enabled => ipcRenderer.invoke(transparencyChannel, enabled) }),
});

contextBridge.exposeInMainWorld('__LING_PLATFORM__', process.platform);

if (process.platform === 'darwin' && process.isMainFrame && isLocalPage) {
  window.addEventListener('DOMContentLoaded', () => {
    const root = document.documentElement;
    const reduced = matchMedia('(prefers-reduced-transparency: reduce)');
    const selector = '.oc-chat-frame, [data-context-zone] > [data-zone-card]';
    let active = false;
    let timer;
    let cards = [];
    const send = layout => ipcRenderer.send('ling:backdrop-layout', layout);
    const measure = () => {
      if (reduced.matches || !root.classList.contains('oc-glass-workspace')) return;
      const layout = [innerWidth, innerHeight];
      for (const card of cards) {
        if (!card.isConnected || card.parentElement.dataset.contextPanelOpen === 'false') continue;
        const style = getComputedStyle(card);
        if (style.opacity !== '1' || style.visibility !== 'visible' ||
            !/^rgb\([^)]+\)$/.test(style.backgroundColor)) continue;
        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        const radius = Math.max(...[style.borderTopLeftRadius, style.borderTopRightRadius,
          style.borderBottomLeftRadius, style.borderBottomRightRadius].map(value => parseFloat(value)));
        layout.push(rect.left, rect.top, rect.right, rect.bottom, radius);
      }
      if (layout.length > 2) {
        active = true;
        send(layout);
      }
    };
    const changed = () => {
      if (active) send(null);
      active = false;
      clearTimeout(timer);
      timer = setTimeout(measure, 100);
    };
    const sizes = new ResizeObserver(changed);
    const slots = new MutationObserver(changed);
    const bind = () => {
      sizes.disconnect();
      slots.disconnect();
      structure.disconnect();
      cards = [];
      if (root.classList.contains('oc-glass-workspace') && !reduced.matches) {
        const workspace = document.querySelector('.oc-workspace');
        if (workspace) {
          cards = [...workspace.querySelectorAll(selector)];
          for (const card of cards) {
            sizes.observe(card);
            sizes.observe(card.parentElement);
            slots.observe(card.parentElement, { attributes: true, attributeFilter: ['data-context-panel-open'] });
            for (let node = card.parentElement; node && node !== workspace; node = node.parentElement) {
              structure.observe(node, { childList: true });
            }
          }
          structure.observe(workspace, { childList: true });
        }
      }
      changed();
    };
    const structure = new MutationObserver(bind);
    new MutationObserver(bind).observe(root, { attributes: true, attributeFilter: ['class', 'dir', 'data-theme'] });
    const cardFade = event => {
      if (event.propertyName === 'opacity' && cards.includes(event.target)) changed();
    };
    for (const event of ['transitionrun', 'transitionend', 'transitioncancel']) {
      document.addEventListener(event, cardFade, true);
    }
    reduced.addEventListener('change', bind);
    window.addEventListener('resize', changed);
    bind();
  }, { once: true });
}

const isStartupSplash = (() => {
  try {
    return location.protocol === 'data:' || location.pathname === '/__splash';
  } catch {
    return false;
  }
})();
if (!isStartupSplash && ipcRenderer.sendSync('ling:take-safe-start') === true) {
  contextBridge.exposeInMainWorld('__LING_SAFE_START__', true);
}


const addListener = (event, handler) => {
  const listeners = eventListeners.get(event) || new Set();
  listeners.add(handler);
  eventListeners.set(event, listeners);

  return () => {
    const current = eventListeners.get(event);
    if (!current) {
      return;
    }
    current.delete(handler);
    if (current.size === 0) {
      eventListeners.delete(event);
    }
  };
};

const dispatchNativeEvent = (event, detail) => {
  const listeners = eventListeners.get(event);
  if (listeners) {
    for (const listener of listeners) {
      try {
        listener({ payload: detail });
      } catch (error) {
        console.error(`[electron:preload] listener failed for ${event}:`, error);
      }
    }
  }

  try {
    const domEvent = detail === undefined
      ? new Event(event)
      : new CustomEvent(event, { detail });
    window.dispatchEvent(domEvent);
  } catch (error) {
    console.error(`[electron:preload] failed to dispatch DOM event ${event}:`, error);
  }
};

ipcRenderer.on('ling:emit', (_evt, payload) => {
  if (!payload || typeof payload !== 'object') {
    return;
  }

  const event = typeof payload.event === 'string' ? payload.event : '';
  if (!event) {
    return;
  }

  dispatchNativeEvent(event, payload.detail);
});

const relayDevTunnelPorts = new Map();
let relayDevTunnelHandler = null;
ipcRenderer.on('ling:relay-dev-tunnel-connect', (event, payload) => {
  if (!isLocalPage || !payload || typeof payload.connectionId !== 'string' || !event.ports?.[0]) return;
  const port = event.ports[0];
  relayDevTunnelPorts.set(payload.connectionId, port);
  const upstream = typeof payload.upstream === 'string' ? payload.upstream : 'host';
  port.onmessage = (messageEvent) => relayDevTunnelHandler?.({
    connectionId: payload.connectionId,
    remotePort: payload.remotePort,
    upstream,
    message: messageEvent.data,
  });
  port.start();
  relayDevTunnelHandler?.({ connectionId: payload.connectionId, remotePort: payload.remotePort, upstream, message: { type: 'connect' } });
});

const desktopBridge = {
  invoke: (cmd, args) => ipcRenderer.invoke('ling:invoke', cmd, args || {}),
  openDialog: (options) => ipcRenderer.invoke('ling:dialog:open', options || {}),
  grantFileAccess: (filePath) => ipcRenderer.invoke('ling:file:grant-existing', filePath),
  listen: async (event, handler) => addListener(event, handler),
  pathForFile: (file) => webUtils.getPathForFile(file),
};

if (isLocalPage && process.isMainFrame && !isStartupSplash) {
  let computerEnabled = false;
  ipcRenderer.on('ling:computer-enabled', (_, enabled) => { computerEnabled = enabled === true; });
  ipcRenderer.invoke('ling:invoke', 'computer_use', { action: 'enabled' })
    .then((enabled) => { computerEnabled = enabled === true; }).catch(() => {});
  desktopBridge.computerEnabled = () => computerEnabled;
}

if (isLocalPage) {
  desktopBridge.openExternal = (url) => ipcRenderer.invoke('ling:invoke', 'desktop_open_external_url', { url });
  desktopBridge.pickThemeFile = () => ipcRenderer.invoke('ling:invoke', 'desktop_pick_theme_file', {});
  desktopBridge.fileDownload = {
    open: (suggestedName) => ipcRenderer.invoke('ling:invoke', 'desktop_file_download_open', { suggestedName }),
    write: (id, chunk) => ipcRenderer.invoke('ling:invoke', 'desktop_file_download_write', { id, chunk }),
    finish: (id) => ipcRenderer.invoke('ling:invoke', 'desktop_file_download_finish', { id }),
    abort: (id) => ipcRenderer.invoke('ling:invoke', 'desktop_file_download_abort', { id }),
    reveal: (filePath) => ipcRenderer.invoke('ling:invoke', 'desktop_reveal_path', { path: filePath }),
  };
  if (process.platform === 'linux') {
    desktopBridge.clipboard = {
      readSelection: () => ipcRenderer.invoke('ling:invoke', 'desktop_clipboard_read_selection', {}),
      writeSelection: (text) => ipcRenderer.invoke('ling:invoke', 'desktop_clipboard_write_selection', { text }),
    };
  }
  desktopBridge.relayDevTunnelListen = (handler) => {
    relayDevTunnelHandler = typeof handler === 'function' ? handler : null;
  };
  desktopBridge.relayDevTunnelPost = (connectionId, message) => {
    relayDevTunnelPorts.get(connectionId)?.postMessage(message);
    if (message?.type === 'close') relayDevTunnelPorts.delete(connectionId);
  };
}

contextBridge.exposeInMainWorld('__LING_DESKTOP__', desktopBridge);
