import { setTimeout as delay } from "node:timers/promises";
import type { NativeModelRequest, NativeModelAttempt, ModelEvent } from "@ling/contracts";
import {
  InMemoryCredentialStore,
  getSupportedThinkingLevels,
  type Api,
  type Model,
  type Provider,
  type CredentialStore,
} from "@earendil-works/pi-ai";
import { getApiProvider } from "@earendil-works/pi-ai/compat";
import { registerLazyOAuthFlows } from "@earendil-works/pi-ai/lazy-oauth";
import { join } from "node:path";
import { getAgentDir, ModelRuntime } from "@earendil-works/pi-coding-agent";

declare const PI_BUNDLED_NODE: boolean;
// 单文件 pi.cjs 里，Pi 默认的动态路径会指向包外的 .ts 文件。
// 用 SDK 的静态可分析导入将 OAuth 实现打入包内，仍在首次使用时加载。
if (typeof PI_BUNDLED_NODE !== "undefined" && PI_BUNDLED_NODE) registerLazyOAuthFlows();

export function piReasoning(model: Model<Api>, level?: string) {
  const selected = getSupportedThinkingLevels(model).find((l) => l === level);
  return selected === "off" ? undefined : selected;
}

export async function openPiModel(
  providerId: string,
  modelId: string,
  dir = getAgentDir(),
  subscription?: {
    id: string;
    sourceId: string;
    credentials: CredentialStore;
    oauth: NonNullable<Provider["auth"]["oauth"]>;
    assertEndpoint(url: string): void;
  },
) {
  const runtime = await ModelRuntime.create({
    modelsPath: join(dir, "models.json"),
    authPath: join(dir, "auth.json"),
    credentials: subscription?.credentials,
    allowModelNetwork: false,
  });
  const sourceId = subscription?.sourceId ?? providerId;
  const native = runtime.getModel(sourceId, modelId);
  if (runtime.getError() || !native) throw new Error("Pi 模型已变更，请刷新模型设置");
  if (subscription) {
    // 已加密的订阅按账号隔离。仅替换凭据来源，协议和模型必须由 Pi 提供。
    const source = runtime.getProvider(sourceId);
    if (!source) throw new Error("Pi 订阅服务不可用");
    subscription.assertEndpoint(native.baseUrl);
    const selected = { ...native, provider: subscription.id };
    runtime.registerNativeProvider({
      ...source,
      id: subscription.id,
      auth: { oauth: subscription.oauth },
      getModels: () => [selected],
    });
    return { runtime, selected };
  }
  if (!runtime.hasConfiguredAuth(providerId)) throw new Error("Pi 凭据已变更，请刷新模型设置");
  return { runtime, selected: native };
}

// 仅用于调用方显式注入的临时模型，不允许读取 Pi 用户目录或借用订阅。
export async function openIsolatedModel(model: Model<Api>) {
  const runtime = await ModelRuntime.create({
    credentials: new InMemoryCredentialStore(),
    modelsPath: null,
    refreshOnCreate: false,
  });
  const native = getApiProvider(model.api);
  if (!native) throw new Error("Unsupported Pi model API");
  runtime.registerNativeProvider({
    id: model.provider,
    name: model.provider,
    getModels: () => [model],
    auth: {
      apiKey: {
        name: "Desktop",
        check: async () => ({ type: "api_key", source: "desktop" }),
        async resolve({ credential }) {
          return { auth: { apiKey: credential?.key }, source: "desktop" };
        },
      },
    },
    stream: native.stream,
    streamSimple: native.streamSimple,
  });
  const selected = runtime.getModel(model.provider, model.id);
  if (!selected) throw new Error("Pi model binding unavailable");
  return { runtime, selected };
}

// 会话、压缩和独立采样共用一个准入周期。放弃迭代同样释放票据，退避期间不持有槽位。
export async function* streamAdmittedRequest(
  plan: NativeModelRequest,
  signal: AbortSignal,
  stream: (
    attempt: NativeModelAttempt,
    progress: { committed: boolean },
  ) => AsyncIterable<ModelEvent>,
): AsyncGenerator<ModelEvent> {
  while (true) {
    signal.throwIfAborted();
    const attempt = plan.attempt(signal);
    const progress = { committed: false };
    let wait: number;
    try {
      yield* stream(attempt, progress);
      return;
    } catch (error) {
      wait = await attempt.failed(error, progress.committed);
    } finally {
      attempt.dispose();
    }
    if (wait) await delay(wait, undefined, { signal });
  }
}
