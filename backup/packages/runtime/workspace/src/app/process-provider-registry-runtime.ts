import {
  NodeModelSelectionConfigRepository,
  NodeProviderRegistryRuntime,
  resolveNodeProviderRuntimePaths,
} from "@ling/provider-node";
import type { ModelRelayCatalogSnapshot } from "@ling/shared";

export async function startProcessProviderRegistryRuntime(
  env: Readonly<Record<string, string | undefined>>,
) {
  const paths = resolveNodeProviderRuntimePaths(env);
  if (!paths) {
    throw new Error("缺少进程 Provider Registry 的 Pi 配置 路径");
  }

  // 订阅令牌留在 Host 凭据库。这里只记已登录的供应商 id，供发送准入发布模型。
  const subscriptionAuthorizedProviderIds = new Set<string>();
  const initialModelRelayMode = env.LING_CLIENT_MODEL_RELAY_DEFAULT === "1";
  const runtime = new NodeProviderRegistryRuntime({
    ...paths,
    initialModelRelayMode,
    readSubscriptionAuthorizedProviderIds: () => subscriptionAuthorizedProviderIds,
  });
  try {
    await runtime.start();
    const snapshot = runtime.registryService.getSnapshot()!;
    const modelSelectionConfigRepository = new NodeModelSelectionConfigRepository({
      personalRepository: runtime.personalRepository,
    });
    try {
      // 远端默认中继模式下不读取远端本地个人模型配置，避免初始化远端 auth.json / models-store.json。
      const configuredDefaultModelSelection = initialModelRelayMode
        ? undefined
        : await modelSelectionConfigRepository.read();
      return Object.freeze({
        replaceSubscriptionAuthorizedProviderIds(providerIds: readonly string[]): void {
          subscriptionAuthorizedProviderIds.clear();
          for (const providerId of providerIds) {
            const trimmed = providerId.trim();
            if (trimmed) subscriptionAuthorizedProviderIds.add(trimmed);
          }
        },
        async setModelRelayCatalog(catalog: ModelRelayCatalogSnapshot | null): Promise<void> {
          await runtime.setModelRelayCatalog(catalog);
        },
        dispose() {
          modelSelectionConfigRepository.dispose();
          runtime.dispose();
        },
        runtime,
        snapshot,
        modelSelectionConfigRepository,
        configuredDefaultModelSelection,
      });
    } catch (error) {
      modelSelectionConfigRepository.dispose();
      throw error;
    }
  } catch (error) {
    runtime.dispose();
    throw error;
  }
}
