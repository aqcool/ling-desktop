import { materializeLingBuiltinProviderConfig } from "@ling/services/node";

declare const __LING_BUILTIN_PROVIDER_CONFIG_JSON__: string | undefined;

export interface MaterializeBundledLingBuiltinProviderConfigOptions {
  readonly environmentConfigRoot: string;
  readonly content: string;
}

/** 返回构建时嵌入远端 Server 的 Ling Built-in Provider Config。 */
export function readBundledLingBuiltinProviderConfig(): string {
  if (typeof __LING_BUILTIN_PROVIDER_CONFIG_JSON__ !== "string") {
    throw new Error("当前构建未嵌入 Ling Built-in Provider Config");
  }
  return __LING_BUILTIN_PROVIDER_CONFIG_JSON__;
}

/**
 * 将 Ling Built-in Config 原子物化到所属环境的固定资源副本。
 * 升级前退出旧进程；不保留按内容 hash 增长的历史文件。
 */
export async function materializeBundledLingBuiltinProviderConfig(
  options: MaterializeBundledLingBuiltinProviderConfigOptions,
): Promise<string> {
  return materializeLingBuiltinProviderConfig(options);
}
