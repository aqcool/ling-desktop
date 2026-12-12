import { type ConfigResult } from "@ling/adapters/config";
import { type PluginExtensionSummary } from "@ling/adapters/plugins";
import type {
  Logger,
  PluginHookDetail,
  PluginLoadOutcome,
  PluginMetadata,
  PluginStoreListing,
  PluginPort,
} from "@ling/contracts";
import { type OfficialPluginPreparation } from "./app/bundled-plugins.js";
import { type PluginStorageLock } from "./lib/plugin-storage-lock.js";

export interface ResolveLingPluginsOptions {
  pluginStorageLock?: PluginStorageLock;
  abortSignal?: AbortSignal;
  workspaceIdentity?: string;
  remoteSessionId?: string;
  pluginPreparation?: OfficialPluginPreparation;
  pluginDiscovery?: PluginPort;
  configResult?: ConfigResult;
  env?: NodeJS.ProcessEnv;
  logger?: Logger;
  officialPluginRoots?: string[];
  pluginStorageRoot?: string;
  projectConfigPath?: string;
  skipUserConfig?: boolean;
  userConfigPath?: string;
  workingDirectory?: string;
}

export interface ListLingPluginsOptions extends ResolveLingPluginsOptions {}

export interface SetLingPluginEnabledOptions extends ResolveLingPluginsOptions {
  enabled: boolean;
  plugin: string;
  scope?: "user" | "workspace";
}

export interface SetLingPluginEnabledResult {
  enabled: boolean;
  path: string;
  plugin: PluginMetadata;
}

export interface LingMarketplaceSummaryData {
  id: string;
  name: string;
  source: Record<string, unknown>;
  description?: string;
  lastUpdated?: string;
  pluginCount: number;
  isOfficial: boolean;
  refreshFailure?: {
    code: string;
    failedAt: string;
    message: string;
  };
  // 目录顶层 featured 策展名单（商店「公开」分段 Featured 区），随 manifest 下发。
  featured?: string[];
}

export interface LingAvailablePluginData {
  id: string;
  name: string;
  marketplace: string;
  description?: string;
  version?: string;
  installed: boolean;
  componentTypes?: string[];
  hookDetails?: PluginHookDetail[];
  // 商店信息（显示名/icon/分类/作者/链接/hero/示例提示词），来自目录条目。
  listing?: PluginStoreListing;
  // 目录条目的扩展摘要（plugin-publishing.md §4.2）。协议层按请求参数决定是否放进 listing（§4.3）。
  extensionSummary?: PluginExtensionSummary;
}

export interface LingInstalledPluginData {
  id: string;
  name: string;
  marketplace: string;
  description?: string;
  version?: string;
  enabled: boolean;
  scope: "user" | "workspace";
  installPath?: string;
  installedAt?: string;
  componentTypes?: string[];
  hookDetails?: PluginHookDetail[];
  updateStatus?: "none" | "update-available" | "version-changed";
  latestVersion?: string;
  // 已安装插件的商店信息由目录条目按 id join 得到（市场被移除时缺失，UI 走降级）。
  listing?: PluginStoreListing;
  // 目录里最新版条目的扩展摘要（不是已装版本的）；App 据此判断最新版能不能装。
  extensionSummary?: PluginExtensionSummary;
}

export interface LingPluginsOverviewData {
  marketplaces: LingMarketplaceSummaryData[];
  availablePlugins: LingAvailablePluginData[];
  installedPlugins: LingInstalledPluginData[];
  restorableBuiltins: LingAvailablePluginData[];
  diagnostics: PluginLoadOutcome["diagnostics"];
}

export interface LingMarketplaceUpdateData {
  diagnostics: PluginLoadOutcome["diagnostics"];
  marketplaces: LingMarketplaceSummaryData[];
}

export interface AddLingMarketplaceOptions extends ResolveLingPluginsOptions {
  dryRun?: boolean;
  source: string;
  /** `marketplace add --sparse`：仅 git/github 源支持 sparse checkout 子目录。 */
  sparsePaths?: string[];
}

export interface RemoveLingMarketplaceOptions extends ResolveLingPluginsOptions {
  marketplace: string;
}

export interface UpdateLingMarketplaceOptions extends ResolveLingPluginsOptions {
  marketplace?: string;
}

export interface InstallLingMarketplacePluginOptions extends ResolveLingPluginsOptions {
  dryRun?: boolean;
  marketplace: string;
  pluginName: string;
  scope?: "user" | "workspace";
}

export interface UninstallLingMarketplacePluginOptions extends ResolveLingPluginsOptions {
  pluginId?: string;
  pluginName?: string;
  marketplace?: string;
  removeCache?: boolean;
  /** 保留 data/<plugin-id> 用户数据目录（`ling plugins uninstall --keep-data`）。 */
  keepData?: boolean;
}

export interface UpdateLingMarketplacePluginOptions extends ResolveLingPluginsOptions {
  pluginId: string;
}

export interface ValidateLingPluginPathOptions extends ResolveLingPluginsOptions {
  path: string;
}

export interface LingPluginUpdateData extends LingPluginInstallData {
  previousVersion: string;
}

export interface RestoreBuiltinPluginOptions extends ResolveLingPluginsOptions {
  pluginId: string;
}

export interface ConfigureLingPluginOptions extends ResolveLingPluginsOptions {
  clearOptionKeys?: string[];
  dryRun?: boolean;
  options: Record<string, unknown>;
  pluginId: string;
  scope?: "user" | "workspace";
}

export interface ResetLingPluginConfigOptions extends ResolveLingPluginsOptions {
  pluginId: string;
  scope?: "user" | "workspace";
}

export interface ValidateLingPluginOptions extends ResolveLingPluginsOptions {
  marketplace?: string;
  pluginName?: string;
  source?: string;
}

export interface DescribeLingPluginOptions extends ResolveLingPluginsOptions {
  marketplace: string;
  pluginName: string;
}

export interface LingPluginInstallData {
  dependencyClosure: string[];
  installedPlugins: LingInstalledPluginData[];
  diagnostics: PluginLoadOutcome["diagnostics"];
}
