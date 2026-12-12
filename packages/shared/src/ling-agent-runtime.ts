/** Electron 直接执行的本地 Pi 入口，独立于远程 Agent 的二进制与启动参数。 */
export const DESKTOP_PI_BUNDLE = ["glm", "pi.cjs"] as const;

export type LingAgentBinaryKind = "native-binary";

export interface LingAgentRuntimeDescriptor {
  binaryKind: LingAgentBinaryKind;
  binaryEnvVar: string;
  bundledResourceDir: string;
  version: string;
  spawnArgs: string[];
  nativeConfigDir: string;
  nativeConfigFileName: string;
  missingBinaryMessage: string;
  resolveEntrySegments(platform: string): string[];
}

export function resolvePlatformBinaryName(binaryName: string, platform: string): string {
  return platform === "win32" ? `${binaryName}.exe` : binaryName;
}

export const LING_AGENT_RUNTIME: LingAgentRuntimeDescriptor = {
  binaryKind: "native-binary",
  binaryEnvVar: "GLM_BINARY_PATH",
  bundledResourceDir: "glm",
  version: "0.13.3",
  spawnArgs: ["app-server", "--stdio"],
  nativeConfigDir: ".ling/cli",
  nativeConfigFileName: "config.json",
  missingBinaryMessage:
    "[Ling Agent] glm binary 未找到，请设置 LING_AGENT_WORKDIR、GLM_BINARY_PATH 或先准备 GLM 运行时资源",
  resolveEntrySegments: (platform) => [resolvePlatformBinaryName("ling-agent", platform)],
};

export function getLingAgentRuntime(): LingAgentRuntimeDescriptor {
  return LING_AGENT_RUNTIME;
}
