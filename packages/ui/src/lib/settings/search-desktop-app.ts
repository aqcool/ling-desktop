import { canSetAppIcon } from '@/lib/desktopRuntime';
import { isDesktopServerServiceActive } from '@/lib/desktopServerService';
import { canSetWindowTransparency } from '@/lib/windowTransparency';
import type { SettingsSearchItem } from './search';

export const DESKTOP_APP_SEARCH_ITEMS: readonly SettingsSearchItem[] = [
  { id: 'storage.folder', page: 'storage', titleKey: 'settings.storage.mode', keywords: ['share', 'copy', '独立', '共享', '复制'] },
  { id: 'storage.backup', page: 'storage', titleKey: 'settings.storage.backup', descriptionKey: 'settings.storage.scope', keywords: ['restore', '恢复'] },
  { id: 'storage.cache', page: 'storage', titleKey: 'contextPanel.browser.clearCache', keywords: ['disk', 'storage'] },
  {
    id: 'appearance.window',
    page: 'appearance',
    titleKey: 'settings.ling.visual.section.window',
    isAvailable: (ctx) => ctx.isDesktop && (canSetWindowTransparency() || canSetAppIcon()),
  },
  {
    id: 'appearance.app-icon',
    page: 'appearance',
    titleKey: 'settings.ling.visual.field.appIcon',
    keywords: ['dock', 'icon', 'taskbar'],
    isAvailable: (ctx) => ctx.isDesktop && canSetAppIcon(),
  },
  {
    id: 'appearance.window-transparency',
    page: 'appearance',
    titleKey: 'settings.ling.visual.field.windowTransparency',
    keywords: ['glass', 'blur', 'acrylic', 'vibrancy', 'opaque', 'sidebar'],
    isAvailable: (ctx) => ctx.isDesktop && canSetWindowTransparency(),
  },
  {
    id: 'general.desktop-server',
    page: 'general',
    titleKey: 'settings.layout.general.server.title',
    descriptionKey: 'settings.layout.general.server.info',
    keywords: ['desktop', 'server', 'restart server', 'stop server', 'quit', 'background', 'status'],
    isAvailable: (ctx) => ctx.isDesktopLocalOrigin && isDesktopServerServiceActive(),
  },
  {
    id: 'sessions.desktop-keep-working',
    page: 'general',
    titleKey: 'settings.ling.desktopNetwork.field.keepWorking',
    descriptionKey: 'settings.ling.desktopNetwork.field.keepWorkingDescription',
    keywords: ['desktop', 'background', 'server', 'quit', 'keep running', 'agents', 'schedules'],
    isAvailable: (ctx) => ctx.isDesktopLocalOrigin && isDesktopServerServiceActive(),
  },
  {
    id: 'sessions.desktop-launch-at-login',
    page: 'general',
    titleKey: 'settings.ling.desktopNetwork.field.launchAtLogin',
    descriptionKey: 'settings.ling.desktopNetwork.field.launchAtLoginDescription',
    keywords: ['desktop', 'startup', 'login', 'launch', 'background', 'autostart'],
    isAvailable: (ctx) => ctx.isDesktopLocalOrigin,
  },
  {
    id: 'sessions.desktop-mac-menu-bar',
    page: 'general',
    titleKey: 'settings.ling.desktopNetwork.field.macMenuBar',
    descriptionKey: 'settings.ling.desktopNetwork.field.macMenuBarDescription',
    keywords: ['desktop', 'menu bar', 'tray', 'status item', 'macos', 'background'],
    isAvailable: (ctx) => ctx.isDesktopLocalOrigin && ctx.isMac,
  },
  {
    id: 'sessions.desktop-linux-native-frame',
    page: 'general',
    titleKey: 'settings.ling.desktopNetwork.field.linuxNativeFrame',
    descriptionKey: 'settings.ling.desktopNetwork.field.linuxNativeFrameDescription',
    keywords: ['desktop', 'linux', 'title bar', 'titlebar', 'window', 'frame', 'decorations', 'gnome', 'kde'],
    isAvailable: (ctx) => ctx.isDesktopLocalOrigin && ctx.isLinux,
  },
  {
    id: 'sessions.desktop-minimize-to-tray',
    page: 'general',
    titleKey: 'settings.ling.desktopNetwork.field.minimizeToTray',
    descriptionKey: 'settings.ling.desktopNetwork.field.minimizeToTrayDescription',
    keywords: ['desktop', 'tray', 'system tray', 'minimize', 'close', 'background', 'windows', 'linux'],
    isAvailable: (ctx) => ctx.isDesktopLocalOrigin && (ctx.isWindows || ctx.isLinux),
  },
  {
    id: 'sessions.desktop-keep-awake',
    page: 'general',
    titleKey: 'settings.ling.desktopNetwork.field.keepAwake',
    descriptionKey: 'settings.ling.desktopNetwork.field.keepAwakeDescription',
    keywords: ['desktop', 'sleep', 'awake', 'power', 'battery', 'plugged', 'working', 'server', 'mobile', 'phone'],
    isAvailable: (ctx) => ctx.isDesktopLocalOrigin,
  },
];
