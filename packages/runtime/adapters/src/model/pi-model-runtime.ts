import { setTimeout as delay } from "node:timers/promises";
import type { NativeModelRequest, NativeModelAttempt, ModelEvent } from "@ling/contracts";
import { AsyncLocalStorage } from "node:async_hooks";
import type { AuthorizeAccount, ModelRequestAuth } from "@ling/contracts";
import {
  InMemoryCredentialStore,
  type Api,
  type Model,
  type Provider,
  type CredentialStore,
} from "@earendil-works/pi-ai";
import { getApiProvider } from "@earendil-works/pi-ai/compat";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";

// 主会话与独立调用共用注册逻辑，凭据范围由调用方显式限定。禁止从全局配置补选其他账号。
export async function createBoundModelRuntime(
  model: Model<Api>,
  oauth?: Provider["auth"]["oauth"],
  credentials: CredentialStore = new InMemoryCredentialStore(),
) {
  const native = getApiProvider(model.api);
  if (!native) throw new Error("Unsupported Pi model API");
  const runtime = await ModelRuntime.create({
    credentials,
    modelsPath: null,
    refreshOnCreate: false,
  });
  // 只有 getAuth 读取项目票据时允许访问本次授权源。预检、重试和其他并发请求不能继承旧票据。
  const source = new AsyncLocalStorage<() => Promise<ModelRequestAuth>>();
  runtime.registerNativeProvider({
    id: model.provider,
    name: model.provider,
    getModels: () => [model],
    auth: oauth
      ? { oauth }
      : {
          apiKey: {
            name: "Desktop",
            check: async () => ({ type: "api_key", source: "desktop" }),
            async resolve({ credential }) {
              const read = source.getStore();
              if (!read) return { auth: { apiKey: credential?.key }, source: "desktop" };
              const { apiKey, headers } = await read();
              return { auth: { apiKey, headers }, source: "zhipu-account" };
            },
          },
        },
    stream: native.stream,
    streamSimple: native.streamSimple,
  });
  const selected = runtime.getModel(model.provider, model.id);
  if (!selected) throw new Error("Pi model binding unavailable");
  function authorizeAccount(signal: AbortSignal): AuthorizeAccount | undefined {
    if (oauth) return;
    return async (read) => {
      let account: ModelRequestAuth | undefined;
      try {
        await source.run(
          async () => (account ??= await read()),
          () => runtime.getAuth(model.provider, { signal }),
        );
        if (!account) throw new Error("Pi account authorization unavailable");
        return account;
      } catch (error) {
        // Pi 包装异常后会丢失项目凭据的网络错误码，恢复原始错误供现有重试策略识别。
        throw error instanceof Error && error.cause ? error.cause : error;
      }
    };
  }
  return { runtime, selected, authorizeAccount };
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
