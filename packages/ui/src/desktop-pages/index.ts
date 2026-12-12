import { deferredPage } from "./deferred.js";

export const SettingsPage = deferredPage(() =>
  import("@/SettingsPage.js").then((m) => m.SettingsPage),
);
export const PluginStorePage = deferredPage(() =>
  import("@/settings/PluginStorePage.js").then((m) => m.PluginStorePage),
);
