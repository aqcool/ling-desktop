import { join } from "node:path";
import { app, BrowserWindow, nativeImage } from "electron";
import { APPLICATION_ICONS, type ApplicationIcon } from "@ling/shared";

export let applicationIcon: ApplicationIcon = APPLICATION_ICONS[0];

export function applicationIconPath(icon = applicationIcon) {
  return join(
    app.isPackaged ? process.resourcesPath : join(import.meta.dirname, "../../build"),
    "application-icons",
    `${icon}.png`,
  );
}

// 启动和偏好变更共用同一入口，新窗口也读取最近一次应用的图标。
export function applyAppIcon(icon: ApplicationIcon = APPLICATION_ICONS[0]) {
  const image = nativeImage.createFromPath(applicationIconPath(icon));
  if (image.isEmpty()) return;
  if (process.platform === "darwin") {
    app.dock?.setIcon(image);
  } else {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.setIcon(image);
    }
  }
  applicationIcon = icon;
}
