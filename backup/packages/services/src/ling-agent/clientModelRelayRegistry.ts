import { ChannelClient, type IDisposable, type IMessagePassingProtocol } from "@ling/rpc";
import {
  CLIENT_MODEL_RELAY_CHANNEL_NAME,
  LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE,
  modelRelayCatalogSnapshotSchema,
  modelRelayStreamEventSchema,
  type ModelRelayCatalogSnapshot,
  type ModelRelayStreamEvent,
  type ModelRelayStreamRequest,
} from "@ling/shared";
import type { ILingAgentService } from "./lingAgent.js";

export interface ClientModelRelayHandle {
  /** 物理传输连接身份（如 WS connectionId）。 */
  readonly connectionId: string;
  getCatalog(): Promise<ModelRelayCatalogSnapshot>;
  onDidChangeCatalog(listener: (catalog: ModelRelayCatalogSnapshot) => void): IDisposable;
  streamModel(
    request: ModelRelayStreamRequest,
    onEvent: (event: ModelRelayStreamEvent) => void,
  ): IDisposable;
}

export interface ClientModelRelayRoute {
  readonly workspaceKey?: string;
  readonly sessionId?: string;
  /** 物理传输连接身份。 */
  readonly transportConnectionId?: string;
}

export interface ResolvedModelRelayCatalog {
  readonly connectionId: string;
  readonly catalog: ModelRelayCatalogSnapshot;
}

interface ActiveRelayStream {
  readonly requestId: string;
  readonly onEvent: (event: ModelRelayStreamEvent) => void;
  cleanup: () => void;
}

interface RegisteredRelay {
  readonly handle: ClientModelRelayHandle;
  catalog: ModelRelayCatalogSnapshot | null;
  readonly initialCatalogReady: Promise<void>;
  readonly catalogSub: IDisposable;
  readonly activeStreams: Set<ActiveRelayStream>;
}

export interface ClientModelRelayRegistry {
  register(handle: ClientModelRelayHandle): IDisposable;
  /** 仅在命令 accepted 后绑定归属；即使连接在命令在飞期间已断线，也必须保留会话级归属以防串流。 */
  bindOwner(binding: {
    workspaceKey: string;
    sessionId?: string;
    transportConnectionId: string;
  }): void;
  /** 会话彻底删除或关闭时清理会话级归属，避免长期运行的 Server 累积历史映射。 */
  unbindSession(workspaceKey: string, sessionId: string): void;
  /** 查询当前工作区归属的连接 ID（用于过滤无关工作区的热更新调度）。 */
  getWorkspaceOwner(workspaceKey: string): string | undefined;
  /** 统一路由查询：目录读取、启动检查与模型推理共享同一路由结果。 */
  resolveActiveCatalog(route?: ClientModelRelayRoute): ResolvedModelRelayCatalog | null;
  whenActiveCatalogReady(route?: ClientModelRelayRoute): Promise<ResolvedModelRelayCatalog | null>;
  onDidChangeCatalog(
    listener: (event: { connectionId: string; catalog: ModelRelayCatalogSnapshot | null }) => void,
  ): IDisposable;
  streamModel(
    request: ModelRelayStreamRequest,
    onEvent: (event: ModelRelayStreamEvent) => void,
    route?: ClientModelRelayRoute,
  ): IDisposable;
  dispose(): void;
}

function sessionOwnerKey(workspaceKey: string, sessionId: string): string {
  return `${workspaceKey}\u0000${sessionId}`;
}

export function createClientModelRelayRegistry(options?: {
  onError?: (context: string, error: unknown) => void;
}): ClientModelRelayRegistry {
  const relaysByConnectionId = new Map<string, RegisteredRelay>();
  const ownerBySessionKey = new Map<string, string>();
  const ownerByWorkspaceKey = new Map<string, string>();
  const listeners = new Set<
    (event: { connectionId: string; catalog: ModelRelayCatalogSnapshot | null }) => void
  >();

  function reportError(context: string, error: unknown): void {
    options?.onError?.(context, error);
  }

  function resolveBoundConnectionId(route?: ClientModelRelayRoute): string | undefined {
    if (route?.workspaceKey && route.sessionId) {
      const bySession = ownerBySessionKey.get(sessionOwnerKey(route.workspaceKey, route.sessionId));
      if (bySession) return bySession;
    }
    if (route?.workspaceKey) {
      const byWorkspace = ownerByWorkspaceKey.get(route.workspaceKey);
      if (byWorkspace) return byWorkspace;
    }
    return undefined;
  }

  /**
   * 唯一路由决策入口（目录读取、启动检查、模型推理严格共用）：
   * 1. 若会话或工作区已有明确归属：只允许命中该归属连接；归属已断线返回 undefined（绝不串流）；
   * 2. 否则若调用携带物理传输连接身份：命中该连接；
   * 3. 绝不按在线连接数量猜测归属。
   */
  function resolveRelay(route?: ClientModelRelayRoute): RegisteredRelay | undefined {
    const bound = resolveBoundConnectionId(route);
    if (bound) {
      return relaysByConnectionId.get(bound);
    }
    if (route?.transportConnectionId) {
      return relaysByConnectionId.get(route.transportConnectionId);
    }
    return undefined;
  }

  function resolveActiveCatalog(route?: ClientModelRelayRoute): ResolvedModelRelayCatalog | null {
    const relay = resolveRelay(route);
    if (!relay?.catalog) return null;
    return { connectionId: relay.handle.connectionId, catalog: relay.catalog };
  }

  async function whenActiveCatalogReady(
    route?: ClientModelRelayRoute,
  ): Promise<ResolvedModelRelayCatalog | null> {
    const relay = resolveRelay(route);
    if (!relay) return null;
    if (!relay.catalog) {
      await relay.initialCatalogReady;
    }
    return resolveActiveCatalog(route);
  }

  function notifyCatalogChanged(
    connectionId: string,
    catalog: ModelRelayCatalogSnapshot | null,
  ): void {
    for (const listener of listeners) {
      try {
        listener({ connectionId, catalog });
      } catch (error) {
        reportError("catalog_change_listener", error);
      }
    }
  }

  function register(handle: ClientModelRelayHandle): IDisposable {
    let disposed = false;
    // 防止较晚返回的初始 getCatalog() 快照覆盖已经收到的热更新事件。
    let hasLiveCatalogUpdate = false;
    const { promise: initialCatalogReady, resolve: resolveInitialCatalog } =
      Promise.withResolvers<void>();
    const activeStreams = new Set<ActiveRelayStream>();
    let entry!: RegisteredRelay;
    const catalogSub = handle.onDidChangeCatalog((catalog) => {
      if (disposed) return;
      const parsed = modelRelayCatalogSnapshotSchema.safeParse(catalog);
      if (!parsed.success) return;
      hasLiveCatalogUpdate = true;
      entry.catalog = parsed.data;
      resolveInitialCatalog();
      notifyCatalogChanged(handle.connectionId, parsed.data);
    });
    entry = {
      handle,
      catalog: null,
      initialCatalogReady,
      activeStreams,
      catalogSub,
    };
    relaysByConnectionId.set(handle.connectionId, entry);

    void handle
      .getCatalog()
      .then((catalog) => {
        if (disposed || hasLiveCatalogUpdate) return;
        const parsed = modelRelayCatalogSnapshotSchema.safeParse(catalog);
        if (!parsed.success) return;
        entry.catalog = parsed.data;
        notifyCatalogChanged(handle.connectionId, parsed.data);
      })
      .catch((error) => {
        if (!disposed) reportError("initial_get_catalog", error);
      })
      .finally(() => {
        resolveInitialCatalog();
      });

    return {
      dispose() {
        if (disposed) return;
        disposed = true;
        resolveInitialCatalog();
        entry.catalogSub.dispose();
        relaysByConnectionId.delete(handle.connectionId);
        // 清理已断线连接的工作区级归属，避免后续新连接启动 Worker 时被旧死归属阻塞；
        // 会话级 ownerBySessionKey 保持不动，确保已有会话绝不静默串流到其他在线客户端。
        for (const [wk, ownerConnId] of ownerByWorkspaceKey.entries()) {
          if (ownerConnId === handle.connectionId) {
            ownerByWorkspaceKey.delete(wk);
          }
        }
        for (const stream of Array.from(entry.activeStreams)) {
          stream.cleanup();
          stream.onEvent({
            requestId: stream.requestId,
            kind: "error",
            error: {
              code: LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE,
              message: "Client model relay disconnected",
              retryable: true,
            },
          });
        }
        entry.activeStreams.clear();
        notifyCatalogChanged(handle.connectionId, null);
      },
    };
  }

  function bindOwner(binding: {
    workspaceKey: string;
    sessionId?: string;
    transportConnectionId: string;
  }): void {
    // 会话级归属无条件落盘：即使连接在提交到 accepted 之间断线，也不得让已接受会话借用其他客户端。
    if (binding.sessionId) {
      ownerBySessionKey.set(
        sessionOwnerKey(binding.workspaceKey, binding.sessionId),
        binding.transportConnectionId,
      );
    }
    // 工作区默认归属仅绑定在线连接，避免已断线连接重新卡住后续工作区启动。
    if (relaysByConnectionId.has(binding.transportConnectionId)) {
      ownerByWorkspaceKey.set(binding.workspaceKey, binding.transportConnectionId);
    }
  }

  function unbindSession(workspaceKey: string, sessionId: string): void {
    ownerBySessionKey.delete(sessionOwnerKey(workspaceKey, sessionId));
  }

  function getWorkspaceOwner(workspaceKey: string): string | undefined {
    return ownerByWorkspaceKey.get(workspaceKey);
  }

  function streamModel(
    request: ModelRelayStreamRequest,
    onEvent: (event: ModelRelayStreamEvent) => void,
    route?: ClientModelRelayRoute,
  ): IDisposable {
    const relay = resolveRelay({
      workspaceKey: route?.workspaceKey ?? request.workspaceIdentity,
      sessionId: route?.sessionId ?? request.sessionId,
      transportConnectionId: route?.transportConnectionId,
    });
    if (!relay) {
      queueMicrotask(() => {
        onEvent({
          requestId: request.requestId,
          kind: "error",
          error: {
            code: LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE,
            message: "Client model relay unavailable",
            retryable: true,
          },
        });
      });
      return { dispose() {} };
    }

    let cleaned = false;
    let sub: IDisposable | undefined;
    const record: ActiveRelayStream = {
      requestId: request.requestId,
      onEvent,
      cleanup() {
        if (cleaned) return;
        cleaned = true;
        relay.activeStreams.delete(record);
        sub?.dispose();
      },
    };
    relay.activeStreams.add(record);
    sub = relay.handle.streamModel(request, (rawEvent) => {
      if (cleaned) return;
      const parsed = modelRelayStreamEventSchema.safeParse(rawEvent);
      if (!parsed.success) return;
      if (parsed.data.kind === "end" || parsed.data.kind === "error") {
        record.cleanup();
      }
      onEvent(parsed.data);
    });
    if (cleaned) {
      sub.dispose();
    }
    return {
      dispose: () => record.cleanup(),
    };
  }

  return {
    register,
    bindOwner,
    unbindSession,
    getWorkspaceOwner,
    resolveActiveCatalog,
    whenActiveCatalogReady,
    onDidChangeCatalog(listener) {
      listeners.add(listener);
      return {
        dispose() {
          listeners.delete(listener);
        },
      };
    },
    streamModel,
    dispose() {
      listeners.clear();
      ownerBySessionKey.clear();
      ownerByWorkspaceKey.clear();
      for (const relay of relaysByConnectionId.values()) {
        relay.catalogSub.dispose();
        for (const stream of Array.from(relay.activeStreams)) {
          stream.cleanup();
        }
        relay.activeStreams.clear();
      }
      relaysByConnectionId.clear();
    },
  };
}

const registryByAgentService = new WeakMap<ILingAgentService, ClientModelRelayRegistry>();

export function bindClientModelRelayRegistry(
  agentService: ILingAgentService,
  registry: ClientModelRelayRegistry,
): void {
  registryByAgentService.set(agentService, registry);
}

export function registerClientModelRelayForAgentService(
  agentService: ILingAgentService,
  handle: ClientModelRelayHandle,
): IDisposable {
  const registry = registryByAgentService.get(agentService);
  if (!registry) {
    throw new Error("ClientModelRelayRegistry is not bound to ILingAgentService");
  }
  return registry.register(handle);
}

/**
 * 在已有双向 WS SocketProtocol 上挂载反向 ChannelClient，对接客户端暴露的 clientModelRelay 通道。
 */
export function attachClientModelRelayFromProtocol(options: {
  protocol: IMessagePassingProtocol;
  connectionId: string;
  agentService: ILingAgentService;
}): IDisposable {
  const reverseClient = new ChannelClient(options.protocol);
  const channel = reverseClient.getChannel(CLIENT_MODEL_RELAY_CHANNEL_NAME);
  const registration = registerClientModelRelayForAgentService(options.agentService, {
    connectionId: options.connectionId,
    getCatalog: () => channel.call<ModelRelayCatalogSnapshot>("getCatalog"),
    onDidChangeCatalog: (listener) =>
      channel.listen<ModelRelayCatalogSnapshot>("onDidChangeCatalog")(listener),
    streamModel: (request, onEvent) =>
      channel.listen<ModelRelayStreamEvent>("streamModel", request)(onEvent),
  });
  return {
    dispose() {
      registration.dispose();
      reverseClient.dispose();
    },
  };
}
