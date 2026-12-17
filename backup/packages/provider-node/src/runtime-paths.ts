export const LING_PERSONAL_PROVIDER_CONFIG_FILE_ENV = "LING_PERSONAL_PROVIDER_CONFIG_FILE";
export const PERSONAL_PROVIDER_CONFIG_FILE_NAME = "provider_config.json";

export function createNodeProviderRuntimePathEnv(paths: {
  PI_CODING_AGENT_DIR: string;
  personalFilePath: string;
}): Record<string, string> {
  return {
    PI_CODING_AGENT_DIR: paths.PI_CODING_AGENT_DIR,
    [LING_PERSONAL_PROVIDER_CONFIG_FILE_ENV]: paths.personalFilePath,
  };
}

export function resolveNodeProviderRuntimePaths(env: Readonly<Record<string, string | undefined>>) {
  const personalFilePath = env[LING_PERSONAL_PROVIDER_CONFIG_FILE_ENV]?.trim();
  return personalFilePath
    ? { personalFilePath, agentDir: env.PI_CODING_AGENT_DIR?.trim() || undefined }
    : null;
}
