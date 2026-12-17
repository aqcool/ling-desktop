import { isLingAgentProvider, type LingProvider } from "@ling/shared";
import type { ModelSelectionView } from "@ling/services";
import type { ProviderConfigObject } from "@ling/provider";
import { decodeCustomModelValue, encodeCustomModelValue } from "@/lib/lingCustomModelValue.js";

export interface ModelSelectGroupItem {
  key: string;
  value: string;
  name: string;
  badgeLabel?: string;
  lockedReason?: string;
  supportsVisionInput?: boolean;
  contextWindow?: number;
}

export interface ModelSelectGroup {
  key: string;
  label: string;
  labelBadge?: string;
  logo?: ProviderConfigObject["logo"];
  items: ModelSelectGroupItem[];
}

export interface ModelProviderGroupLabelOptions {
  apiKeyLabel?: string;
  apiKeyBadgeLabel?: string;
}

function supportsRegistryApiFormat(
  selectedProvider: LingProvider,
  apiFormat: string | null | undefined,
): boolean {
  if (!apiFormat) return false;
  // 运行时统一使用 Pi；三方 CLI 的 api format 差异已随 provider 下线。
  return isLingAgentProvider(selectedProvider);
}

export function formatModelDisplayName(modelId: string, displayName?: string | null): string {
  const name = displayName?.trim();
  if (name && name !== modelId) return name.replace(/^GPT (?=\d)/, "GPT-");

  // 旧 Host 和仅配置 ID 的模型没有独立显示名。只格式化可识别的系列，保留未知 ID。
  const [family, ...parts] = modelId.split("-");
  const brand = ["GPT", "GLM", "Gemini", "DeepSeek", "Claude", "Grok"].find(
    (label) => label.toLowerCase() === family?.toLowerCase(),
  );
  if (!brand || !parts.length) return modelId;

  const suffix = parts.map((part) => part.replace(/^[a-z]/, (c) => c.toUpperCase())).join(" ");
  const separator = (brand === "GPT" || brand === "GLM") && /^\d/.test(suffix) ? "-" : " ";
  return brand + separator + suffix;
}

export function buildRegistryModelSelectGroups(
  selectedProvider: LingProvider,
  view: ModelSelectionView,
  labels: ModelProviderGroupLabelOptions = {},
): ModelSelectGroup[] {
  return view.providers.flatMap((provider) => {
    if (!supportsRegistryApiFormat(selectedProvider, provider.config.api?.type)) {
      return [];
    }

    // 合并菜单仍需区分同名供应商的接入方式；API 标识直接来自 access，不能从名称猜测。
    const labelBadge =
      provider.config.access?.type === "api-key" && !provider.config.access.piAuth?.usingOAuth
        ? (labels.apiKeyBadgeLabel ?? "API")
        : undefined;

    return [
      {
        key: `registry-provider:${provider.providerId}`,
        label: provider.providerName?.trim() || provider.providerId,
        ...(provider.config.logo ? { logo: provider.config.logo } : {}),
        ...(labelBadge ? { labelBadge } : {}),
        items: provider.models.map(({ modelId, config }) => ({
          key: `registry-provider:${provider.providerId}:${modelId}`,
          value: encodeCustomModelValue(provider.providerId, modelId),
          name: formatModelDisplayName(modelId, config.displayName),
          contextWindow: config.properties?.contextWindow,
          ...(config.properties?.inputFormat?.supportsImage ? { supportsVisionInput: true } : {}),
        })),
      },
    ];
  });
}

export function resolveModelDisplayName(
  modelGroups: readonly ModelSelectGroup[],
  value: string,
): string | null {
  for (const group of modelGroups) {
    const matched = group.items.find((item) => item.value === value);
    if (matched) return matched.name;
  }

  return decodeCustomModelValue(value)?.modelName ?? null;
}
