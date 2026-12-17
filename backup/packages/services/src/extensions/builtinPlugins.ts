import { piWebSearchConfigSchema } from "@ling/shared";
import { createServiceLogger } from "../logger/serviceLogger.js";
import { createPackageSettings } from "./packageSettings.js";
import { createHash } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { atomicWritePrivateTextFile } from "@ling/shared/node";
import {
  builtinDesktopPlugins,
  validateExtensionManifest,
  type BuiltinDesktopPluginId,
  type DesktopPackageChoice,
  type DesktopPackage,
} from "@ling/shared/extension-host";

// 只接受随应用编译的插件。第三方 Pi 包的安装源、名称、清单都不能指定原生页面。
const descriptors = builtinDesktopPlugins.map((plugin) => {
  const result = validateExtensionManifest(plugin.extension);
  if (result.status !== "ok") throw new Error(plugin.pluginId + ": " + result.reason);
  return {
    pluginId: plugin.pluginId,
    fingerprint: createHash("sha256").update(JSON.stringify(plugin)).digest("hex"),
  };
});
const disabledPath = (dir: string, id: BuiltinDesktopPluginId) => join(dir, "disabled", id);

export async function isBuiltinPluginEnabled(dir: string, id: BuiltinDesktopPluginId) {
  const plugin = builtinDesktopPlugins.find((item) => item.pluginId === id);
  if (!plugin) throw new Error("Unknown built-in plugin");
  const { security } = plugin;
  try {
    const marker = await readFile(disabledPath(dir, id), "utf8");
    // 只有明确的停用记录才能关闭安全插件，读取失败或记录损坏时保持开启。
    return security && marker !== "disabled\n";
  } catch (error) {
    if (security) return true;
    return (error as NodeJS.ErrnoException).code === "ENOENT";
  }
}

export async function readBuiltinPlugins(dir: string, choice?: DesktopPackageChoice) {
  if (choice) {
    const plugin = descriptors.find((item) => item.pluginId === choice.pluginId);
    if (!plugin || choice.fingerprint !== plugin.fingerprint)
      throw new Error("Invalid built-in plugin selection");
    const file = disabledPath(dir, plugin.pluginId);
    if (choice.enabled) await rm(file, { force: true });
    else await atomicWritePrivateTextFile(file, "disabled\n");
  }
  return Promise.all(
    descriptors.map(async (plugin) => ({
      ...plugin,
      enabled: await isBuiltinPluginEnabled(dir, plugin.pluginId),
    })),
  );
}

// 只信任随桌面编译的字段定义，不能由调用方把密钥声明为普通文本来读回。
export const webSearchPackage: DesktopPackage = {
  ...descriptors.find((plugin) => plugin.pluginId === "builtin-web-search")!,
  source: "builtin-web-search",
  enabled: true,
  settings: [
    {
      key: "strategy",
      label: "Search strategy",
      type: "select",
      options: piWebSearchConfigSchema.shape.strategy.unwrap().options,
    },
    { key: "exaApiKey", label: "Exa API Key", type: "secret" },
  ],
};

export async function readWebSearchPreferences(
  dir: string,
  credentials: Parameters<typeof createPackageSettings>[0],
) {
  if (!(await isBuiltinPluginEnabled(dir, "builtin-web-search")))
    return { piWebSearchEnabled: false };
  try {
    const values = await createPackageSettings(credentials).configuration(webSearchPackage);
    const config = piWebSearchConfigSchema.parse(values);
    // 用户限制为仅当前模型时，密钥也不应离开 Host。
    if (config.strategy === "model") delete config.exaApiKey;
    return { piWebSearchEnabled: true, piWebSearch: config };
  } catch {
    // 读不到策略时不能默认为允许向第三方发送查询，也不应阻塞普通对话。
    createServiceLogger("web-search").warn(undefined, "读取网络检索配置失败，本轮关闭内置检索");
    return { piWebSearchEnabled: false };
  }
}
