import { getSupportedThinkingLevels, type Api, type Model } from "@earendil-works/pi-ai";
import type { ModelRuntime } from "@earendil-works/pi-coding-agent";
import {
  parseLingBuiltinProviderConfigRules,
  parseLingBuiltinModelConfigRules,
  type ProviderConfigLayerSnapshot,
} from "@ling/provider";

export function desktopEndpoint(model: { api: string; baseUrl: string }) {
  // 旧 RPC 只描述三类消息布局。真正请求直接交给 Pi 的 provider，不能据此替换其协议。
  const type =
    model.api === "anthropic-messages"
      ? "anthropic-messages"
      : model.api === "openai-responses" || model.api === "openai-codex-responses"
        ? "openai-responses"
        : "openai-chat-completions";
  return { type, baseUrl: model.baseUrl } as const;
}

function modelData(model: Model<Api>) {
  const levels = getSupportedThinkingLevels(model);
  return {
    enabled: true,
    // 目录原先只传 ID，界面无法还原 Pi 的品牌大小写、版本和自定义名称。
    displayName: model.name,
    properties: {
      contextWindow: model.contextWindow,
      supportsToolCall: true,
      supportsJsonSchemaOutput: false,
      supportsNativeWebSearch: false,
      supportsMidConversationSystem:
        model.compat && "supportsMidConvoSystemMessages" in model.compat
          ? (model.compat.supportsMidConvoSystemMessages ?? false)
          : false,
      requiresMfjsToolSchema: false,
      inputFormat: {
        supportsText: true,
        supportsImage: model.input.includes("image"),
        supportsVideo: false,
        supportsAudio: false,
        supportsPdf: false,
      },
      outputFormat: { supportsText: true },
    },
    optionSpecs: {
      maxOutputTokens: { max: model.maxTokens, map: "{}" },
      reasoningLevel: { values: levels.length ? levels : ["off"], map: "{}" },
    },
  };
}

// 仅用于辨认旧订阅，模型和授权能力由 Pi 声明。
export const subscriptionSources = [
  ["claude-subscription", "anthropic", "anthropic"],
  ["chatgpt-subscription", "openai-codex", "openai-chatgpt"],
  ["grok-subscription", "xai", "xai"],
] as const;

export function projectPiCatalog(
  pi: ModelRuntime,
  revision: string,
  custom: Record<string, { models?: { id: string }[] }>,
): ProviderConfigLayerSnapshot {
  const templateRules = [];
  const templateModelRules = [];
  for (const source of pi.getProviders()) {
    const models = pi.getModels(source.id);
    // Pi 登录列表也包含仅有分类或图片模型的服务。只取其连接信息，聊天列表仍用 getModels。
    const first = models[0] ?? pi.getAllModels(source.id)[0];
    if (!first && !source.auth.oauth && !source.auth.apiKey) continue;
    const { id, auth } = source;
    const name = source.name || id;
    const status = pi.getProviderAuthStatus(id);
    const usingOAuth = pi.isUsingOAuth(id);
    const access = {
      type: "api-key",
      piAuth: {
        apiKey: !!auth.apiKey?.login,
        oauthLabel: auth.oauth?.loginLabel ?? auth.oauth?.name,
        configured: status.configured,
        usingOAuth,
        storedKey: status.source === "stored" && !usingOAuth,
      },
    };
    const ownIds = new Set(custom[source.id]?.models?.map((m) => m.id));
    templateRules.push({
      templateId: id,
      templateNameMap: { "en-US": name, "zh-CN": name },
      config: {
        api: !first
          ? undefined
          : URL.canParse(first.baseUrl)
            ? desktopEndpoint(first)
            : { type: desktopEndpoint(first).type },
        access,
        logo: { type: "builtin", key: source.id },
        builtinModelIds: models.filter((m) => !ownIds.has(m.id)).map((m) => m.id),
      },
    });
    for (const model of models)
      templateModelRules.push({ templateId: id, modelId: model.id, config: modelData(model) });
  }
  const { providers, providerTemplates } = parseLingBuiltinProviderConfigRules({
    providerRules: [],
    templateRules,
  });
  const models = parseLingBuiltinModelConfigRules({ templateModelRules });
  return Object.freeze({ revision, providers, providerTemplates, models });
}
