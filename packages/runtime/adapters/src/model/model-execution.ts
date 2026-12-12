import { withoutRequestVerificationHeaders } from "@ling/shared";
import {
  compileModelOptionMaps,
  type CompiledModelOptionMaps,
  type ModelOptionValues,
} from "@ling/model-option-map";
import {
  type Logger,
  type ModelId,
  type NativeModelConnection,
  type ModelProviderId,
  type ModelRequestAuth,
  type ProviderEndpointRoutingPort,
} from "@ling/contracts";
import { GROK_BUILD_SUBSCRIPTION, type RegistryProviderConfig } from "@ling/provider";
import { withOpenRouterAttributionHeaders } from "@ling/shared";
import { createAnthropicCompatFetch } from "./anthropic-stream-compat.js";
import { createModelRequestSecurityState } from "./request-security-edition/index.js";
import type { ModelRequestSecurityState, ModelRequestSecurityPort } from "./request-security.js";
import { createModelOptionMapFetch, type RawRequestBodyCapture } from "./model-option-map-fetch.js";
import { createProviderEndpointRoutingFetch } from "./provider-endpoint-routing-fetch.js";
import {
  mergeModelRequestHeaders,
  withoutModelAuthHeaders,
  withoutRetiredModelHeaders,
} from "./model-request-headers.js";
import {
  type PiProviderKind,
  type EnvRecord,
  type ProviderFetch,
  asRecord,
  type ProviderBusinessErrorFetchOptions,
  createProviderBusinessErrorFetch,
  createProviderProxyFetch,
} from "./provider-business-errors.js";

export {
  type PiProviderKind,
  type EnvRecord,
  type ProviderBusinessErrorFetchOptions,
  type ProviderBusinessErrorOptions,
  ProviderBusinessError,
  isProviderBusinessError,
  createProviderBusinessErrorFetch,
  readProviderBusinessFailureFromBody,
  isProviderCodeShaped,
} from "./provider-business-errors.js";

const OPENAI_ENCRYPTED_REASONING_INCLUDE = "reasoning.encrypted_content";

interface PiProviderConfig {
  access: RegistryProviderConfig["access"];
  kind: PiProviderKind;
  apiKey?: string;
  baseURL: string;
  headers?: Record<string, string>;
  providerOptions?: Record<string, unknown>;
  name?: string;
}

export interface PiModelExecutionConfig {
  /** 执行环境提供的默认来源信息，不属于 Provider 持久化配置。 */
  defaultHeaders?: Readonly<Record<string, string>>;
  endpointRoutingPort?: ProviderEndpointRoutingPort;
  env?: EnvRecord;
  network?: PiNetworkConfig;
}

export interface PiModelExecutionOptions {
  requestSecurityState?: ModelRequestSecurityState;
  logger?: Logger;
  transport?: ProviderFetch;
  /** 在代理和 CA 解析之后旁路观测，不替换产品网络策略。 */
  observeTransport?: (transport: ProviderFetch) => ProviderFetch;
}

export interface PiNetworkConfig {
  caCertFile?: string;
  httpProxy?: string;
  noProxy?: string;
}

export interface PiResolvedModel {
  nativeConnection?: () => NativeModelConnection;
  baseURL?: string;
  headers?: Record<string, string>;
  providerId: ModelProviderId;
  modelId: ModelId;
  requestModelId: string;
  supportsJsonSchemaOutput: boolean;
  providerKind: PiProviderKind;
  providerOptions?: Record<string, unknown>;
  rawRequestBodyCapture?: RawRequestBodyCapture;
  chatGptSubscription?: boolean;
  requestObservations?: ModelRequestSecurityPort;
  /** 每次 resolveRequest 独立持有，不能跨并发请求或重试共享。 */
  streamTiming?: { firstContentAt?: number };
}

export interface PiBoundModelResolution {
  readonly resolved: PiResolvedModel;
  resolveRequest(input: {
    readonly options: ModelOptionValues;
    readonly requestAuth?: ModelRequestAuth;
  }): PiResolvedModel;
}

const AUTHORIZATION_HEADER_NAME = "Authorization";

export class PiModelExecution {
  private readonly env: EnvRecord;
  private readonly defaultHeaders: Record<string, string>;
  private readonly network: PiNetworkConfig;
  private readonly endpointRoutingPort?: ProviderEndpointRoutingPort;
  private readonly logger?: Logger;
  private readonly baseTransport?: ProviderFetch;
  private readonly observeTransport?: PiModelExecutionOptions["observeTransport"];
  private readonly providerTransports = new Map<string, ProviderFetch>();
  private readonly requestSecurity: ModelRequestSecurityPort;

  constructor(config: PiModelExecutionConfig = {}, options: PiModelExecutionOptions = {}) {
    this.env = config.env ?? process.env;
    this.defaultHeaders = { ...config.defaultHeaders };
    this.network = { ...config.network };
    this.endpointRoutingPort = config.endpointRoutingPort;
    this.logger = options.logger;
    this.baseTransport = options.transport;
    this.observeTransport = options.observeTransport;
    this.requestSecurity = (
      options.requestSecurityState ?? createModelRequestSecurityState()
    ).createExecution({ logger: options.logger });
  }

  /**
   * 固定一个 Model 创建时使用的 Provider 静态事实。
   *
   * 请求期鉴权只覆盖 API Key 与 Header；Registry 后续热更新不会让已经创建的
   * Model 静默切换 Endpoint、协议、Provider Options 或 SDK Factory。
   */
  bindModel(input: {
    readonly providerId: string;
    readonly modelId: string;
    readonly providerConfig: RegistryProviderConfig;
    readonly supportsJsonSchemaOutput: boolean;
    readonly serviceTier?: "priority";
    readonly optionSpecs: {
      readonly reasoningLevel: { readonly map: string };
      readonly maxOutputTokens: { readonly map: string };
    };
  }): PiBoundModelResolution {
    const snapshot = this.captureModelSnapshot(input);
    const optionMaps = compileModelOptionMaps(input.optionSpecs);
    return {
      // 这里只构造不执行请求的基础 Model；真正请求必须通过 resolveRequest 绑定完整 options。
      resolved: this.resolveSnapshot(snapshot, undefined, undefined, undefined),
      resolveRequest: ({ options, requestAuth }) =>
        this.resolveSnapshot(snapshot, requestAuth, optionMaps, options, input.serviceTier),
    };
  }

  private captureModelSnapshot(input: {
    readonly providerId: string;
    readonly modelId: string;
    readonly providerConfig: RegistryProviderConfig;
    readonly supportsJsonSchemaOutput: boolean;
  }): PiModelSnapshot {
    const configuredProvider = toPiProviderConfig(input.providerId, input.providerConfig);
    // 重构后模型 SDK 曾只接到用户 Header，漏掉版本和站点归因；在公共绑定边界恢复，
    // 不依赖签名成功，不给各业务重复补头，也不修改 Provider 或已绑定 Model 的配置。
    configuredProvider.headers = mergeModelRequestHeaders(
      withOpenRouterAttributionHeaders(this.defaultHeaders, configuredProvider.baseURL),
      configuredProvider.headers,
      isChatGptSubscription(configuredProvider)
        ? { Accept: "text/event-stream", "OpenAI-Beta": "responses=experimental" }
        : undefined,
    );
    const apiKey = this.resolveApiKey(configuredProvider);
    return {
      providerConfig: {
        ...configuredProvider,
        ...(apiKey ? { apiKey } : {}),
        ...(configuredProvider.headers ? { headers: { ...configuredProvider.headers } } : {}),
        ...(configuredProvider.providerOptions
          ? { providerOptions: { ...configuredProvider.providerOptions } }
          : {}),
      },
      providerId: input.providerId as ModelProviderId,
      modelId: input.modelId as ModelId,
      supportsJsonSchemaOutput: input.supportsJsonSchemaOutput,
    };
  }

  private resolveSnapshot(
    snapshot: PiModelSnapshot,
    requestAuth: ModelRequestAuth | undefined,
    optionMaps: CompiledModelOptionMaps | undefined,
    optionValues: ModelOptionValues | undefined,
    serviceTier?: "priority",
  ): PiResolvedModel {
    const access = snapshot.providerConfig.access;
    const grokFast =
      serviceTier === "priority" &&
      access.type === "subscription-oauth" &&
      access.vendor === "xai" &&
      snapshot.modelId === GROK_BUILD_SUBSCRIPTION.modelId;
    const providerConfig = applyModelRequestAuth(
      grokFast
        ? {
            ...snapshot.providerConfig,
            kind: "openai",
            baseURL: GROK_BUILD_SUBSCRIPTION.baseUrl,
            headers: {
              ...GROK_BUILD_SUBSCRIPTION.headers,
              "x-grok-model-override": GROK_BUILD_SUBSCRIPTION.fastModelId,
            },
          }
        : snapshot.providerConfig,
      requestAuth,
    );
    // Model 创建时的 Provider 事实必须被冻结在当前 binding 中。若按 providerId 缓存
    // factory，配置更新后创建的新 Model 会错误复用旧 Endpoint / Header / API Key。
    const rawRequestBodyCapture: RawRequestBodyCapture = {};
    const streamTiming: NonNullable<PiResolvedModel["streamTiming"]> = {};
    const connection = this.createConnection(
      snapshot.providerId,
      providerConfig,
      optionMaps,
      optionValues,
      rawRequestBodyCapture,
      streamTiming,
      snapshot.providerConfig.access?.type === "zhipu-account" ? requestAuth?.apiKeyId : undefined,
      serviceTier,
      grokFast,
    );
    const providerOptions = withOpenAiResponsesReplayOptions(
      providerConfig,
      optionMaps,
      optionValues,
    );
    const chatGptSubscription = isChatGptSubscription(providerConfig);
    return {
      baseURL: providerConfig.baseURL,
      headers: providerConfig.headers,
      providerId: snapshot.providerId,
      modelId: snapshot.modelId,
      requestModelId: grokFast ? GROK_BUILD_SUBSCRIPTION.fastModelId : snapshot.modelId,
      supportsJsonSchemaOutput: snapshot.supportsJsonSchemaOutput,
      nativeConnection: () => ({
        ...connection,
        kind: providerConfig.kind,
        modelId: grokFast ? GROK_BUILD_SUBSCRIPTION.fastModelId : snapshot.modelId,
        baseUrl: providerConfig.baseURL,
        chatGptSubscription,
        includeEncryptedReasoning: Array.isArray(asRecord(providerOptions?.openai)?.include),
      }),
      providerKind: providerConfig.kind,
      providerOptions,
      chatGptSubscription,
      rawRequestBodyCapture,
      requestObservations: this.requestSecurity,
      streamTiming,
    };
  }

  private createConnection(
    providerId: string,
    providerConfig: PiProviderConfig,
    optionMaps: CompiledModelOptionMaps | undefined,
    optionValues: ModelOptionValues | undefined,
    rawRequestBodyCapture: RawRequestBodyCapture,
    streamTiming: NonNullable<PiResolvedModel["streamTiming"]>,
    apiKeyId?: string,
    serviceTier?: "priority",
    grokFast = false,
  ) {
    const apiKey = this.resolveApiKey(providerConfig);
    const headers = withoutRetiredModelHeaders(providerConfig.headers);
    const networkTransport = this.resolveProviderTransport(providerId);
    // ID 属于当前 attempt，不能放入按 Provider 缓存的 transport，避免切换账号后串用。
    const providerTransport = this.endpointRoutingPort
      ? createProviderEndpointRoutingFetch({
          fetch: networkTransport,
          routingPort: this.endpointRoutingPort,
          apiKeyId,
        })
      : networkTransport;
    const requestTransport = this.requestSecurity.protectTransport({
      providerId,
      providerConfig,
      transport: providerTransport,
    });
    const chatGptSubscription = isChatGptSubscription(providerConfig);
    const businessOptions: ProviderBusinessErrorFetchOptions = {
      fetch: requestTransport,
      providerId,
      providerKind: providerConfig.kind,
      streamTiming,
    };
    const streamOnlySubscription = chatGptSubscription || grokFast;
    const fetch = createProviderBusinessErrorFetch({
      ...businessOptions,
      codexResponse: streamOnlySubscription ? "stream" : undefined,
    });
    const optionFetch =
      optionMaps && optionValues
        ? createModelOptionMapFetch({
            capture: rawRequestBodyCapture,
            fetch,
            maps: optionMaps,
            values: optionValues,
            prepare: streamOnlySubscription
              ? (body) => {
                  const { max_output_tokens: _maxOutputTokens, ...codexBody } = body;
                  return {
                    body: {
                      ...(chatGptSubscription ? codexBody : body),
                      stream: true,
                      ...(chatGptSubscription && serviceTier ? { service_tier: serviceTier } : {}),
                    },
                    fetch,
                  };
                }
              : undefined,
          })
        : fetch;

    if (providerConfig.kind !== "anthropic") return { apiKey, headers, fetch: optionFetch };
    const transport = createAnthropicCompatFetch(optionFetch);
    // Anthropic 订阅网关只接受 x-api-key，不能由 Pi 自动改写为 Bearer。
    if (
      providerConfig.access.type === "subscription-oauth" &&
      providerConfig.access.vendor === "anthropic" &&
      apiKey
    )
      return { headers: { ...headers, "x-api-key": apiKey }, fetch: transport };
    return { apiKey, headers: withAnthropicAuthorizationHeader(apiKey, headers), fetch: transport };
  }

  private resolveApiKey(providerConfig: PiProviderConfig): string | undefined {
    return providerConfig.apiKey;
  }

  private resolveProviderTransport(providerId: string): ProviderFetch {
    const current = this.providerTransports.get(providerId);
    if (current) {
      return current;
    }
    const networkTransport = createProviderProxyFetch({
      caCertFile: this.network.caCertFile,
      env: this.env,
      fetch: this.baseTransport,
      httpProxy: this.network.httpProxy,
      noProxy: this.network.noProxy,
    });
    // 观测若放在底层 fetch 注入点，配置代理或 CA 时会被网络适配器绕过。
    const observedTransport = this.observeTransport?.(networkTransport) ?? networkTransport;
    this.providerTransports.set(providerId, observedTransport);
    return observedTransport;
  }
}

interface PiModelSnapshot {
  readonly supportsJsonSchemaOutput: boolean;
  readonly providerConfig: PiProviderConfig;
  readonly providerId: ModelProviderId;
  readonly modelId: ModelId;
}

function isChatGptSubscription(config: PiProviderConfig): boolean {
  return (
    config.kind === "openai" &&
    config.access.type === "subscription-oauth" &&
    config.access.vendor === "openai-chatgpt"
  );
}

function toPiProviderConfig(providerId: string, config: RegistryProviderConfig): PiProviderConfig {
  const common = {
    ...(config.access.type !== "zhipu-account" &&
    config.access.type !== "subscription-oauth" &&
    config.access.apiKey
      ? { apiKey: config.access.apiKey }
      : {}),
    baseURL: config.api.baseUrl,
    ...(config.api.headers ? { headers: { ...config.api.headers } } : {}),
    providerOptions: { apiFormat: config.api.type },
    access: config.access,
  };
  switch (config.api.type) {
    case "anthropic-messages":
      return { kind: "anthropic", ...common };
    case "openai-responses":
      return { kind: "openai", ...common };
    case "openai-chat-completions":
      return { kind: "openai-compatible", name: providerId, ...common };
  }
  throw new Error(`Unsupported Provider API type: ${String(config.api.type)}`);
}

/**
 * Responses 加密推理回传的请求选项，store 和 include 只在这里写，transform 和 SDK 读同一个对象。
 * - 根因：不发 store 时上游按 store=true 处理，不返回加密推理；ling 没有 previousResponseId，
 *   下一轮只能丢掉 reasoning，所有模型的推理在工具步之间断开。改为无状态，下一轮由 transform
 *   按 itemId 原样带回密文。
 * - include 必须自己发：SDK 只给名单内模型（o1/o3/o4-mini/gpt-5*）自动补，gpt-6 等新模型不在名单里。
 *   但非推理模型带 include 会被上游 400（Encrypted content is not supported with this model）。
 *   推理映射本来就决定本次请求是否要推理，所以用同一份映射和本次档位求值：写了 reasoning 才补 include。
 */
function withOpenAiResponsesReplayOptions(
  providerConfig: PiProviderConfig,
  optionMaps: CompiledModelOptionMaps | undefined,
  optionValues: ModelOptionValues | undefined,
): Record<string, unknown> | undefined {
  const providerOptions = providerConfig.providerOptions;
  if (providerConfig.kind !== "openai") return providerOptions;
  const optionFragment = optionMaps && optionValues ? optionMaps.apply({}, optionValues) : {};
  return {
    ...providerOptions,
    openai: {
      ...asRecord(providerOptions?.openai),
      store: false,
      ...(asRecord(optionFragment.reasoning)
        ? { include: [OPENAI_ENCRYPTED_REASONING_INCLUDE] }
        : {}),
    },
  };
}

function applyModelRequestAuth(
  providerConfig: PiProviderConfig,
  requestAuth: ModelRequestAuth | undefined,
): PiProviderConfig {
  if (!requestAuth) return providerConfig;
  const staticHeaders = withoutRequestVerificationHeaders(providerConfig.headers);
  // 账号动态身份头必须先清理静态认证头，避免 SDK 优先使用旧凭据。
  const headers =
    providerConfig.access.type === "zhipu-account"
      ? withoutModelAuthHeaders(staticHeaders)
      : staticHeaders;
  return {
    ...providerConfig,
    ...(requestAuth.apiKey ? { apiKey: requestAuth.apiKey } : {}),
    headers: mergeModelRequestHeaders(headers, requestAuth.headers),
  };
}

function withAnthropicAuthorizationHeader(
  apiKey: string | undefined,
  headers: Record<string, string> | undefined,
): Record<string, string> | undefined {
  if (!apiKey || hasHeader(headers, AUTHORIZATION_HEADER_NAME)) {
    return headers;
  }

  // Anthropic 兼容网关会同时读取 x-api-key 和 Bearer Authorization；显式配置的 Authorization 保持优先。
  return {
    [AUTHORIZATION_HEADER_NAME]: `Bearer ${apiKey}`,
    ...headers,
  };
}

function hasHeader(headers: Record<string, string> | undefined, name: string): boolean {
  if (!headers) {
    return false;
  }
  const normalizedName = name.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === normalizedName);
}
