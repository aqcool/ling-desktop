import { Emitter, type Event, type IServerChannel } from "@ling/rpc";
import { buildModelRelayCatalogSnapshot } from "@ling/provider";
import {
  executeClientModelRelayStream,
  normalizeModelRelayError,
  type ClientModelRelaySubscription,
} from "@ling/provider-node";
import {
  modelRelayStreamRequestSchema,
  type ModelRelayCatalogSnapshot,
  type ModelRelayStreamEvent,
} from "@ling/shared";
import type { ProviderRuntime } from "./providerRuntime.js";

export interface ClientModelRelayChannelOptions {
  providerRuntime: ProviderRuntime;
  agentDir: string;
  fetch: typeof globalThis.fetch;
  resolveSubscription?: (input: {
    providerId: string;
    vendor: string;
  }) => Promise<ClientModelRelaySubscription | undefined>;
}

/**
 * 客户端本机模型中继 RPC Channel（Desktop / 未来移动端共用）。
 *
 * - `call("getCatalog")`: 返回不含凭据的脱敏模型目录快照；
 * - `listen("onDidChangeCatalog")`: 本机模型目录变更时推送最新脱敏快照；
 * - `listen("streamModel", request)`: 在本机执行模型推理，流式推送 AssistantMessageEvent；
 *   远端取消或断线触发 listener dispose 时立即 abort 本机请求。
 */
export function createClientModelRelayChannel(
  options: ClientModelRelayChannelOptions,
): IServerChannel<string> {
  async function readCatalog(): Promise<ModelRelayCatalogSnapshot> {
    await options.providerRuntime.start();
    return buildModelRelayCatalogSnapshot(options.providerRuntime.registryService.getView());
  }

  return {
    async call<T>(_ctx: string, command: string): Promise<T> {
      if (command === "getCatalog") {
        return (await readCatalog()) as T;
      }
      throw new Error(`Unknown clientModelRelay command: ${command}`);
    },

    listen<T>(_ctx: string, event: string, arg?: unknown): Event<T> {
      if (event === "onDidChangeCatalog") {
        const emitter = new Emitter<ModelRelayCatalogSnapshot>();
        let disposed = false;
        const unsubscribe = options.providerRuntime.registryService.onDidChange(() => {
          void readCatalog()
            .then((catalog) => {
              if (!disposed) emitter.fire(catalog);
            })
            .catch(() => {
              // 忽略刷新期间的瞬态读取错误，下一次变更继续同步。
            });
        });
        return ((listener: (e: T) => void) => {
          const sub = emitter.event(listener as (e: ModelRelayCatalogSnapshot) => void);
          return {
            dispose() {
              disposed = true;
              sub.dispose();
              unsubscribe();
              emitter.dispose();
            },
          };
        }) as Event<T>;
      }

      if (event === "streamModel") {
        const emitter = new Emitter<ModelRelayStreamEvent>();
        const controller = new AbortController();
        let disposed = false;
        const parsed = modelRelayStreamRequestSchema.safeParse(arg);
        const start = () => {
          if (!parsed.success) {
            queueMicrotask(() => {
              if (disposed) return;
              emitter.fire({
                requestId:
                  arg && typeof arg === "object" && "requestId" in arg
                    ? String((arg as { requestId?: unknown }).requestId ?? "invalid")
                    : "invalid",
                kind: "error",
                error: {
                  code: "invalid_model_relay_request",
                  message: "Invalid model relay stream request",
                  retryable: false,
                },
              });
            });
            return;
          }
          const req = parsed.data;
          void (async () => {
            try {
              await options.providerRuntime.start();
              const provider = options.providerRuntime.registryService.getProvider(req.providerId);
              const model = options.providerRuntime.registryService.getModel(
                req.providerId,
                req.modelId,
              );
              if (!provider || !model || !model.config.enabled) {
                throw Object.assign(
                  new Error(`Client model unavailable: ${req.providerId}/${req.modelId}`),
                  { code: "model_not_found", retryable: false },
                );
              }
              for await (const chunk of executeClientModelRelayStream({
                request: req,
                provider,
                model,
                agentDir: options.agentDir,
                fetch: options.fetch,
                resolveSubscription: options.resolveSubscription,
                signal: controller.signal,
              })) {
                if (disposed || controller.signal.aborted) return;
                emitter.fire({
                  requestId: req.requestId,
                  kind: "event",
                  event: chunk,
                });
              }
              if (!disposed && !controller.signal.aborted) {
                emitter.fire({
                  requestId: req.requestId,
                  kind: "end",
                });
              }
            } catch (error) {
              if (disposed || controller.signal.aborted) return;
              emitter.fire({
                requestId: req.requestId,
                kind: "error",
                error: normalizeModelRelayError(error),
              });
            }
          })();
        };

        return ((listener: (e: T) => void) => {
          const sub = emitter.event(listener as (e: ModelRelayStreamEvent) => void);
          start();
          return {
            dispose() {
              disposed = true;
              controller.abort();
              sub.dispose();
              emitter.dispose();
            },
          };
        }) as Event<T>;
      }

      throw new Error(`Unknown clientModelRelay event: ${event}`);
    },
  };
}
