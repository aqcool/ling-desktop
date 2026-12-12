import {
  ProviderConfigService,
  type ProviderConfigLayerSnapshot,
  type ProviderConfigLayerUpdate,
} from "@ling/provider";
import { NodeLingBuiltinProviderConfigSource } from "./ling-builtin-provider-config-source.js";
import {
  EndpointScopedLingBuiltinSource,
  type EndpointScopedLingBuiltinSourceOptions,
} from "./endpoint-scoped-ling-builtin-source.js";
import {
  LingBuiltinRemoteSynchronizer,
  type LingBuiltinRemoteSynchronizerOptions,
  type LingBuiltinRefreshResult,
} from "./ling-builtin-remote-synchronizer.js";
import {
  NodePersonalProviderConfigRepository,
  type PersonalProviderConfigRecoveryEvent,
} from "./personal-provider-config-repository.js";

export interface NodeProviderConfigRuntimeOptions {
  readonly lingBuiltinFilePath: string;
  readonly lingBuiltinActiveFilePath?: string;
  readonly modelsDevCache?: boolean;
  readonly lingBuiltinRemote?: Omit<LingBuiltinRemoteSynchronizerOptions, "source">;
  readonly lingBuiltinEnvironment?: Omit<
    EndpointScopedLingBuiltinSourceOptions,
    "bundledFilePath"
  >;
  readonly onLingBuiltinRefreshError?: (error: unknown) => void;
  readonly onPersonalConfigRecovery?: (event: PersonalProviderConfigRecoveryEvent) => void;
  readonly onPersonalConfigPollingError?: (error: unknown) => void;
  readonly personalFilePath: string;
  readonly personalPollingIntervalMs?: number | false;
  readonly importLegacy?: (
    lingBuiltin: ProviderConfigLayerSnapshot,
  ) => Promise<ProviderConfigLayerUpdate | null>;
  readonly watch?: boolean;
}

/** 组装一个 Node.js 进程内共享的 Ling Built-in/Personal Config 运行边界。 */
export class NodeProviderConfigRuntime {
  readonly configService: ProviderConfigService;
  readonly #lingBuiltinSource:
    | NodeLingBuiltinProviderConfigSource
    | EndpointScopedLingBuiltinSource;
  readonly #personalRepository: NodePersonalProviderConfigRepository;
  readonly #remoteSynchronizer?: LingBuiltinRemoteSynchronizer;
  readonly #onRemoteRefreshError?: (error: unknown) => void;
  #startPromise: Promise<void> | null = null;
  #disposed = false;
  readonly #checkListeners = new Set<() => Promise<void>>();
  #checkTimer: ReturnType<typeof setInterval> | null = null;
  #checkInFlight: Promise<void> | null = null;

  constructor(options: NodeProviderConfigRuntimeOptions) {
    this.#lingBuiltinSource = options.lingBuiltinEnvironment
      ? new EndpointScopedLingBuiltinSource({
          bundledFilePath: options.lingBuiltinFilePath,
          ...options.lingBuiltinEnvironment,
        })
      : new NodeLingBuiltinProviderConfigSource({
          bundledFilePath: options.lingBuiltinFilePath,
          activeFilePath: options.lingBuiltinActiveFilePath,
          watch: options.watch,
          modelsDevCache: options.modelsDevCache,
        });
    this.#remoteSynchronizer =
      options.lingBuiltinRemote &&
      this.#lingBuiltinSource instanceof NodeLingBuiltinProviderConfigSource
        ? new LingBuiltinRemoteSynchronizer({
            source: this.#lingBuiltinSource,
            ...options.lingBuiltinRemote,
          })
        : undefined;
    this.#onRemoteRefreshError = options.onLingBuiltinRefreshError;
    this.#personalRepository = new NodePersonalProviderConfigRepository({
      filePath: options.personalFilePath,
      onRecovery: options.onPersonalConfigRecovery,
      onPollingError: options.onPersonalConfigPollingError,
      pollingIntervalMs: options.personalPollingIntervalMs,
      ...(options.importLegacy
        ? {
            importLegacy: async () => options.importLegacy!(await this.#lingBuiltinSource.read()),
          }
        : {}),
    });
    this.configService = new ProviderConfigService({
      lingBuiltinSource: this.#lingBuiltinSource,
      personalRepository: this.#personalRepository,
    });
  }

  resolveLingBuiltinActiveFilePath(): Promise<string> {
    return this.#lingBuiltinSource instanceof NodeLingBuiltinProviderConfigSource
      ? Promise.resolve(this.#lingBuiltinSource.activeFilePath)
      : this.#lingBuiltinSource.resolveActiveFilePath();
  }

  get personalRepository(): import("@ling/provider").PersonalProviderConfigRepository {
    return this.#personalRepository;
  }

  /** Environment 同一周期检查中恢复未对齐依赖，不被下载 TTL 或失败挡住。 */
  onDidCheckLingBuiltin(listener: () => Promise<void>): () => void {
    this.#checkListeners.add(listener);
    return () => this.#checkListeners.delete(listener);
  }

  start(): Promise<void> {
    if (this.#disposed) throw new Error("NodeProviderConfigRuntime 已 dispose");
    if (this.#startPromise) return this.#startPromise;
    const startPromise = this.configService.read().then(() => {
      if (this.#disposed) return;
      void this.#checkBackground();
      // Managed Worker 无下载配置也无恢复 owner，不建立周期任务。
      if (
        this.#remoteSynchronizer ||
        this.#lingBuiltinSource instanceof EndpointScopedLingBuiltinSource ||
        this.#checkListeners.size > 0
      ) {
        this.#checkTimer = setInterval(() => {
          void this.#checkBackground();
        }, 60_000);
        this.#checkTimer.unref?.();
      }
    });
    this.#startPromise = startPromise;
    void startPromise.catch(() => {
      if (this.#startPromise === startPromise) this.#startPromise = null;
    });
    return startPromise;
  }

  refreshLingBuiltin(options?: { readonly force?: boolean }): Promise<LingBuiltinRefreshResult> {
    if (this.#disposed) return Promise.resolve("disposed");
    if (this.#lingBuiltinSource instanceof EndpointScopedLingBuiltinSource) {
      return this.#lingBuiltinSource.refresh(options);
    }
    return this.#remoteSynchronizer?.refresh(options) ?? Promise.resolve("skipped");
  }

  #checkBackground(): Promise<void> {
    if (this.#disposed) return Promise.resolve();
    if (this.#checkInFlight) return this.#checkInFlight;
    const check = Promise.allSettled([
      this.refreshLingBuiltin(),
      ...[...this.#checkListeners].map((listener) => Promise.resolve().then(listener)),
    ])
      .then((results) => {
        if (this.#disposed) return;
        for (const result of results)
          if (result.status === "rejected") this.#onRemoteRefreshError?.(result.reason);
      })
      .finally(() => {
        if (this.#checkInFlight === check) this.#checkInFlight = null;
      });
    this.#checkInFlight = check;
    return check;
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    if (this.#checkTimer) clearInterval(this.#checkTimer);
    this.#checkTimer = null;
    this.#checkListeners.clear();
    this.#remoteSynchronizer?.dispose();
    this.configService.dispose();
    this.#personalRepository.dispose();
    this.#lingBuiltinSource.dispose();
  }
}

export function createNodeProviderConfigRuntime(
  options: NodeProviderConfigRuntimeOptions,
): NodeProviderConfigRuntime {
  return new NodeProviderConfigRuntime(options);
}
