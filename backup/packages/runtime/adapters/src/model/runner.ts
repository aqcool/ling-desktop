import { shouldRecordModelIO, isDevelopmentModelIOEnv } from "./runner-debug.js";
// ============================================================
// Pi model runner
// ============================================================

import {
  ModelErrorCode,
  ModelProtocolError,
  ModelRetryBudget,
  getCurrentModelInvocationContext,
} from "@ling/contracts";
import type {
  Logger,
  Model,
  ModelOptions,
  ModelRelayPort,
  ModelRequestAuth,
  ModelStatusSink,
} from "@ling/contracts";
import type { RegistryModelConfig, RegistryProviderConfig } from "@ling/provider";
import {
  PiModelExecution,
  type PiResolvedModel,
  type PiNetworkConfig,
  type EnvRecord,
} from "./model-execution.js";
import {
  resolvePiModelRetryOptions,
  type PiModelRetryOptions,
  type ResolvedPiModelRetryOptions,
} from "./retry-policy.js";
import { resolveRetryOptionsForBudget } from "./retry-budget.js";
import { DEFAULT_MODEL_STREAM_IDLE_TIMEOUT_MS } from "./stream-idle-timeout.js";
import { streamPiRequest, collectPiResult } from "./pi-request.js";
import {
  normalizeOpenAiReasoningHistory,
  normalizeReasoningHistory,
} from "./reasoning-history-normalization.js";
import { type PiModelTextRequest, type ResolvedPiModel } from "./runner-runtime.js";
import { resolveModelRequestCapabilities } from "./tool-search.js";
import { createModel, type ModelExecutionRequest } from "./model.js";
import { prepareNativeRequest } from "./native-request.js";

export type { PiModelRetryOptions } from "./retry-policy.js";
export type { PiModelTextRequest } from "./runner-runtime.js";

export interface PiModelAdapterOptions {
  /** 注入请求观测或测试传输，仍经过现有代理、协议及参数映射链。 */
  transport?: typeof globalThis.fetch;
  observeTransport?: (transport: typeof globalThis.fetch) => typeof globalThis.fetch;
  network?: PiNetworkConfig;
  env?: EnvRecord;
  debugDir?: string;
  logger?: Logger;
  retry?: PiModelRetryOptions;
  statusSink?: ModelStatusSink;
  streamIdleTimeoutMs?: number;
  modelIoFullRetentionEnabled?: boolean;
  modelRelay?: ModelRelayPort;
}

export interface CreatePiModelOptions {
  providerId: string;
  modelId: string;
  providerConfig: RegistryProviderConfig;
  modelConfig: RegistryModelConfig;
  serviceTier?: "priority";
  displayName?: string;
  options?: ModelOptions;
}

export class PiModelAdapter {
  private readonly execution: PiModelExecution;
  private readonly env: EnvRecord;
  private readonly debugDir?: string;
  private readonly logger?: Logger;
  private readonly retry: ResolvedPiModelRetryOptions;
  private statusSink?: ModelStatusSink;
  private readonly streamIdleTimeoutMs: number;
  private modelIoFullRetentionEnabled: boolean;
  private readonly modelRelay?: ModelRelayPort;

  constructor(options: PiModelAdapterOptions) {
    this.execution = new PiModelExecution(
      {
        ...(options.network ? { network: options.network } : {}),
        ...(options.env ? { env: options.env } : {}),
      },
      {
        ...(options.transport ? { transport: options.transport } : {}),
        ...(options.observeTransport ? { observeTransport: options.observeTransport } : {}),
        ...(options.logger ? { logger: options.logger } : {}),
      },
    );
    this.env = options.env ?? process.env;
    this.debugDir = options.debugDir;
    this.logger = options.logger;
    this.retry = resolvePiModelRetryOptions(options.retry, this.env);
    this.statusSink = options.statusSink;
    this.streamIdleTimeoutMs = options.streamIdleTimeoutMs ?? DEFAULT_MODEL_STREAM_IDLE_TIMEOUT_MS;
    this.modelIoFullRetentionEnabled = options.modelIoFullRetentionEnabled ?? false;
    this.modelRelay = options.modelRelay;
  }

  setModelIoFullRetentionEnabled(enabled: boolean): void {
    this.modelIoFullRetentionEnabled = enabled;
  }

  addStatusSink(sink: ModelStatusSink): void {
    const current = this.statusSink;
    if (!current || current === sink) {
      this.statusSink = sink;
      return;
    }
    this.statusSink = {
      async publish(event) {
        // 多个 sink 必须独立执行：任一 sink 失败不得连带影响其他 sink，
        // 也不能阻塞原有调用链。
        const results = await Promise.allSettled([
          Promise.resolve().then(() => current.publish(event)),
          Promise.resolve().then(() => sink.publish(event)),
        ]);
        const failed = results.find(
          (result): result is PromiseRejectedResult => result.status === "rejected",
        );
        if (failed) throw failed.reason;
      },
    };
  }

  createModel(options: CreatePiModelOptions): Model {
    const boundResolution = this.execution.bindModel({
      providerId: options.providerId,
      modelId: options.modelId,
      providerConfig: options.providerConfig,
      supportsJsonSchemaOutput: options.modelConfig.properties.supportsJsonSchemaOutput,
      optionSpecs: options.modelConfig.optionSpecs,
      serviceTier: options.serviceTier,
    });
    const properties = options.modelConfig.properties;
    const resolved = {
      ...boundResolution.resolved,
      properties,
    };
    const optionSpecs = options.modelConfig.optionSpecs;
    const prepareRequest = (request: ModelExecutionRequest, native = false): PiModelTextRequest => {
      const context = getCurrentModelInvocationContext();
      const {
        refreshRuntimeHeadersBeforeAttempt: contextRefreshRuntimeHeadersBeforeAttempt,
        ...invocationContext
      } = context ?? {};
      // 桌面会话从 Pi 凭据库读取订阅令牌，其他调用方沿用各自的凭据来源。
      const usesSubscriptionRuntimeHeaders =
        options.providerConfig.access.type === "subscription-oauth" && !native;
      const refreshRuntimeHeadersBeforeAttempt = usesSubscriptionRuntimeHeaders
        ? (contextRefreshRuntimeHeadersBeforeAttempt ??
          (async () => {
            throw new ModelProtocolError(
              ModelErrorCode.ModelRequestAuthMissing,
              `OAuth model request auth is unavailable: ${resolved.providerId}/${resolved.modelId}`,
            );
          }))
        : undefined;
      return {
        toolSearchEnabled: request.toolSearchEnabled,
        messages: request.messages,
        tools: request.tools,
        responseJsonSchema: request.responseJsonSchema,
        abortSignal: request.abortSignal,
        maxOutputTokens: request.options.maxOutputTokens,
        ...invocationContext,
        // AgentSession 持有整个模型步骤的重试预算，适配器只处理本次尝试的准入和清理。
        modelRetryBudget: native
          ? ModelRetryBudget.SingleAttempt
          : invocationContext.modelRetryBudget,
        refreshRuntimeHeadersBeforeAttempt,
      };
    };
    const resolveForRequest = (
      request: PiModelTextRequest,
      optionValues: Required<ModelOptions>,
    ): ((requestAuth?: ModelRequestAuth) => ResolvedPiModel) => {
      const maxOutputTokens = requireMaxOutputTokens(optionValues);
      return request.refreshRuntimeHeadersBeforeAttempt
        ? (requestAuth) => ({
            ...assertSameBoundModel(
              resolved,
              boundResolution.resolveRequest({
                options: {
                  maxOutputTokens,
                  reasoningLevel: optionValues.reasoningLevel,
                },
                requestAuth,
              }),
            ),
            properties,
          })
        : () => ({
            ...boundResolution.resolveRequest({
              options: {
                maxOutputTokens,
                reasoningLevel: optionValues.reasoningLevel,
              },
            }),
            properties,
          });
    };
    const prepare = (request: ModelExecutionRequest, desktop = false) => {
      const prepared = prepareRequest(request, desktop);
      return prepareNativeRequest({
        request: prepared,
        debug: shouldRecordModelIO(this.env)
          ? {
              debugDir: this.debugDir,
              isDev: isDevelopmentModelIOEnv(this.env),
              modelIoFullRetentionEnabled: this.modelIoFullRetentionEnabled,
            }
          : undefined,
        maxTokens: request.options.maxOutputTokens,
        resolved,
        resolveModel: resolveForRequest(prepared, request.options),
        retry: resolveRetryOptionsForBudget(this.retry, prepared.modelRetryBudget),
        streamIdleTimeoutMs: this.streamIdleTimeoutMs,
        logger: this.logger,
        statusSink: this.statusSink,
      });
    };
    const modelRelay = this.modelRelay;
    const streamText = (request: ModelExecutionRequest) => {
      // 异步迭代开始时调用方可能已退出请求作用域，必须在返回流之前绑定鉴权、准入和会话。
      const plan = prepare(request);
      return (async function* () {
        request.abortSignal?.throwIfAborted();
        yield* streamPiRequest(plan, projectRequestHistory(request, resolved), resolved, modelRelay);
      })();
    };
    return createModel({
      requestCapabilities: resolveModelRequestCapabilities(options.providerConfig.api.type),
      providerId: resolved.providerId,
      modelId: resolved.modelId,
      displayName: options.displayName,
      properties,
      optionSpecs: {
        maxOutputTokens: optionSpecs.maxOutputTokens,
        reasoningLevel: optionSpecs.reasoningLevel,
      },
      options: options.options,
      executor: {
        prepareNative: (request) => prepare(request, true),
        streamText,
        generateText: (request) => collectPiResult(streamText(request)),
      },
    });
  }
}

function requireMaxOutputTokens(options: ModelOptions): number {
  if (options.maxOutputTokens === undefined) {
    throw new ModelProtocolError(
      ModelErrorCode.InvalidModelRequest,
      "maxOutputTokens requires an explicit request value",
    );
  }
  return options.maxOutputTokens;
}

function assertSameBoundModel(bound: ResolvedPiModel, refreshed: PiResolvedModel): PiResolvedModel {
  if (bound.providerId !== refreshed.providerId || bound.modelId !== refreshed.modelId) {
    throw new Error("Runtime header refresh changed the bound model identity.");
  }
  return refreshed;
}

function projectRequestHistory(
  request: ModelExecutionRequest,
  resolved: ResolvedPiModel,
): ModelExecutionRequest {
  const targetModel = { providerId: resolved.providerId, modelId: resolved.modelId };
  if (resolved.providerKind === "openai") {
    const messages = normalizeOpenAiReasoningHistory(request.messages, targetModel);
    return messages === request.messages ? request : { ...request, messages };
  }
  if (resolved.providerKind !== "anthropic") return request;

  // 结构归一化过去位于每次物理请求都会经过的 serializer，签名修复重试
  // 因而会再次删除上一轮刚补出的 assistant 占位并合并 user。逻辑请求入口只投影一次，
  // 后续 attempt 只能复用或从这份 request-local history 派生。
  const messages = normalizeReasoningHistory(request.messages, targetModel);
  return messages === request.messages ? request : { ...request, messages };
}
