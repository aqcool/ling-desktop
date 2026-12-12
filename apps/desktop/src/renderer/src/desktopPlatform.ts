import {
  DesktopCommandIds,
  buildLocalMediaPreviewUrl,
  resolveLocaleFromLanguageTag,
  unwrapRemoteWorkspaceBindResult,
  type IPlatformService,
} from "@ling/shared";

import { desktopBrowserPlatformBridge } from "./desktopBrowserPlatformBridge.js";
import { registerAppControlNavigationHandler } from "#src/app-control-navigation/renderer.js";
import { createDesktopPluginSandboxPlatform } from "./plugin-sandbox/desktopPluginSandboxPlatform.js";

export function createDesktopPlatform(options: {
  isLocalDevelopmentRuntime: boolean;
}): IPlatformService {
  return {
    onAppControlNavigation: (handler) =>
      registerAppControlNavigationHandler(
        {
          subscribe: (listener) => window.ling.onAppControlNavigationMessage(listener),
          register: (generation) =>
            window.ling.sendAppControlNavigation({ type: "register", generation }),
          unregister: (generation) =>
            window.ling.sendAppControlNavigation({ type: "unregister", generation }),
          reply: (message) => window.ling.sendAppControlNavigation({ type: "result", ...message }),
        },
        handler,
        crypto.randomUUID(),
      ),
    canSelectFilePath: true,
    canOpenLocalFiles: true,
    pluginSandbox: createDesktopPluginSandboxPlatform(),
    createLocalMediaPreviewUrl: buildLocalMediaPreviewUrl,
    isLocalDevelopmentRuntime: options.isLocalDevelopmentRuntime,
    selectDirectory: () => window.ling.selectDirectory(),
    selectDirectories: () => window.ling.selectDirectories(),
    selectFile: () => window.ling.selectFile(),
    selectFiles: () => window.ling.selectFiles?.() ?? Promise.resolve([]),
    createTempTextAttachment: (payload) => window.ling.createTempTextAttachment(payload),
    materializeWorkflowArtifactFile: (payload) =>
      window.ling.materializeWorkflowArtifactFile(payload),
    onRemoteConnectionLog: (handler) => window.ling.onRemoteConnectionLog(handler),
    onRemoteSessionClosed: (handler) => window.ling.onRemoteSessionClosed(handler),
    // Source 自动重连会替换 logical session；统一由 preload bridge 转发换代事件。
    onRemoteSessionReconnected: (handler) =>
      window.ling.onRemoteSessionReconnected?.(handler) ?? (() => {}),
    activateOrSetWorkspace: (path) =>
      window.ling.activateOrSetWorkspace?.(path) ?? Promise.resolve({ activated: false }),
    connectRemote: (remoteOptions, requestId, context) =>
      window.ling.connectRemote(remoteOptions, requestId, context),
    requestSourceSettingsAttachment: (sourceServerId) =>
      window.ling.requestSourceSettingsAttachment?.(sourceServerId) ??
      Promise.reject(new Error("Source settings attachment bridge unavailable")),
    cancelPendingRemoteConnection: (requestId) =>
      window.ling.cancelPendingRemoteConnection?.(requestId) ?? Promise.resolve(),
    bindRemoteWorkspaceSessionContext: async (context) => {
      if (!window.ling.bindRemoteWorkspaceSessionContext) {
        throw new Error("Desktop bindRemoteWorkspaceSessionContext bridge unavailable");
      }
      // preload 返回结构化结果，在页面一侧还原错误才能保留 code/retryable。
      return unwrapRemoteWorkspaceBindResult(
        await window.ling.bindRemoteWorkspaceSessionContext(context),
      );
    },
    disposeRemoteSession: (sessionId) => window.ling.disposeRemoteSession(sessionId),
    isDockerAvailable: () => window.ling.isDockerAvailable(),
    listWSLDistros: () => window.ling.listWSLDistros(),
    listDockerContainers: () => window.ling.listDockerContainers(),
    listSSHConfigAliases: () => window.ling.listSSHConfigAliases(),
    loadMcpFromUserDirectory: (payload) => window.ling.loadMcpFromUserDirectory(payload),
    saveMcpToUserDirectory: (payload) => window.ling.saveMcpToUserDirectory(payload),
    migrateLegacyCommonMcp: (payload) => window.ling.migrateLegacyCommonMcp(payload),
    openExternal: (url) => window.ling.openExternal(url),
    openCommunity: () => window.ling.executeDesktopCommand(DesktopCommandIds.OpenCommunity),
    canOpenCommunity: (locale) => window.ling.canOpenCommunity(locale),
    openInFileManager: (path) => window.ling.openInFileManager(path),
    openExternalFile: (path) => window.ling.openExternalFile(path),
    registerOAuthState: (payload) => window.ling.registerOAuthState(payload),
    onOAuthCallback: (callback) => window.ling.onOAuthCallback(callback),
    onPaymentCallback: (callback) => window.ling.onPaymentCallback(callback),
    onShareImport: (callback) => window.ling.onShareImport?.(callback) ?? (() => {}),
    notifyRendererReady: () => window.ling.notifyRendererReady(),
    showTaskNotification: (payload) => window.ling.showTaskNotification(payload),
    // 扩展的系统通知（§18.1 H8）：只有桌面实现；Web 与手机远控没有这两个方法，Renderer 按 unsupported 处理。
    showExtensionNotification: (payload) => window.ling.showExtensionNotification(payload),
    onExtensionNotificationClick: (handler) => window.ling.onExtensionNotificationClick(handler),
    syncWindowTabs: (paths) => window.ling.syncWindowTabs(paths),
    syncWindowUnreadCount: (count) => window.ling.syncWindowUnreadCount(count),
    syncActiveTaskSession: (sessionId) => window.ling.syncActiveTaskSession(sessionId),
    syncAppSettings: (patch) => window.ling.syncAppSettings?.(patch),
    // 桥缺失（旧 preload 升级窗口）时按 supported 兜底，与 Windows 现状一致，设置开关可用。
    getCloseToTrayCapability: () =>
      window.ling.getCloseToTrayCapability?.() ??
      Promise.resolve({ supported: true, gnomeLikeWithoutTray: false }),
    setShortcutRecordingActive: (active) => window.ling.setShortcutRecordingActive?.(active),
    onFocusTab: (handler) => window.ling.onFocusTab(handler),
    onNewTab: (handler) => window.ling.onNewTab(handler),
    onCloseActiveContextRequest: (handler) =>
      window.ling.onCloseActiveContextRequest?.(handler) ?? (() => {}),
    onOpenBrowserUrl: (handler) => window.ling.onOpenBrowserUrl?.(handler) ?? (() => {}),
    onEmbeddedBrowserPermissionPrompt: (handler) =>
      window.ling.onEmbeddedBrowserPermissionPrompt?.(handler) ?? (() => {}),
    resolveEmbeddedBrowserPermissionPrompt: (request) =>
      window.ling.resolveEmbeddedBrowserPermissionPrompt?.(request),
    getEmbeddedBrowserSitePermissions: () =>
      window.ling.getEmbeddedBrowserSitePermissions?.() ?? Promise.resolve({}),
    setEmbeddedBrowserSitePermission: (request) =>
      window.ling.setEmbeddedBrowserSitePermission?.(request) ?? Promise.resolve({}),
    clearEmbeddedBrowserSitePermissions: () =>
      window.ling.clearEmbeddedBrowserSitePermissions?.() ?? Promise.resolve({}),
    resetEmbeddedBrowserSitePermission: (request) =>
      window.ling.resetEmbeddedBrowserSitePermission?.(request) ?? Promise.resolve({}),
    onBrowserViewScreenshotSurfacePrepare: (handler) =>
      window.ling.onBrowserViewScreenshotSurfacePrepare?.(handler) ?? (() => {}),
    onBrowserViewScreenshotSurfaceRelease: (handler) =>
      window.ling.onBrowserViewScreenshotSurfaceRelease?.(handler) ?? (() => {}),
    browserViewScreenshotSurfaceReady: (payload) =>
      window.ling.browserViewScreenshotSurfaceReady?.(payload),
    ...desktopBrowserPlatformBridge,
    onNewTask: (handler) => window.ling.onNewTask(handler),
    onOpenWorkspace: (handler) => {
      // 开发态或升级后的旧窗口可能仍运行未暴露 onOpenWorkspace 的 preload，
      // renderer 直接调用会在启动时崩溃。这里和 activateOrSetWorkspace 一样做兼容兜底，
      // 缺少该 bridge 时只禁用原生菜单回调，不影响应用继续打开。
      return window.ling.onOpenWorkspace?.(handler) ?? (() => {});
    },
    onOpenWorkspacePath: (handler) => window.ling.onOpenWorkspacePath?.(handler) ?? (() => {}),
    onWindowFullscreenChanged: (handler) => window.ling.onWindowFullscreenChanged(handler),
    getDesktopWindowChromeState: window.ling.getDesktopWindowChromeState
      ? () => window.ling.getDesktopWindowChromeState!()
      : undefined,
    onDesktopWindowChromeStateChanged: window.ling.onDesktopWindowChromeStateChanged
      ? (handler) => window.ling.onDesktopWindowChromeStateChanged!(handler)
      : undefined,
    getWindowControlsOverlayMetrics: () => window.ling.getWindowControlsOverlayMetrics?.() ?? null,
    onWindowControlsOverlayChanged: (handler) =>
      window.ling.onWindowControlsOverlayChanged?.(handler) ?? (() => {}),
    getDesktopZoomLevel: () =>
      window.ling.getDesktopZoomLevel?.() ?? Promise.resolve({ zoomLevel: 0 }),
    onDesktopZoomLevelChanged: (handler) =>
      window.ling.onDesktopZoomLevelChanged?.(handler) ?? (() => {}),
    onTaskNotificationClick: (handler) => window.ling.onTaskNotificationClick(handler),
    exportLogs: () => window.ling.exportLogs(),
    onUpdateReady: (callback) => window.ling.onUpdateReady(callback),
    onUpdateCheckResult: (callback) => window.ling.onUpdateCheckResult(callback),
    onUpdateStateChanged: (callback) => window.ling.onUpdateStateChanged?.(callback) ?? (() => {}),
    getUpdateState: () =>
      window.ling.getUpdateState?.() ?? Promise.resolve({ kind: "idle", enabled: true }),
    downloadUpdate: () => window.ling.downloadUpdate?.() ?? Promise.resolve(),
    cancelUpdateDownload: () => window.ling.cancelUpdateDownload?.() ?? Promise.resolve(),
    openUpdateStatusWindow: () => window.ling.openUpdateStatusWindow?.() ?? Promise.resolve(),
    getAutoUpdatePreferences: () =>
      window.ling.getAutoUpdatePreferences?.() ??
      Promise.resolve({ autoDownloadAndInstallUpdates: false }),
    setAutoDownloadAndInstallUpdates: (enabled) =>
      window.ling.setAutoDownloadAndInstallUpdates?.(enabled) ?? Promise.resolve(),
    getDesktopSessionActivity: () =>
      window.ling.getDesktopSessionActivity?.() ??
      Promise.resolve({ runningAgentSessionCount: 0 }),
    getZCodeStdioTapDevState: () =>
      window.ling.getZCodeStdioTapDevState?.() ??
      Promise.resolve({ enabled: false, visible: false, logDir: "", statePath: "" }),
    executePreinstalledToolsCommand: (command) =>
      window.ling.executePreinstalledToolsCommand!(command),
    getPreinstalledToolsState: () => window.ling.getPreinstalledToolsState!(),
    onPreinstalledToolsState: (callback) =>
      window.ling.onPreinstalledToolsState?.(callback) ?? (() => {}),
    onSettingsChanged: (callback) => window.ling.onSettingsChanged?.(callback) ?? (() => {}),
    onApplicationLocaleChanged: (callback) =>
      window.ling.onApplicationLocaleChanged?.(callback) ?? (() => {}),
    onPostUpdateReleaseNotes: (callback) => window.ling.onPostUpdateReleaseNotes(callback),
    acknowledgePostUpdateReleaseNotes: (version) =>
      window.ling.acknowledgePostUpdateReleaseNotes(version),
    skipUpdateVersion: (version) => window.ling.skipUpdateVersion?.(version) ?? Promise.resolve(),
    quitAndInstallUpdate: () => window.ling.quitAndInstallUpdate(),
    getInstalledEditors: (filePath) => window.ling.getInstalledEditors(filePath),
    getFileApplications: (target) => window.ling.getFileApplications(target),
    openFileWithApplication: (applicationId, target) =>
      window.ling.openFileWithApplication(applicationId, target),
    getApplicationIcon: (bundleId) =>
      window.ling.getApplicationIcon?.(bundleId) ?? Promise.resolve(null),
    openInEditor: (editorId, path, editorOptions) =>
      window.ling.openInEditor(editorId, path, editorOptions),
    executeDesktopCommand: (command) => window.ling.executeDesktopCommand(command),
    setApplicationLocale: (locale) => window.ling.setApplicationLocale(locale),
    setReplyLanguage: (language) => window.ling.setReplyLanguage(language),
    getSystemLocale: () =>
      window.ling.getSystemLocale?.() ??
      Promise.resolve(resolveLocaleFromLanguageTag(navigator.language)),
    setTitleBarTheme: (theme) => window.ling.setTitleBarTheme(theme),
    getDeviceId: () =>
      (window as Window & { __LING_DEVICE_ID__?: string }).__LING_DEVICE_ID__ ?? "",
  };
}
