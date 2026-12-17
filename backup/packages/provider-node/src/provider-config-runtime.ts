import { ProviderConfigService } from "@ling/provider";
import { InMemoryCredentialStore } from "@earendil-works/pi-ai";
import { projectPiCatalog } from "./pi-catalog.js";
import { getAgentDir, ModelRuntime } from "@earendil-works/pi-coding-agent";
import {
  NodePersonalProviderConfigRepository,
  type PersonalProviderConfigRecoveryEvent,
} from "./personal-provider-config-repository.js";
import { PiModelStore } from "./pi-model-store.js";

export interface NodeProviderConfigRuntimeOptions {
  readonly agentDir?: string;
  readonly onPersonalConfigRecovery?: (event: PersonalProviderConfigRecoveryEvent) => void;
  readonly onPersonalConfigPollingError?: (error: unknown) => void;
  readonly personalFilePath: string;
  readonly personalPollingIntervalMs?: number | false;
}

export class NodeProviderConfigRuntime {
  readonly configService: ProviderConfigService;
  readonly personalRepository: NodePersonalProviderConfigRepository;
  readonly agentDir: string;
  readonly #store: PiModelStore;
  constructor(options: NodeProviderConfigRuntimeOptions) {
    this.agentDir = options.agentDir ?? getAgentDir();
    this.#store = new PiModelStore(this.agentDir, options.personalFilePath);
    this.personalRepository = new NodePersonalProviderConfigRepository({
      filePath: options.personalFilePath,
      store: this.#store,
      onRecovery: options.onPersonalConfigRecovery,
      onPollingError: options.onPersonalConfigPollingError,
      pollingIntervalMs: options.personalPollingIntervalMs,
    });
    this.configService = new ProviderConfigService({
      // 两层来自同一次 Pi 快照，统一由个人配置观察器发布一次变更。
      lingBuiltinSource: {
        read: async () => {
          try {
            return (await this.#store.read()).catalog;
          } catch {
            // 损坏的个人配置不能阻塞桌面启动。仅展示 Pi 离线目录，保存仍须重新校验原文件。
            const pi = await ModelRuntime.create({
              modelsPath: null,
              credentials: new InMemoryCredentialStore(),
              refreshOnCreate: false,
            });
            return projectPiCatalog(pi, "offline", {});
          }
        },
        onDidChange: () => () => {},
      },
      personalRepository: this.personalRepository,
    });
  }
  async start() {
    await this.configService.read();
  }
  async refreshPiModels() {
    await this.#store.refresh();
  }
  dispose() {
    this.configService.dispose();
    this.personalRepository.dispose();
  }
}

export function createNodeProviderConfigRuntime(options: NodeProviderConfigRuntimeOptions) {
  return new NodeProviderConfigRuntime(options);
}
