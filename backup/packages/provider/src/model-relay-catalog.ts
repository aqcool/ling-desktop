import {
  MODEL_RELAY_PLACEHOLDER_BASE_URL,
  type ModelRelayCatalogSnapshot,
  type ModelRelayModelDescriptor,
  type ModelRelayProviderDescriptor,
} from "@ling/shared/model-relay";
import {
  ModelConfigRules,
  ProviderConfigMap,
  parseLingBuiltinModelConfigRules,
  parseLingBuiltinProviderConfigRules,
} from "./config/index.js";
import type { ProviderRegistryView } from "./registry.js";
import type { ProviderConfigSnapshot } from "./sources.js";

/**
 * 从客户端已就绪的 ProviderRegistryView 构造严格脱敏的 ModelRelayCatalogSnapshot。
 * 绝不携带 apiKey、headers、真实 baseUrl 或任何凭据信息。
 */
export function buildModelRelayCatalogSnapshot(
  view: ProviderRegistryView,
): ModelRelayCatalogSnapshot {
  const providers: ModelRelayProviderDescriptor[] = [];
  for (const provider of view.providers) {
    const models: ModelRelayModelDescriptor[] = [];
    for (const model of provider.models) {
      if (!model.config.enabled) continue;
      const reasoningValues = model.config.optionSpecs.reasoningLevel.values;
      models.push({
        id: model.modelId,
        ...(model.config.displayName ? { displayName: model.config.displayName } : {}),
        contextWindow: model.config.properties.contextWindow,
        maxOutputTokens: model.config.optionSpecs.maxOutputTokens.max,
        supportsImage: model.config.properties.inputFormat.supportsImage,
        ...(model.config.properties.supportsMidConversationSystem
          ? { supportsMidConversationSystem: true }
          : {}),
        ...(reasoningValues.length > 0 ? { reasoningLevels: [...reasoningValues] } : {}),
      });
    }
    if (models.length === 0) continue;
    providers.push({
      id: provider.providerId,
      name: provider.providerName || provider.providerId,
      enabled: true,
      apiType: provider.config.api.type,
      models,
    });
  }

  return {
    revision: `client-relay:${view.revision}`,
    providers,
  };
}

/**
 * 将客户端同步过来的脱敏 ModelRelayCatalogSnapshot 投影为远端 ProviderConfigSnapshot。
 * 所有供应商均使用 MODEL_RELAY_PLACEHOLDER_BASE_URL 与无凭据 piManaged 占位，
 * 保证远端不读取本地 auth.json/models.json 且推理必经客户端中继。
 */
export function projectModelRelayCatalogSnapshot(
  catalog: ModelRelayCatalogSnapshot,
): ProviderConfigSnapshot {
  const templateRules = catalog.providers.map((provider) => ({
    templateId: provider.id,
    templateNameMap: { "en-US": provider.name, "zh-CN": provider.name },
    config: {
      api: {
        type: provider.apiType,
        baseUrl: MODEL_RELAY_PLACEHOLDER_BASE_URL,
      },
      access: {
        type: "api-key" as const,
        piManaged: true,
        piAuth: {
          apiKey: false,
          configured: true,
          usingOAuth: false,
          storedKey: false,
        },
      },
      builtinModelIds: provider.models.map((model) => model.id),
    },
  }));

  const providerRules = catalog.providers.map((provider) => ({
    providerId: provider.id,
    providerName: provider.name,
    templateId: provider.id,
    config: {
      group: "builtin" as const,
      api: {
        type: provider.apiType,
        baseUrl: MODEL_RELAY_PLACEHOLDER_BASE_URL,
      },
      access: {
        type: "api-key" as const,
        piManaged: true,
        piAuth: {
          apiKey: false,
          configured: true,
          usingOAuth: false,
          storedKey: false,
        },
      },
      builtinModelIds: provider.models.map((model) => model.id),
    },
  }));

  const templateModelRules = catalog.providers.flatMap((provider) =>
    provider.models.map((model) => ({
      templateId: provider.id,
      modelId: model.id,
      config: {
        enabled: true,
        ...(model.displayName ? { displayName: model.displayName } : {}),
        properties: {
          contextWindow: model.contextWindow,
          supportsToolCall: true,
          supportsJsonSchemaOutput: false,
          supportsNativeWebSearch: false,
          supportsMidConversationSystem: model.supportsMidConversationSystem ?? false,
          requiresMfjsToolSchema: false,
          inputFormat: {
            supportsText: true,
            supportsImage: model.supportsImage,
            supportsVideo: false,
            supportsAudio: false,
            supportsPdf: false,
          },
          outputFormat: { supportsText: true },
        },
        optionSpecs: {
          maxOutputTokens: { max: model.maxOutputTokens, map: "{}" },
          reasoningLevel: {
            values:
              model.reasoningLevels && model.reasoningLevels.length > 0
                ? model.reasoningLevels
                : ["off"],
            map: "{}",
          },
        },
      },
    })),
  );

  const parsedProviders = parseLingBuiltinProviderConfigRules({
    providerRules,
    templateRules,
  });
  return {
    revision: catalog.revision,
    lingBuiltinRevision: catalog.revision,
    personalRevision: catalog.revision,
    lingBuiltinProviders: parsedProviders.providers,
    lingBuiltinProviderTemplates: parsedProviders.providerTemplates,
    personalProviders: new ProviderConfigMap(),
    lingBuiltinModelRules: parseLingBuiltinModelConfigRules({
      templateModelRules,
    }),
    personalModels: new ModelConfigRules(),
    personalProviderOrder: catalog.providers.map((provider) => provider.id),
  };
}
