import { Box, Globe2, Search, ShieldCheck } from "lucide-react";
import { builtinDesktopPlugins, type BuiltinDesktopPluginId } from "@ling/shared/extension-host";
import { deferredPage } from "@/desktop-pages/deferred.js";
import { useExtensionSlotsState, useExtensionsService } from "../adapters/useExtensionSlots.js";

export interface BuiltinPageProps {
  isWindowsDesktop?: boolean;
}

// 插件与组件在编译时绑定。第三方声明只允许使用独立的扩展视图。
const pages = {
  "builtin-web-search": {
    icon: Search,
    Page: deferredPage<BuiltinPageProps>(() =>
      import("./WebSearchPage.js").then((m) => m.WebSearchPage),
    ),
  },
  "builtin-pi-permissions": {
    icon: ShieldCheck,
    Page: deferredPage<BuiltinPageProps>(() =>
      import("./PiPermissionsPage.js").then((m) => m.PiPermissionsPage),
    ),
  },
  "builtin-pi-sandbox": {
    icon: Box,
    Page: deferredPage<BuiltinPageProps>(() =>
      import("./PiSandboxPage.js").then((m) => m.PiSandboxPage),
    ),
  },
  "builtin-browser-control": {
    icon: Globe2,
    Page: deferredPage<BuiltinPageProps>(() =>
      import("./BrowserControlPage.js").then((m) => m.BrowserControlPage),
    ),
  },
} satisfies Record<BuiltinDesktopPluginId, unknown>;

export const builtinPluginRows = builtinDesktopPlugins.map((plugin) => ({
  ...plugin,
  labelKey: "key" in plugin ? plugin.key : plugin.section,
  icon: pages[plugin.pluginId].icon,
}));

export const builtinSettingsPages = builtinPluginRows
  .filter((plugin) => "section" in plugin)
  .map((plugin) => ({ ...plugin, ...pages[plugin.pluginId] }));

export function useBuiltinPlugins() {
  const service = useExtensionsService();
  return useExtensionSlotsState(service, (state) => state.table?.builtinPlugins);
}
