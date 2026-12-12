export const LING_BUILTIN_PROVIDER_CONFIG_FILE_ENV = "LING_BUILTIN_PROVIDER_CONFIG_FILE";
export const LING_BUILTIN_PROVIDER_BUNDLED_CONFIG_FILE_ENV =
  "LING_BUILTIN_PROVIDER_BUNDLED_CONFIG_FILE";
export const LING_PERSONAL_PROVIDER_CONFIG_FILE_ENV = "LING_PERSONAL_PROVIDER_CONFIG_FILE";
export const PERSONAL_PROVIDER_CONFIG_FILE_NAME = "provider_config.json";

export interface NodeProviderRuntimePaths {
  readonly lingBuiltinFilePath: string;
  readonly personalFilePath: string;
}

export function createNodeProviderRuntimePathEnv(
  paths: NodeProviderRuntimePaths,
): Record<string, string> {
  return {
    [LING_BUILTIN_PROVIDER_CONFIG_FILE_ENV]: paths.lingBuiltinFilePath,
    [LING_PERSONAL_PROVIDER_CONFIG_FILE_ENV]: paths.personalFilePath,
  };
}

export function resolveNodeProviderRuntimePaths(
  env: Readonly<Record<string, string | undefined>>,
): NodeProviderRuntimePaths | null {
  const lingBuiltinFilePath = env[LING_BUILTIN_PROVIDER_CONFIG_FILE_ENV]?.trim();
  const personalFilePath = env[LING_PERSONAL_PROVIDER_CONFIG_FILE_ENV]?.trim();
  if (!lingBuiltinFilePath && !personalFilePath) return null;
  if (!lingBuiltinFilePath || !personalFilePath) {
    throw new Error("Ling Built-in 与 Personal Provider Config 路径必须同时提供");
  }
  return Object.freeze({ lingBuiltinFilePath, personalFilePath });
}
