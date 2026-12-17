import {
  ProviderRegistryService,
  projectModelRelayCatalogSnapshot,
  type ProviderConfigSnapshot,
  type ProviderSource,
} from "@ling/provider";
import type { ModelRelayCatalogSnapshot } from "@ling/shared/model-relay";
import {
  NodeProviderConfigRuntime,
  type NodeProviderConfigRuntimeOptions,
} from "./provider-config-runtime.js";

export interface NodeProviderRegistryRuntimeOptions extends NodeProviderConfigRuntimeOptions {
  /** 同步读取已登录的订阅供应商。名单由宿主在刷新前替换，Registry 不读凭据。 */
  readonly readSubscriptionAuthorizedProviderIds?: () => ReadonlySet<string>;
  /** 远端独立服务默认以客户端模型中继启动，跳过远端 Pi auth.json / models.json 初始化。 */
  readonly initialModelRelayMode?: boolean;
}

/** 一个 Node.js 进程内共享的 Config + Registry 生命周期。 */
export class NodeProviderRegistryRuntime {
  readonly configService: NodeProviderConfigRuntime["configService"];
  readonly registryService: ProviderRegistryService;
  readonly #configRuntime: NodeProviderConfigRuntime;
  #modelRelayMode: boolean;
  #localConfigStarted = false;
  #relayCatalog: ModelRelayCatalogSnapshot | null = null;
  #disposed = false;

  constructor(options: NodeProviderRegistryRuntimeOptions) {
    this.#modelRelayMode = options.initialModelRelayMode === true;
    this.#configRuntime = new NodeProviderConfigRuntime(options);
    this.configService = this.#configRuntime.configService;
    const configSource: ProviderSource<ProviderConfigSnapshot> = {
      read: async () => {
        // 执行模式与在线状态分离：进入 client-relay 后即使客户端断线（#relayCatalog 为 null），
        // 也投影为空中继目录，绝不静默回退读取远端 auth.json / models.json。
        if (this.#modelRelayMode) {
          return projectModelRelayCatalogSnapshot(
            this.#relayCatalog ?? { revision: "client-relay:disconnected", providers: [] },
          );
        }
        return await this.configService.read();
      },
      onDidChange: (listener) =>
        this.configService.onDidChange((reason) => {
          // 中继模式激活时忽略远端本地配置文件变更，避免把远端凭据混入目录。
          if (!this.#modelRelayMode) listener(reason);
        }),
    };
    this.registryService = new ProviderRegistryService({
      configSource,
      readSubscriptionAuthorizedProviderIds: options.readSubscriptionAuthorizedProviderIds,
    });
  }

  async setModelRelayCatalog(catalog: ModelRelayCatalogSnapshot | null): Promise<void> {
    this.#assertNotDisposed();
    if (catalog !== null) {
      this.#modelRelayMode = true;
      this.#relayCatalog = catalog;
    } else {
      // 客户端断线清空在线目录，但保持 client-relay 执行模式不变，不静默回退远端配置。
      this.#relayCatalog = null;
    }
    await this.registryService.refresh("model-relay-catalog");
  }

  isModelRelayMode(): boolean {
    return this.#modelRelayMode;
  }

  async start(): Promise<void> {
    this.#assertNotDisposed();
    if (!this.#modelRelayMode && !this.#localConfigStarted) {
      await this.#configRuntime.start();
      this.#localConfigStarted = true;
    }
    return this.registryService.start();
  }

  get personalRepository(): NodeProviderConfigRuntime["personalRepository"] {
    return this.#configRuntime.personalRepository;
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.registryService.dispose();
    this.#configRuntime.dispose();
  }

  #assertNotDisposed(): void {
    if (this.#disposed) throw new Error("NodeProviderRegistryRuntime 已 dispose");
  }
}

export function createNodeProviderRegistryRuntime(
  options: NodeProviderRegistryRuntimeOptions,
): NodeProviderRegistryRuntime {
  return new NodeProviderRegistryRuntime(options);
}
