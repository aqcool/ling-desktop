import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  addSuppressedBuiltinInFileConfig,
  createConfigWithPluginMigrations,
  enablePluginsByDefaultInFileConfig,
  removePluginEnabledFromFileConfig,
  removePluginFromFileConfig,
  removeSuppressedBuiltinInFileConfig,
  updatePluginEnabledInFileConfig,
} from "@ling/adapters/config";
import {
  addMarketplace,
  describeMarketplacePlugin,
  ensureDefaultPluginMarketplaces,
  ensureMarketplaceManifestAvailable,
  getPluginDataDir,
  installMarketplacePlugin,
  listInstalledPluginRecords,
  loadKnownMarketplacesSync,
  loadMarketplaceManifestSync,
  parseMarketplaceSourceInput,
  removeMarketplace,
  uninstallMarketplacePlugin,
  updateMarketplace,
  validateLocalPluginPath,
  validateMarketplacePlugin,
  validateMarketplaceSource,
  type DescribeMarketplacePluginResult,
  type KnownMarketplaceRecord,
  type MarketplaceSource,
} from "@ling/adapters/plugins";
import type { PluginLoadOutcome } from "@ling/contracts";
import { LING_OFFICIAL_PLUGIN_MARKETPLACE } from "@ling/contracts";
import { LING_CUA_OFFICIAL_PLUGIN_ID, isLingCuaInternalFeatureEnabled } from "@ling/shared";
import { resolveOfficialPluginRoots } from "./app/bundled-plugins.js";
import { withPluginStorageLock } from "./lib/plugin-storage-lock.js";
import { removeStoredPluginSecrets, savePluginOptions } from "./plugin-secrets.js";
import {
  type ResolveLingPluginsOptions,
  type SetLingPluginEnabledOptions,
  type SetLingPluginEnabledResult,
  type AddLingMarketplaceOptions,
  type LingMarketplaceSummaryData,
  type RemoveLingMarketplaceOptions,
  type UpdateLingMarketplaceOptions,
  type LingMarketplaceUpdateData,
  type InstallLingMarketplacePluginOptions,
  type LingPluginInstallData,
  type UninstallLingMarketplacePluginOptions,
  type LingInstalledPluginData,
  type UpdateLingMarketplacePluginOptions,
  type LingPluginUpdateData,
  type ValidateLingPluginPathOptions,
  type RestoreBuiltinPluginOptions,
  type ConfigureLingPluginOptions,
  type ResetLingPluginConfigOptions,
  type ValidateLingPluginOptions,
  type DescribeLingPluginOptions,
} from "./plugin-contracts.js";
import {
  resolvePluginContext,
  resolveLingPlugins,
  resolvePluginSelector,
  resolvePluginConfigPath,
  toMarketplaceSummaryData,
  toMarketplaceRefreshDiagnostic,
  resolveDeclaredMarketplaceSources,
  resolveMarketplaceRefreshTargetIds,
  createMarketplaceSourceRepointDiagnostic,
  toPluginDiagnostic,
  toInstalledPluginData,
  materializeDeclaredMarketplaceForExplicitAction,
  toMarketplaceInstallDiagnostic,
  resolvePluginIdForMutation,
  normalizePluginOptions,
  normalizePluginOptionKeys,
} from "./plugin-resolution.js";

export {
  type ResolveLingPluginsOptions,
  type ListLingPluginsOptions,
  type SetLingPluginEnabledOptions,
  type SetLingPluginEnabledResult,
  type LingMarketplaceSummaryData,
  type LingAvailablePluginData,
  type LingInstalledPluginData,
  type LingPluginsOverviewData,
  type LingMarketplaceUpdateData,
  type AddLingMarketplaceOptions,
  type RemoveLingMarketplaceOptions,
  type UpdateLingMarketplaceOptions,
  type InstallLingMarketplacePluginOptions,
  type UninstallLingMarketplacePluginOptions,
  type UpdateLingMarketplacePluginOptions,
  type ValidateLingPluginPathOptions,
  type LingPluginUpdateData,
  type RestoreBuiltinPluginOptions,
  type ConfigureLingPluginOptions,
  type ResetLingPluginConfigOptions,
  type ValidateLingPluginOptions,
  type DescribeLingPluginOptions,
  type LingPluginInstallData,
} from "./plugin-contracts.js";
export {
  resolveLingPlugins,
  resolveLingPluginConfigWithSecrets,
  getLingPluginsOverview,
  enrichCachedClaudeMarketplaceIconsForOverview,
  listLingPlugins,
  isWorkspacePluginConfigPath,
  resolveMarketplaceRefreshTargetIds,
} from "./plugin-resolution.js";

/** 所有写入入口（包括独立 CLI）共用此边界。组合操作显式传递当次锁，避免递归等待。 */
function pluginMutation<O extends ResolveLingPluginsOptions, T>(
  operation: (options: O) => Promise<T>,
): (options: O) => Promise<T> {
  return async (options) => {
    const root =
      options.pluginStorageRoot ?? (await resolvePluginContext(options)).pluginStorageRoot;
    return withPluginStorageLock(
      root,
      (lock) =>
        operation({
          ...options,
          pluginStorageRoot: lock.root,
          pluginStorageLock: lock,
        }),
      options.pluginStorageLock,
      options.abortSignal ?? options.pluginPreparation?.signal,
    );
  };
}

export const setLingPluginEnabled = pluginMutation(setLingPluginEnabledLocked);

async function setLingPluginEnabledLocked(
  options: SetLingPluginEnabledOptions,
): Promise<SetLingPluginEnabledResult> {
  const workingDirectory = resolve(options.workingDirectory ?? process.cwd());
  const configResult =
    options.configResult ??
    (await createConfigWithPluginMigrations({
      env: options.env,
      projectConfigPath: options.projectConfigPath,
      workingDirectory,
      skipUserConfig: options.skipUserConfig,
      userConfigPath: options.userConfigPath,
    }));
  const outcome = await resolveLingPlugins({
    ...options,
    configResult,
    workingDirectory,
  });
  const plugin = resolvePluginSelector(options.plugin, outcome.plugins);
  const patch = await updatePluginEnabledInFileConfig(
    resolvePluginConfigPath(options, configResult, workingDirectory),
    plugin.id,
    options.enabled,
  );

  return {
    enabled: patch.enabled,
    path: patch.path,
    plugin: {
      ...plugin,
      enabled: patch.enabled,
    },
  };
}

export const addLingPluginMarketplace = pluginMutation(addLingPluginMarketplaceLocked);

async function addLingPluginMarketplaceLocked(
  options: AddLingMarketplaceOptions,
): Promise<LingMarketplaceSummaryData> {
  const { pluginStorageRoot } = await resolvePluginContext(options);
  const source = applySparsePaths(
    await parseMarketplaceSourceInput(options.source),
    options.sparsePaths,
  );
  if (options.dryRun === true) {
    return {
      id: "dry-run",
      name: "dry-run",
      source: source as unknown as Record<string, unknown>,
      pluginCount: 0,
      isOfficial: false,
    };
  }
  const record = await addMarketplace({
    signal: options.abortSignal,
    source,
    storageRoot: pluginStorageRoot,
  });
  return toMarketplaceSummaryData(record);
}

export const removeLingPluginMarketplace = pluginMutation(removeLingPluginMarketplaceLocked);

async function removeLingPluginMarketplaceLocked(
  options: RemoveLingMarketplaceOptions,
): Promise<void> {
  const { pluginStorageRoot } = await resolvePluginContext(options);
  await removeMarketplace({
    marketplace: options.marketplace,
    storageRoot: pluginStorageRoot,
  });
}

const updateMarketplaceWithLock = pluginMutation(updateLingPluginMarketplaceLocked);

export async function updateLingPluginMarketplace(
  options: UpdateLingMarketplaceOptions,
): Promise<LingMarketplaceUpdateData> {
  try {
    return await updateMarketplaceWithLock(options);
  } catch (error) {
    // 刷新接口以 diagnostics 返回取消；锁的准入检查可能先于市场初始化，不能因此改成抛错或写入默认目录。
    if (!options.abortSignal?.aborted || options.abortSignal.reason !== error) throw error;
    return {
      marketplaces: [],
      diagnostics: [toMarketplaceRefreshDiagnostic(error, options.marketplace)],
    };
  }
}

async function updateLingPluginMarketplaceLocked(
  options: UpdateLingMarketplaceOptions,
): Promise<LingMarketplaceUpdateData> {
  const { configResult, pluginStorageRoot } = await resolvePluginContext(options);
  await ensureDefaultPluginMarketplaces(pluginStorageRoot);
  const declared = resolveDeclaredMarketplaceSources({
    configResult,
  });
  const known = loadKnownMarketplacesSync(pluginStorageRoot);
  const knownById = new Map(known.map((record) => [record.id, record]));
  const targetIds = resolveMarketplaceRefreshTargetIds({
    declaredIds: declared.keys(),
    knownIds: knownById.keys(),
    marketplace: options.marketplace,
  });
  if (
    options.marketplace &&
    !knownById.has(options.marketplace) &&
    !declared.has(options.marketplace)
  ) {
    throw new Error(`Marketplace not found: ${options.marketplace}`);
  }

  const updated: KnownMarketplaceRecord[] = [];
  const declarationDiagnostics: PluginLoadOutcome["diagnostics"] = [];
  for (const marketplaceId of targetIds) {
    const declarationSource = declared.get(marketplaceId);
    const knownRecord = knownById.get(marketplaceId);
    if (
      options.marketplace &&
      declarationSource &&
      knownRecord &&
      !isDeepStrictEqual(knownRecord.source, declarationSource)
    ) {
      declarationDiagnostics.push(createMarketplaceSourceRepointDiagnostic(marketplaceId));
      continue;
    }
    if (declarationSource && !knownRecord) {
      try {
        updated.push(
          await addMarketplace({
            expectedId: marketplaceId,
            signal: options.abortSignal,
            source: declarationSource,
            storageRoot: pluginStorageRoot,
          }),
        );
      } catch (error) {
        declarationDiagnostics.push(toMarketplaceRefreshDiagnostic(error, marketplaceId));
      }
      continue;
    }
    updated.push(
      ...(await updateMarketplace({
        marketplace: marketplaceId,
        signal: options.abortSignal,
        storageRoot: pluginStorageRoot,
      })),
    );
  }

  // map 回调只吃第一个参数：toMarketplaceSummaryData 的第二参是 featured，不能接 map 的 index。
  const records = loadKnownMarketplacesSync(pluginStorageRoot);
  const selectedFailures = records.flatMap((record): PluginLoadOutcome["diagnostics"] => {
    if (options.marketplace && record.id !== options.marketplace) return [];
    if (!record.lastRefreshFailure) return [];
    return [
      {
        code: record.lastRefreshFailure.code,
        message: record.lastRefreshFailure.message,
        pluginId: record.id,
        severity: "error",
      },
    ];
  });
  return {
    marketplaces: updated.map((record) => toMarketplaceSummaryData(record)),
    diagnostics: [...declarationDiagnostics, ...selectedFailures],
  };
}

export const installLingMarketplacePlugin = pluginMutation(installLingMarketplacePluginLocked);

async function installLingMarketplacePluginLocked(
  options: InstallLingMarketplacePluginOptions,
): Promise<LingPluginInstallData> {
  const { configResult, pluginStorageRoot, workingDirectory } = await resolvePluginContext(options);
  await ensureDefaultPluginMarketplaces(pluginStorageRoot);
  if (options.dryRun === true) {
    const declarationSource = resolveDeclaredMarketplaceSources({
      configResult,
    }).get(options.marketplace);
    const known = loadKnownMarketplacesSync(pluginStorageRoot).find(
      (record) => record.id === options.marketplace,
    );
    if (declarationSource && known && !isDeepStrictEqual(known.source, declarationSource)) {
      return {
        dependencyClosure: [],
        installedPlugins: [],
        diagnostics: [createMarketplaceSourceRepointDiagnostic(options.marketplace)],
      };
    }
    if (
      declarationSource &&
      (!known || !loadMarketplaceManifestSync(pluginStorageRoot, options.marketplace))
    ) {
      return {
        dependencyClosure: [],
        installedPlugins: [],
        diagnostics: (
          await validateMarketplaceSource({
            expectedId: options.marketplace,
            pluginName: options.pluginName,
            signal: options.abortSignal,
            source: declarationSource,
            storageRoot: pluginStorageRoot,
          })
        ).map(toPluginDiagnostic),
      };
    }
    return {
      dependencyClosure: [],
      installedPlugins: [],
      diagnostics: (
        await validateMarketplacePlugin({
          marketplace: options.marketplace,
          name: options.pluginName,
          storageRoot: pluginStorageRoot,
        })
      ).map(toPluginDiagnostic),
    };
  }
  const pluginId = `${options.pluginName}@${options.marketplace}`;
  const bundledEntry = loadMarketplaceManifestSync(
    pluginStorageRoot,
    options.marketplace,
  )?.plugins.find((entry) => entry.name === options.pluginName);
  const isSuppressedBundledOfficial =
    options.marketplace === LING_OFFICIAL_PLUGIN_MARKETPLACE &&
    configResult.config.plugins.suppressedBuiltins.includes(pluginId) &&
    (bundledEntry?.source === "filesystem" || bundledEntry?.source === "sea");
  if (isSuppressedBundledOfficial) {
    // 内置插件的 filesystem/SEA entry 只是 Catalog 指针，不是普通 Marketplace source。
    // 直接安装必须复用 restore，避免把同一份官方 cache 写进 installed_plugins.json，
    // 否则卸载/更新会把内置资产误判成用户安装并破坏恢复语义。
    // 安装与恢复属于同一次持锁操作；复用核心，不重复获取文件锁。
    await restoreBuiltinPluginCore({ ...options, configResult, pluginId });
    const fresh = await resolvePluginContext({ ...options, configResult: undefined });
    const outcome = await resolveLingPlugins({
      ...options,
      configResult: fresh.configResult,
      pluginStorageRoot: fresh.pluginStorageRoot,
    });
    const restored = outcome.plugins.find((plugin) => plugin.id === pluginId);
    if (!restored) {
      return {
        dependencyClosure: [],
        installedPlugins: [],
        diagnostics: [
          toPluginDiagnostic({
            code: "plugin_not_found",
            message: `Bundled plugin could not be restored: ${pluginId}`,
            pluginId,
            severity: "error",
          }),
        ],
      };
    }
    const now = new Date().toISOString();
    return {
      dependencyClosure: [pluginId],
      installedPlugins: [
        toInstalledPluginData(
          {
            id: restored.id,
            name: restored.name,
            marketplace: restored.marketplace,
            version: restored.version ?? "",
            installPath: restored.rootPath,
            installedAt: now,
            updatedAt: now,
            scope: "user",
          },
          restored.enabled,
          restored,
        ),
      ],
      diagnostics: [],
    };
  }
  let installed: Awaited<ReturnType<typeof installMarketplacePlugin>>;
  try {
    await materializeDeclaredMarketplaceForExplicitAction({
      configResult,
      marketplaceId: options.marketplace,
      pluginStorageRoot,
      abortSignal: options.abortSignal,
      workingDirectory,
    });
    installed = await installMarketplacePlugin({
      signal: options.abortSignal,
      marketplace: options.marketplace,
      name: options.pluginName,
      // package/cache/installed record 是目标 Host 的 User inventory；
      // 旧协议的 Workspace scope 仅为兼容保留，不能改变 Marketplace 默认启用写入 User config
      // 的语义。installed record 没有 workspace identity，不能让它参与 Workspace 配置归属。
      scope: "user",
      storageRoot: pluginStorageRoot,
    });
  } catch (error) {
    return {
      dependencyClosure: [],
      installedPlugins: [],
      diagnostics: [
        toMarketplaceInstallDiagnostic(error, `${options.pluginName}@${options.marketplace}`),
      ],
    };
  }
  if (options.marketplace === LING_OFFICIAL_PLUGIN_MARKETPLACE) {
    // 官方 marketplace 复用内置插件的 id 空间。若同名 CDN 插件重新安装，
    // 清掉历史内置 suppression，否则 Runtime 仍会把已拥有的安装误判为 suppressed。
    for (const record of installed.installed) {
      await removeSuppressedBuiltinInFileConfig(configResult.sources.user.path, record.id);
    }
  }
  // Marketplace 只管理 Host User inventory；即使旧协议调用方传入 workspace scope，
  // 安装即默认启用也必须写入 User config，不能把 Marketplace 动作变成 Workspace override。
  // 仅作用于用户配置里尚未显式声明的 id（停用后重装等显式选择不被覆盖）。
  const { enabledIds } = await enablePluginsByDefaultInFileConfig(
    configResult.sources.user.path,
    installed.installed.map((record) => record.id),
  );
  const enabledIdSet = new Set(enabledIds);
  // 已有显式配置的，沿用其当前启用态；本次新置默认启用的标记为 true。
  const enabledById = (id: string): boolean =>
    enabledIdSet.has(id) || (configResult.config.plugins.enabledPlugins[id] ?? false);
  return {
    dependencyClosure: installed.closure,
    installedPlugins: installed.installed.map((record) =>
      toInstalledPluginData(record, enabledById(record.id)),
    ),
    diagnostics: [],
  };
}

export const uninstallLingMarketplacePlugin = pluginMutation(
  async (
    options: UninstallLingMarketplacePluginOptions,
  ): Promise<LingInstalledPluginData | null> => {
    const { configResult, pluginSecretsPath, pluginStorageRoot, workingDirectory } =
      await resolvePluginContext(options);
    const pluginId = resolvePluginIdForMutation(options);

    // 官方 CDN marketplace 与内置插件共享 ling-plugins-official id 空间，且其缓存
    // 也位于 official cache 下。若先看 runtime source="official"，会把已有
    // installed_plugins.json 记录的 CDN 插件误判成内置插件，只写 suppression 却不删安装记录，
    // 导致 UI 永远保持 installed、无法重装。持久化安装记录是 marketplace 所有权的权威证据，
    // 必须优先于运行时来源分类；同时清掉可能遗留的错误 suppression，让状态自愈。
    const installedRecord = listInstalledPluginRecords(pluginStorageRoot).find(
      (record) => record.id === pluginId,
    );
    if (installedRecord) {
      const removed = await uninstallMarketplacePlugin({
        pluginId,
        // 卸载语义即彻底清除：除非调用方显式传 removeCache=false，否则连缓存与 data 目录一起删。
        removeCache: options.removeCache ?? true,
        keepData: options.keepData,
        storageRoot: pluginStorageRoot,
      });
      if (!removed) return null;
      await removePluginFromFileConfig(configResult.sources.user.path, removed.id);
      await removeSuppressedBuiltinInFileConfig(configResult.sources.user.path, removed.id);
      // 卸载是彻底清理：私有文件里 user 与全部 workspaces 的条目一起删。
      await removeStoredPluginSecrets(pluginSecretsPath, removed.id, "all");
      return toInstalledPluginData(removed, false);
    }

    // 内置（官方）插件不在 installed_plugins.json 里，无法走 marketplace 卸载路径。
    // 卸载只改变 Runtime 抑制态并清理用户数据/config；Catalog 与不可变 cache 必须保留，
    // 这样详情页仍能离线读取组件，且恢复动作不依赖重新下载或重新构造目录。
    const outcome = await resolveLingPlugins({
      ...options,
      configResult,
      pluginStorageRoot,
      workingDirectory,
    });
    const builtin = outcome.plugins.find(
      (plugin) => plugin.id === pluginId && plugin.source === "official",
    );
    if (builtin) {
      await addSuppressedBuiltinInFileConfig(configResult.sources.user.path, pluginId);
      // 先清掉 user config 里的 enabledPlugins[id] 与 options[id]，再删目录：抑制标记已是
      // 唯一真相源（写入用原子 temp+rename），即使后续删除抛错，下次 resolve 也会跳过并补删
      // 缓存；把 config 清理放在删除之前可保证「恢复时从干净状态开始」即便删除中途失败。
      await removePluginFromFileConfig(configResult.sources.user.path, pluginId);
      await removeStoredPluginSecrets(pluginSecretsPath, pluginId, "all");
      // 不删除官方 cache：它与 Marketplace Catalog 同属详情/恢复所需的只读资产。
      if (options.keepData !== true) {
        await rm(getPluginDataDir(pluginStorageRoot, pluginId), { force: true, recursive: true });
      }
      const now = new Date().toISOString();
      return toInstalledPluginData(
        {
          id: builtin.id,
          name: builtin.name,
          marketplace: builtin.marketplace,
          version: builtin.version ?? "",
          installPath: builtin.rootPath,
          installedAt: now,
          updatedAt: now,
          scope: "user",
        },
        false,
      );
    }

    return null;
  },
);

/**
 * `ling plugins update <plugin>`：先刷新所属 marketplace 目录，再按同一条目重装。
 * cacheMarketplacePlugin 对已存在的安装记录做原地覆盖并保留 installedAt；启用态只会给
 * 用户配置里尚未显式声明的 id 补默认值，因此更新不会改变用户已经做过的开关选择。
 */
export const updateLingMarketplacePlugin = pluginMutation(updateLingMarketplacePluginLocked);

async function updateLingMarketplacePluginLocked(
  options: UpdateLingMarketplacePluginOptions,
): Promise<LingPluginUpdateData> {
  const { pluginStorageRoot } = await resolvePluginContext(options);
  const record = listInstalledPluginRecords(pluginStorageRoot).find(
    (installed) => installed.id === options.pluginId,
  );
  if (!record) throw new Error(`Plugin not installed: ${options.pluginId}`);
  const refreshed = await updateLingPluginMarketplace({
    ...options,
    marketplace: record.marketplace,
  });
  const refreshErrors = refreshed.diagnostics.filter((item) => item.severity === "error");
  if (refreshErrors.length > 0) {
    return {
      dependencyClosure: [],
      installedPlugins: [],
      diagnostics: refreshErrors,
      previousVersion: record.version,
    };
  }
  const installed = await installLingMarketplacePlugin({
    ...options,
    marketplace: record.marketplace,
    pluginName: record.name,
    scope: record.scope,
  });
  return { ...installed, previousVersion: record.version };
}

/** `ling plugins validate <path>`：只读校验本地插件目录或 marketplace 目录。 */
export async function validateLingPluginPath(
  options: ValidateLingPluginPathOptions,
): Promise<PluginLoadOutcome["diagnostics"]> {
  const { pluginStorageRoot } = await resolvePluginContext(options);
  return (
    await validateLocalPluginPath({
      path: options.path,
      signal: options.abortSignal,
      storageRoot: pluginStorageRoot,
    })
  ).map(toPluginDiagnostic);
}

function applySparsePaths(
  source: MarketplaceSource,
  sparsePaths: string[] | undefined,
): MarketplaceSource {
  const paths = (sparsePaths ?? []).map((item) => item.trim()).filter((item) => item.length > 0);
  if (paths.length === 0) return source;
  if (source.source !== "git" && source.source !== "github") {
    throw new Error("--sparse only applies to git or GitHub marketplace sources");
  }
  return { ...source, sparsePaths: paths };
}

/**
 * 恢复一个被抑制（uninstall）的内置（官方）插件的无锁核心。
 *
 * 调用方可能已经持有同一 storageRoot 的 storage lock（例如协议 install handler），
 * 因此核心不能再次获取 promise-chain lock；公开入口再负责提供锁保护。
 */
async function restoreBuiltinPluginCore(options: RestoreBuiltinPluginOptions): Promise<void> {
  const lingCuaPluginId = LING_CUA_OFFICIAL_PLUGIN_ID;
  if (
    options.pluginId === lingCuaPluginId &&
    !isLingCuaInternalFeatureEnabled(options.env ?? process.env)
  ) {
    // overview 虽然隐藏了恢复入口，但协议调用仍可绕过 UI 写用户配置。
    // 功能开关关闭时在写盘前失败，确保用户配置与插件缓存都保持零痕迹。
    throw new Error("computer-use built-in plugin requires LING_CUA_PRODUCT_HELPER to be enabled");
  }
  const { configResult, pluginStorageRoot } = await resolvePluginContext(options);
  // 准备取消或失败时不能先改变配置；seed 不按抑制态过滤，成功后再提交恢复。
  options.pluginPreparation?.signal.throwIfAborted();
  options.pluginPreparation?.invalidate();
  await resolveOfficialPluginRoots({
    preparation: options.pluginPreparation,
    storageRoot: pluginStorageRoot,
  });
  options.pluginPreparation?.signal.throwIfAborted();
  await removeSuppressedBuiltinInFileConfig(configResult.sources.user.path, options.pluginId);
}

export const restoreBuiltinPlugin = pluginMutation(restoreBuiltinPluginCore);

export const configureLingPlugin = pluginMutation(configureLingPluginLocked);

async function configureLingPluginLocked(options: ConfigureLingPluginOptions): Promise<void> {
  const normalizedOptions = normalizePluginOptions(options.options);
  const clearOptionKeys = normalizePluginOptionKeys(options.clearOptionKeys);
  const { configResult, pluginSecretsPath, pluginStorageRoot, workingDirectory } =
    await resolvePluginContext(options);
  const outcome = await resolveLingPlugins({
    ...options,
    configResult,
    pluginStorageRoot,
    workingDirectory,
  });
  const plugin = resolvePluginSelector(options.pluginId, outcome.plugins);
  if (options.dryRun === true) return;
  await savePluginOptions({
    clearOptionKeys,
    configPath: resolvePluginConfigPath(options, configResult, workingDirectory),
    options: normalizedOptions,
    plugin,
    // workspace 配置固定写 <workingDirectory>/.ling/config.json，它的 baseDir 就是 workingDirectory。
    scope:
      options.scope === "workspace"
        ? { kind: "workspace", root: workingDirectory }
        : { kind: "user" },
    secretsPath: pluginSecretsPath,
  });
}

/** 删除指定 scope 的 Plugin 配置键，使 Workspace scope 回退到 User。 */
export const resetLingPluginConfig = pluginMutation(resetLingPluginConfigLocked);

async function resetLingPluginConfigLocked(
  options: ResetLingPluginConfigOptions,
): Promise<{ path: string; pluginId: string }> {
  const { configResult, pluginSecretsPath, workingDirectory } = await resolvePluginContext(options);
  const path = resolvePluginConfigPath(options, configResult, workingDirectory);
  if (options.scope === "workspace") {
    // “恢复继承”只删除 Workspace 的 enable override。options 是独立配置维度，
    // 不能因为用户恢复开关继承而把 Workspace options/secret 一并抹掉（私有文件同语义，保留）。
    await removePluginEnabledFromFileConfig(path, options.pluginId);
  } else {
    await removePluginFromFileConfig(path, options.pluginId);
    await removeStoredPluginSecrets(pluginSecretsPath, options.pluginId, { kind: "user" });
  }
  return { path, pluginId: options.pluginId };
}

export const validateLingPlugin = pluginMutation(validateLingPluginLocked);

async function validateLingPluginLocked(
  options: ValidateLingPluginOptions,
): Promise<PluginLoadOutcome["diagnostics"]> {
  const { pluginStorageRoot } = await resolvePluginContext(options);
  await ensureDefaultPluginMarketplaces(pluginStorageRoot);
  if (options.source) {
    try {
      const source = await parseMarketplaceSourceInput(options.source);
      return (
        await validateMarketplaceSource({
          source,
          storageRoot: pluginStorageRoot,
        })
      ).map(toPluginDiagnostic);
    } catch (error) {
      return [
        {
          code: "plugin_marketplace_invalid",
          message: error instanceof Error ? error.message : String(error),
          severity: "error",
        },
      ];
    }
  }
  if (options.marketplace && options.pluginName) {
    try {
      await ensureMarketplaceManifestAvailable({
        marketplace: options.marketplace,
        storageRoot: pluginStorageRoot,
      });
    } catch (error) {
      return [
        {
          code: "plugin_marketplace_invalid",
          message: error instanceof Error ? error.message : String(error),
          pluginId: `${options.pluginName}@${options.marketplace}`,
          severity: "error",
        },
      ];
    }
    return (
      await validateMarketplacePlugin({
        marketplace: options.marketplace,
        name: options.pluginName,
        storageRoot: pluginStorageRoot,
      })
    ).map(toPluginDiagnostic);
  }
  return [];
}

export async function describeLingPlugin(
  options: DescribeLingPluginOptions,
): Promise<DescribeMarketplacePluginResult> {
  const { pluginStorageRoot } = await resolvePluginContext(options);
  // 默认市场登记由 ensureMarketplaceManifestAvailable 在写锁内完成；这里不再无锁写 known 列表。
  return await describeMarketplacePlugin({
    marketplace: options.marketplace,
    name: options.pluginName,
    storageRoot: pluginStorageRoot,
    withWriteLock: (write) =>
      withPluginStorageLock(
        pluginStorageRoot,
        write,
        options.pluginStorageLock,
        options.abortSignal,
      ),
  });
}
