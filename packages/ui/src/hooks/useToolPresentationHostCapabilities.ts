import type { LingConfigOption } from "@ling/shared";
import { selectWorkspaceLingState, useLingSessionStore } from "@/store/lingSessionStore.js";
import { useMemo } from "react";
import { useOptionalServices } from "@/hooks/useServices.js";
import { useOptionalPlatform } from "@/hooks/usePlatform.js";

import { useToolPresentationCapabilities } from "@/ToolCallBlocks/presentationCapabilities.js";
import type { ToolPresentationCapabilities } from "@/ToolCallBlocks/presentationCapabilities.js";

/** 宿主能力只在 App 装配；公开 renderer 不读取用户配置或平台服务。 */
export function useToolPresentationHostCapabilities(
  workspacePath: string,
): ToolPresentationCapabilities {
  const services = useOptionalServices();
  const platform = useOptionalPlatform();
  const modelProviderName = useSubagentModelProviderName(workspacePath);
  // 独立展示入口没有服务或 Tab Provider；配置加载留在 SessionPane 宿主。
  const { agentColor } = useToolPresentationCapabilities();
  return useMemo(
    () => ({
      readMediaPreview: services
        ? (path: string) => services.fileService.readMediaPreview({ path })
        : undefined,
      getApplicationIcon: platform?.getApplicationIcon
        ? (request) => platform.getApplicationIcon!(request)
        : undefined,
      modelProviderName,
      agentColor,
    }),
    [services, platform, modelProviderName, agentColor],
  );
}

/**
 * 子代理模型的 provider 名从哪儿来：会话的模型清单
 * （workspace configOptions 里 category === "model" 的那一项）已经带着
 * `modelProviderId` / `modelProviderName`，不必为一行字再开第二份 provider 目录。
 *
 * 只给**名字**，不给 id：`modelProviderName` 在没有 providerLabel 时会退回 providerId 本身
 * （见 lingSessionSettingsToConfigOptions），那种「名字」在这里就当作没有——屏幕上绝不出现
 * providerId（团队套餐的它是一个 UUID）。
 */
function subagentProviderNameLookup(
  configOptions: readonly LingConfigOption[] | null | undefined,
): ((providerId: string) => string | undefined) | undefined {
  const entries = configOptions?.find((option) => option.category === "model")?.options;
  if (entries === undefined) {
    return undefined;
  }
  const names = new Map<string, string>();
  for (const entry of entries) {
    const providerId = entry.modelProviderId?.trim();
    const providerName = entry.modelProviderName?.trim();
    if (!providerId || !providerName || providerName === providerId) {
      continue;
    }
    if (!names.has(providerId)) {
      names.set(providerId, providerName);
    }
  }
  return names.size === 0 ? undefined : (providerId: string) => names.get(providerId);
}

/**
 * 上面那张表的 hook 形态。workspacePath 缺席（宿主给不出作用域）即没有查找函数——
 * 此时拼名规则退回裸 modelId，这是刻意的兜底，不是缺陷。
 */
function useSubagentModelProviderName(
  workspacePath: string | undefined,
  workspaceIdentity?: string,
): ((providerId: string) => string | undefined) | undefined {
  const configOptions = useLingSessionStore((state) =>
    workspacePath === undefined
      ? undefined
      : selectWorkspaceLingState(state, workspacePath, workspaceIdentity).configOptions,
  );
  return useMemo(() => subagentProviderNameLookup(configOptions), [configOptions]);
}
