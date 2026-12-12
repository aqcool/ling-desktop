import {
  LING_AGENT_PROVIDER,
  LING_AGENT_PROVIDER_LABEL,
  type LingProvider,
} from "@ling/shared";

export const LING_AGENT_PROVIDERS: LingProvider[] = [LING_AGENT_PROVIDER];

export const LING_AGENT_PROVIDER_LABELS: Record<LingProvider, string> = {
  glm: LING_AGENT_PROVIDER_LABEL,
};

export function supportsLingSessionFork(provider: LingProvider): boolean {
  void provider;
  // 功能开关：fork 入口恢复对所有 Ling provider 开放；实际可操作性仍由 task 状态、
  // assistant 目标和运行中保护 guard 控制，避免把 active/failed 分支暴露为可 fork。
  return true;
}

export function shouldHideLingSessionForkAction(provider: LingProvider): boolean {
  return !supportsLingSessionFork(provider);
}
