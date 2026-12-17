import { z } from "zod";
import { LING_PROVIDERS, type LingProvider } from "./providers.js";

export const LING_AGENT_PROVIDER = LING_PROVIDERS[0];
export const LING_AGENT_PROVIDER_LABEL = "Ling Agent";

/**
 * 解析持久化/relay 数据时的 provider 归一 schema：
 * 已移除的第三方 provider 历史值仅作为归一化输入保留，统一收敛为 Pi；
 * 其它非法值保持拒绝，与收窄前的校验边界一致。
 */
export const legacyLingProviderSchema = z
  .enum([...LING_PROVIDERS, "claude", "opencode", "gemini", "codex", "glm"])
  .transform((): typeof LING_AGENT_PROVIDER => LING_AGENT_PROVIDER);

export const LING_ENABLED_AGENT_PROVIDERS = [
  LING_AGENT_PROVIDER,
] as const satisfies readonly LingProvider[];

export function normalizeAgentProviderToLingAgent(_provider?: LingProvider | null): LingProvider {
  return LING_AGENT_PROVIDER;
}

export function normalizeAgentProvidersToLingAgent(
  _providers?: ReadonlyArray<LingProvider> | null,
): LingProvider[] {
  return [...LING_ENABLED_AGENT_PROVIDERS];
}

export function isLingAgentProvider(
  provider: LingProvider | null | undefined,
): provider is typeof LING_AGENT_PROVIDER {
  return provider === LING_AGENT_PROVIDER;
}
