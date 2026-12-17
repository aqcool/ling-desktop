import { join } from "node:path";
import {
  InMemoryCredentialStore,
  getSupportedThinkingLevels,
  isContextOverflow,
  normalizeContext,
  type Api,
  type AssistantMessageEvent,
  type Context,
  type CredentialStore,
  type Model,
  type Provider as PiProvider,
} from "@earendil-works/pi-ai";
import { getApiProvider } from "@earendil-works/pi-ai/compat";
import { registerLazyOAuthFlows } from "@earendil-works/pi-ai/lazy-oauth";
import { getAgentDir, ModelRuntime } from "@earendil-works/pi-coding-agent";
import type { Provider, ProviderModel } from "@ling/provider";
import type { ModelRelayNormalizedError, ModelRelayStreamRequest } from "@ling/shared";
import { withPiAuthFetch } from "@ling/shared/node";

declare const PI_BUNDLED_NODE: boolean;
if (typeof PI_BUNDLED_NODE !== "undefined" && PI_BUNDLED_NODE) registerLazyOAuthFlows();

const RELAY_APIS = {
  "anthropic-messages": "anthropic-messages",
  "openai-chat-completions": "openai-completions",
  "openai-responses": "openai-responses",
} as const;

const ZERO_COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

function normalizeEndpoint(api: Api, rawBaseUrl: string): string {
  const base = rawBaseUrl.replace(/\/+$/, "");
  if (api === "anthropic-messages") return base.replace(/\/v1\/messages$/i, "").replace(/\/v1$/i, "");
  return base.replace(/\/(chat\/completions|responses)$/i, "");
}

function resolveApiKeyValue(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("$")) {
    const envName = trimmed.slice(1).trim();
    return envName ? process.env[envName]?.trim() || undefined : undefined;
  }
  return trimmed;
}

function parseRetryAfterMs(headers: Record<string, string> | undefined): number | undefined {
  const raw = headers?.["retry-after"];
  if (!raw) return undefined;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000);
  const dateMs = Date.parse(raw);
  if (Number.isFinite(dateMs)) return Math.max(0, dateMs - Date.now());
  return undefined;
}

const SAFE_ERROR_MESSAGES_BY_CODE: Readonly<Record<string, string>> = {
  context_length_exceeded: "Model context length exceeded",
  local_model_relay_unavailable: "Client model relay unavailable",
  model_not_found: "Client model unavailable",
  model_auth_unavailable: "Client model credential unavailable",
  model_api_unsupported: "Unsupported client model API",
  invalid_model_relay_request: "Invalid model relay stream request",
};

function safeNormalizedErrorMessage(code: string | undefined, statusCode: number | undefined): string {
  if (code && SAFE_ERROR_MESSAGES_BY_CODE[code]) {
    return SAFE_ERROR_MESSAGES_BY_CODE[code]!;
  }
  if (statusCode !== undefined) {
    return `Client model HTTP ${statusCode}`;
  }
  return "Client model request failed";
}

export function normalizeModelRelayError(
  error: unknown,
  transportStatus?: { statusCode: number; headers?: Record<string, string> },
): ModelRelayNormalizedError {
  const errObj = error && typeof error === "object" ? (error as Record<string, unknown>) : undefined;
  const code = typeof errObj?.code === "string" && errObj.code ? errObj.code : undefined;
  const statusCode =
    transportStatus?.statusCode ??
    (typeof errObj?.statusCode === "number" ? errObj.statusCode : undefined) ??
    (typeof errObj?.responseStatus === "number" ? errObj.responseStatus : undefined);
  const retryAfterMs =
    (typeof errObj?.retryAfterMs === "number" ? errObj.retryAfterMs : undefined) ??
    parseRetryAfterMs(transportStatus?.headers);
  const retryable =
    typeof errObj?.retryable === "boolean"
      ? errObj.retryable
      : statusCode === 408 ||
        statusCode === 429 ||
        (statusCode !== undefined && statusCode >= 500 && statusCode < 600);
  // 严格白名单脱敏：绝不把上游原始响应正文、错误堆栈或敏感头传回远端。
  const message = safeNormalizedErrorMessage(code, statusCode);
  return {
    ...(code ? { code } : {}),
    message,
    ...(statusCode !== undefined ? { statusCode } : {}),
    ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
    ...(retryable !== undefined ? { retryable } : {}),
  };
}

export interface ClientModelRelaySubscription {
  id: string;
  sourceId: string;
  credentials: CredentialStore;
  oauth: NonNullable<PiProvider["auth"]["oauth"]>;
  assertEndpoint(url: string): void;
}

export interface ExecuteClientModelRelayStreamOptions {
  request: ModelRelayStreamRequest;
  provider: Provider;
  model: ProviderModel;
  agentDir?: string;
  fetch: typeof globalThis.fetch;
  resolveSubscription?: (input: {
    providerId: string;
    vendor: string;
  }) => Promise<ClientModelRelaySubscription | undefined>;
  signal: AbortSignal;
}

/**
 * 在客户端本机执行一次被远端中继过来的模型流式请求。
 * 凭据、OAuth 刷新、网络代理与自定义 CA 均留在本机，绝不离开客户端。
 */
export async function* executeClientModelRelayStream(
  options: ExecuteClientModelRelayStreamOptions,
): AsyncGenerator<AssistantMessageEvent> {
  const { request, provider, model, signal } = options;
  signal.throwIfAborted();
  const dir = options.agentDir ?? getAgentDir();
  const access = provider.config.access;
  const legacyApi = RELAY_APIS[provider.config.api.type];

  let runtime: ModelRuntime;
  let target: Model<Api>;
  let apiKey: string | undefined;
  let usePiManagedAuth = false;
  let isChatGptSubscription = false;

  if (access.type === "subscription-oauth") {
    const subscription = await options.resolveSubscription?.({
      providerId: provider.providerId,
      vendor: access.vendor,
    });
    if (!subscription) {
      throw Object.assign(new Error("Client subscription credential store unavailable"), {
        code: "model_auth_unavailable",
        retryable: false,
      });
    }
    runtime = await ModelRuntime.create({
      modelsPath: join(dir, "models.json"),
      authPath: join(dir, "auth.json"),
      credentials: subscription.credentials,
      allowModelNetwork: false,
    });
    const native = runtime.getModel(subscription.sourceId, model.modelId);
    if (runtime.getError() || !native) {
      throw Object.assign(new Error("Client Pi subscription model unavailable"), {
        code: "model_not_found",
        retryable: false,
      });
    }
    const source = runtime.getProvider(subscription.sourceId);
    if (!source) {
      throw Object.assign(new Error("Client Pi subscription provider unavailable"), {
        code: "model_not_found",
        retryable: false,
      });
    }
    subscription.assertEndpoint(native.baseUrl);
    target = { ...native, provider: subscription.id };
    runtime.registerNativeProvider({
      ...source,
      id: subscription.id,
      auth: { oauth: subscription.oauth },
      getModels: () => [target],
    });
    usePiManagedAuth = true;
    isChatGptSubscription = access.vendor === "openai-chatgpt";
  } else if (access.piManaged) {
    runtime = await ModelRuntime.create({
      modelsPath: join(dir, "models.json"),
      authPath: join(dir, "auth.json"),
      allowModelNetwork: false,
    });
    const native = runtime.getModel(provider.providerId, model.modelId);
    if (runtime.getError() || !native) {
      throw Object.assign(new Error("Client Pi model unavailable"), {
        code: "model_not_found",
        retryable: false,
      });
    }
    if (!runtime.hasConfiguredAuth(provider.providerId)) {
      throw Object.assign(new Error("Client Pi model credential unavailable"), {
        code: "model_auth_unavailable",
        retryable: false,
      });
    }
    target = native;
    usePiManagedAuth = true;
  } else {
    apiKey = resolveApiKeyValue(access.apiKey);
    const customModel: Model<Api> = {
      provider: "client-relay-" + provider.providerId,
      api: legacyApi,
      baseUrl: normalizeEndpoint(legacyApi, provider.config.api.baseUrl),
      id: model.modelId,
      name: model.config.displayName ?? model.modelId,
      input: model.config.properties.inputFormat.supportsImage ? ["text", "image"] : ["text"],
      contextWindow: model.config.properties.contextWindow,
      compat: {
        supportsMidConvoSystemMessages: model.config.properties.supportsMidConversationSystem,
      },
      maxTokens: model.config.optionSpecs.maxOutputTokens.max,
      reasoning: false,
      cost: ZERO_COST,
    };
    runtime = await ModelRuntime.create({
      credentials: new InMemoryCredentialStore(),
      modelsPath: null,
      refreshOnCreate: false,
    });
    const nativeApi = getApiProvider(customModel.api);
    if (!nativeApi) {
      throw Object.assign(new Error("Unsupported Pi model API"), {
        code: "model_api_unsupported",
        retryable: false,
      });
    }
    runtime.registerNativeProvider({
      id: customModel.provider,
      name: customModel.provider,
      getModels: () => [customModel],
      auth: {
        apiKey: {
          name: "ClientRelay",
          check: async () => ({ type: "api_key", source: "client-relay" }),
          async resolve({ credential }) {
            return { auth: { apiKey: credential?.key }, source: "client-relay" };
          },
        },
      },
      stream: nativeApi.stream,
      streamSimple: nativeApi.streamSimple,
    });
    const resolved = runtime.getModel(customModel.provider, customModel.id);
    if (!resolved) throw new Error("Client relay isolated model unavailable");
    target = resolved;
  }

  if (usePiManagedAuth && runtime.isUsingOAuth(target.provider)) {
    await withPiAuthFetch(options.fetch, () => runtime.getAuth(target, { signal }));
  }

  const thinkingLevels = getSupportedThinkingLevels(target);
  const reasoning =
    request.reasoningLevel && request.reasoningLevel !== "off"
      ? thinkingLevels.find((level) => level === request.reasoningLevel)
      : undefined;

  const rawHeaders = provider.config.api.headers
    ? { ...provider.config.api.headers }
    : undefined;
  const headers = isChatGptSubscription
    ? Object.fromEntries(
        Object.entries(rawHeaders ?? {}).filter(
          ([name]) => !/^(authorization|x-api-key|chatgpt-account-id)$/i.test(name),
        ),
      )
    : rawHeaders;

  let transportStatus: { statusCode: number; headers?: Record<string, string> } | undefined;
  const normalizedContext = normalizeContext(request.context as Context);
  const events = runtime.streamSimple(target, normalizedContext, {
    apiKey: usePiManagedAuth ? undefined : apiKey,
    reasoning: reasoning === "off" ? undefined : reasoning,
    ...(headers && Object.keys(headers).length > 0 ? { headers } : {}),
    ...(request.maxTokens !== undefined ? { maxTokens: request.maxTokens } : {}),
    ...(request.cacheRetention ? { cacheRetention: request.cacheRetention } : {}),
    signal,
    async fetch(url, init) {
      const response = await options.fetch(url, init);
      transportStatus = undefined;
      if (!response.ok) {
        transportStatus = {
          statusCode: response.status,
          headers: Object.fromEntries(response.headers),
        };
      }
      return response;
    },
    onPayload(payload) {
      if (
        target.api === "openai-responses" &&
        isChatGptSubscription &&
        payload &&
        typeof payload === "object" &&
        "input" in payload &&
        Array.isArray(payload.input)
      ) {
        Object.assign(payload, { include: ["reasoning.encrypted_content"] });
        const instructions = payload.input
          .filter((m) => m.role === "system" || m.role === "developer")
          .map((m) => m.content)
          .join("\n\n");
        Object.assign(payload, {
          instructions,
          input: payload.input.filter((m) => m.role !== "system" && m.role !== "developer"),
        });
      }
      if (
        !usePiManagedAuth &&
        target.api === "openai-completions" &&
        payload &&
        typeof payload === "object" &&
        "max_completion_tokens" in payload
      ) {
        delete payload.max_completion_tokens;
      }
      return payload;
    },
  });

  try {
    for await (const event of events) {
      if (event.type === "error") {
        if (isContextOverflow(event.error)) {
          throw Object.assign(new Error("Model context length exceeded"), {
            code: "context_length_exceeded",
            retryable: false,
          });
        }
        // Pi 将 HTTP 401/429/5xx 等包装为 error 事件并附带上游正文；
        // 这里统一转为归一化异常抛出，保留 statusCode 与 Retry-After，彻底阻断原文泄露。
        const retryAfterMs = parseRetryAfterMs(transportStatus?.headers);
        throw Object.assign(
          new Error(safeNormalizedErrorMessage("model_provider_error", transportStatus?.statusCode)),
          {
            code: "model_provider_error",
            ...(transportStatus?.statusCode !== undefined
              ? { statusCode: transportStatus.statusCode }
              : {}),
            ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
          },
        );
      }
      yield event;
    }
  } catch (error) {
    const retryAfterMs = parseRetryAfterMs(transportStatus?.headers);
    throw Object.assign(
      error instanceof Error ? error : new Error("Client model request failed"),
      transportStatus
        ? {
            statusCode: transportStatus.statusCode,
            ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
          }
        : {},
    );
  }
}
