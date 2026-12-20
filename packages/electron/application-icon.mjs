import assert from 'node:assert/strict';
import path from 'node:path';

const icons = ['fold-indigo', 'fold-coral', 'relay-dark', 'relay-light'];
const channel = 'openchamber:app-icon';

export function createApplicationIcon({ app, BrowserWindow, nativeImage, directory, isLocalSender, readSettingsRoot, mutateSettingsRoot, log }) {
  const load = (name) => {
    assert.ok(icons.includes(name), 'Unknown application icon');
    const image = nativeImage.createFromPath(path.join(directory, name + '.png'));
    if (image.isEmpty()) throw new Error('Could not load application icon');
    return image;
  };

  const saved = readSettingsRoot().desktopAppIcon;
  let current = icons.includes(saved) ? saved : icons[0];
  let image;
  try {
    image = load(current);
    app.dock?.setIcon(image);
  } catch (error) {
    log.warn('[electron] application icon unavailable', error);
  }

  return (window) => {
    if (!app.dock && image) window.setIcon(image);
    const contents = window.webContents;
    contents.ipc.handle(channel, async (event, name) => {
      if (event.senderFrame !== contents.mainFrame || !isLocalSender(contents)) throw new Error('Local main frame required');
      if (name === undefined) return current;
      const next = load(name);
      await mutateSettingsRoot(root => { root.desktopAppIcon = name; });
      image = next;
      current = name;
      app.dock?.setIcon(image);
      for (const owner of BrowserWindow.getAllWindows()) {
        if (owner.isDestroyed() || !owner.__ocLabel) continue;
        if (!app.dock) owner.setIcon(image);
        if (isLocalSender(owner.webContents)) owner.webContents.send(channel, current);
      }
      return current;
    });
  };
}
