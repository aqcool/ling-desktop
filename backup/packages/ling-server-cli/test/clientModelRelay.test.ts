import { createConnection } from "node:net";
import { describe, expect, it, vi } from "vitest";
import {
  ChannelClient,
  ChannelServer,
  Emitter,
  SocketProtocol,
  VSBuffer,
  type Event,
  type IServerChannel,
  type ISocket,
} from "@ling/rpc";
import { WebSocket } from "ws";
import {
  CLIENT_MODEL_RELAY_CHANNEL_NAME,
  LING_CLIENT_CAPABILITY_MODEL_RELAY,
  LING_RPC_CLIENT_CAPABILITIES_HEADER,
  LING_RPC_HOST_CAPABILITY_HEADER,
  LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE,
  type ModelRelayCatalogSnapshot,
  type ModelRelayStreamEvent,
  type ModelRelayStreamRequest,
} from "@ling/shared";
import {
  bindClientModelRelayRegistry,
  createClientModelRelayRegistry,
} from "../../services/src/ling-agent/clientModelRelayRegistry.js";
import {
  createLingAgentConnectionScope,
  readTrustedLingAgentTransportConnectionId,
  readTrustedLingAgentV4Connection,
} from "../../services/src/ling-agent/lingAgentConnectionScope.js";
import { createCoreHttpServer } from "../src/server-core/http.js";
import {
  ILingAgentService,
  ServiceCollection,
  type ILingAgentService as LingAgentServiceType,
} from "@ling/services";

function catalog(revision: string, providerId = "deepseek"): ModelRelayCatalogSnapshot {
  return {
    revision,
    providers: [
      {
        id: providerId,
        name: providerId,
        enabled: true,
        apiType: "openai-chat-completions",
        models: [
          {
            id: `${providerId}-chat`,
            contextWindow: 128_000,
            maxOutputTokens: 4096,
            supportsImage: false,
          },
        ],
      },
    ],
  };
}

function wrapWs(ws: WebSocket): ISocket {
  const onData = new Emitter<VSBuffer>();
  const onClose = new Emitter<void>();
  ws.on("message", (raw) =>
    onData.fire(VSBuffer.wrap(Buffer.isBuffer(raw) ? raw : Buffer.from(raw as ArrayBuffer))),
  );
  ws.on("close", () => onClose.fire());
  ws.on("error", () => onClose.fire());
  return {
    onData: onData.event,
    onClose: onClose.event,
    onEnd: onClose.event,
    write(buffer) {
      if (ws.readyState === ws.OPEN) ws.send(buffer.buffer);
    },
    end() {
      ws.close();
    },
    drain() {
      return Promise.resolve();
    },
    dispose() {
      ws.close();
    },
  };
}

describe("clientModelRelayRegistry & Duplex WS handshake", () => {
  it("delivers reverse ChannelServer Initialize over Duplex CONNECTING socket via deferInit + ready()", async () => {
    const registry = createClientModelRelayRegistry();
    const fakeAgent = {} as LingAgentServiceType;
    bindClientModelRelayRegistry(fakeAgent, registry);
    const services = new ServiceCollection().register(ILingAgentService, fakeAgent);
    const http = await createCoreHttpServer(services, { serverId: "test-server" });

    let getCatalogCalls = 0;
    const relayChannel: IServerChannel<string> = {
      async call<T>(_ctx: string, command: string): Promise<T> {
        if (command === "getCatalog") {
          getCatalogCalls += 1;
          return catalog("client-relay:duplex-1") as T;
        }
        throw new Error(`Unexpected command: ${command}`);
      },
      listen<T>(_ctx: string, event: string): Event<T> {
        if (event === "onDidChangeCatalog") {
          const emitter = new Emitter<ModelRelayCatalogSnapshot>();
          return emitter.event as unknown as Event<T>;
        }
        throw new Error(`Unexpected event: ${event}`);
      },
    };

    try {
      const capRes = await fetch(`http://${http.host}:${http.port}/api/rpc-host-capability`, {
        method: "POST",
      });
      const { capability } = (await capRes.json()) as { capability: string };

      // 模拟 Duplex 隧道：在 WebSocket 尚处于 CONNECTING 状态时即构造反向 ChannelServer（deferInit=true）
      const duplex = createConnection({ host: http.host, port: http.port });
      const ws = new WebSocket(`ws://${http.host}:${http.port}/ws/host`, {
        headers: {
          [LING_RPC_HOST_CAPABILITY_HEADER]: capability,
          [LING_RPC_CLIENT_CAPABILITIES_HEADER]: LING_CLIENT_CAPABILITY_MODEL_RELAY,
        },
        createConnection: () => duplex,
      });

      expect(ws.readyState).toBe(WebSocket.CONNECTING);
      const protocol = new SocketProtocol(wrapWs(ws));
      const client = new ChannelClient(protocol);
      const reverseServer = new ChannelServer(protocol, "client", 1000, true);
      reverseServer.registerChannel(CLIENT_MODEL_RELAY_CHANNEL_NAME, relayChannel);
      ws.once("open", () => reverseServer.ready());

      await new Promise<void>((resolve, reject) => {
        ws.once("open", () => resolve());
        ws.once("error", reject);
      });

      let registeredConnectionId: string | undefined;
      const catalogSub = registry.onDidChangeCatalog((event) => {
        if (event.catalog) registeredConnectionId = event.connectionId;
      });
      await vi.waitFor(() => expect(registeredConnectionId).toBeDefined());
      const resolved = await registry.whenActiveCatalogReady({
        transportConnectionId: registeredConnectionId,
      });
      expect(getCatalogCalls).toBe(1);
      expect(resolved?.catalog.revision).toBe("client-relay:duplex-1");
      catalogSub.dispose();

      reverseServer.dispose();
      client.dispose();
      protocol.dispose();
      ws.close();
    } finally {
      registry.dispose();
      await http.close();
    }
  });

  it("isolates multiple clients by bound connectionId and never leaks requests across clients", async () => {
    const registry = createClientModelRelayRegistry();
    const callsA: string[] = [];
    const callsB: string[] = [];

    const regA = registry.register({
      connectionId: "conn-A",
      getCatalog: async () => catalog("rev-A", "provider-a"),
      onDidChangeCatalog: () => ({ dispose() {} }),
      streamModel(req, onEvent) {
        callsA.push(req.requestId);
        queueMicrotask(() => {
          onEvent({ requestId: req.requestId, kind: "end" });
        });
        return { dispose() {} };
      },
    });
    const regB = registry.register({
      connectionId: "conn-B",
      getCatalog: async () => catalog("rev-B", "provider-b"),
      onDidChangeCatalog: () => ({ dispose() {} }),
      streamModel(req, onEvent) {
        callsB.push(req.requestId);
        queueMicrotask(() => {
          onEvent({ requestId: req.requestId, kind: "end" });
        });
        return { dispose() {} };
      },
    });

    await registry.whenActiveCatalogReady({ transportConnectionId: "conn-A" });
    registry.bindOwner({
      workspaceKey: "ws-1",
      sessionId: "sess-A",
      transportConnectionId: "conn-A",
    });

    const reqBase = (requestId: string): ModelRelayStreamRequest => ({
      requestId,
      sessionId: "sess-A",
      providerId: "provider-a",
      modelId: "provider-a-chat",
      context: { messages: [] },
    });

    // 即使 B 也已连接，sess-A 的请求必须仍落在 A
    await new Promise<void>((resolve) => {
      registry.streamModel(
        reqBase("req-1"),
        (event) => {
          if (event.kind === "end") resolve();
        },
        { workspaceKey: "ws-1", sessionId: "sess-A" },
      );
    });
    expect(callsA).toEqual(["req-1"]);
    expect(callsB).toEqual([]);

    // A 断开而 B 仍在线时，sess-A 必须返回不可用错误，绝不能串到 B
    regA.dispose();
    const offlineEvent = await new Promise<ModelRelayStreamEvent>((resolve) => {
      registry.streamModel(reqBase("req-2"), resolve, {
        workspaceKey: "ws-1",
        sessionId: "sess-A",
      });
    });
    expect(offlineEvent.kind).toBe("error");
    if (offlineEvent.kind === "error") {
      expect(offlineEvent.error.code).toBe(LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE);
    }
    expect(callsB).toEqual([]);

    regB.dispose();
    registry.dispose();
  });

  it("releases stream subscriptions cleanly on normal end without leaking across repeated calls", async () => {
    const registry = createClientModelRelayRegistry();
    let activeSubscriptions = 0;
    const reg = registry.register({
      connectionId: "conn-leak",
      getCatalog: async () => catalog("rev-1"),
      onDidChangeCatalog: () => ({ dispose() {} }),
      streamModel(req, onEvent) {
        activeSubscriptions += 1;
        let disposed = false;
        queueMicrotask(() => {
          if (!disposed) onEvent({ requestId: req.requestId, kind: "end" });
        });
        return {
          dispose() {
            if (disposed) return;
            disposed = true;
            activeSubscriptions -= 1;
          },
        };
      },
    });

    for (let i = 0; i < 10; i++) {
      await new Promise<void>((resolve) => {
        registry.streamModel(
          {
            requestId: `req-${i}`,
            providerId: "deepseek",
            modelId: "deepseek-chat",
            context: { messages: [] },
          },
          (event) => {
            if (event.kind === "end") resolve();
          },
          { transportConnectionId: "conn-leak" },
        );
      });
    }

    expect(activeSubscriptions).toBe(0);
    reg.dispose();
    registry.dispose();
  });

  it("prevents a late initial getCatalog() response from overwriting a newer live catalog update", async () => {
    const registry = createClientModelRelayRegistry();
    let resolveInitial!: (value: ModelRelayCatalogSnapshot) => void;
    const initialPromise = new Promise<ModelRelayCatalogSnapshot>((resolve) => {
      resolveInitial = resolve;
    });
    let emitLiveUpdate!: (value: ModelRelayCatalogSnapshot) => void;

    const reg = registry.register({
      connectionId: "conn-race",
      getCatalog: () => initialPromise,
      onDidChangeCatalog(listener) {
        emitLiveUpdate = listener;
        return { dispose() {} };
      },
      streamModel: () => ({ dispose() {} }),
    });

    // 热更新 v2 先到达，初始快照 v1 后返回
    emitLiveUpdate(catalog("rev-v2"));
    resolveInitial(catalog("rev-v1"));
    await vi.waitFor(() =>
      expect(
        registry.resolveActiveCatalog({ transportConnectionId: "conn-race" })?.catalog.revision,
      ).toBe("rev-v2"),
    );
    // 再等一个微任务确认没有被 v1 覆盖
    await Promise.resolve();
    expect(
      registry.resolveActiveCatalog({ transportConnectionId: "conn-race" })?.catalog.revision,
    ).toBe("rev-v2");

    reg.dispose();
    registry.dispose();
  });

  it("keeps resolveActiveCatalog, whenActiveCatalogReady, and streamModel 100% consistent across dual-client and dead-owner scenarios", async () => {
    const registry = createClientModelRelayRegistry();
    const callsB: string[] = [];

    const regA = registry.register({
      connectionId: "conn-A",
      getCatalog: async () => catalog("rev-A", "provider-a"),
      onDidChangeCatalog: () => ({ dispose() {} }),
      streamModel: () => ({ dispose() {} }),
    });
    const regB = registry.register({
      connectionId: "conn-B",
      getCatalog: async () => catalog("rev-B", "provider-b"),
      onDidChangeCatalog: () => ({ dispose() {} }),
      streamModel(req, onEvent) {
        callsB.push(req.requestId);
        queueMicrotask(() => onEvent({ requestId: req.requestId, kind: "end" }));
        return { dispose() {} };
      },
    });

    await registry.whenActiveCatalogReady({ transportConnectionId: "conn-A" });
    await registry.whenActiveCatalogReady({ transportConnectionId: "conn-B" });

    // 场景 1：双客户端、无归属、指定 B → 三个接口全部命中 B
    const routeB = { workspaceKey: "ws-dual", transportConnectionId: "conn-B" };
    expect(registry.resolveActiveCatalog(routeB)?.connectionId).toBe("conn-B");
    expect((await registry.whenActiveCatalogReady(routeB))?.connectionId).toBe("conn-B");
    await new Promise<void>((resolve) => {
      registry.streamModel(
        {
          requestId: "req-b",
          providerId: "provider-b",
          modelId: "provider-b-chat",
          context: { messages: [] },
        },
        (e) => {
          if (e.kind === "end") resolve();
        },
        routeB,
      );
    });
    expect(callsB).toEqual(["req-b"]);

    // 场景 2：A 成为归属后断线、再指定 B → 三个接口全部返回空/失败，绝不串到 B
    registry.bindOwner({
      workspaceKey: "ws-dual",
      sessionId: "sess-A",
      transportConnectionId: "conn-A",
    });
    regA.dispose();

    // A 断线后仅剩 B 一个在线客户端时，不带 sessionId 且不带 transportConnectionId 的请求
    // 绝不能靠“仅剩 1 个连接”猜测并路由到 B。
    expect(registry.resolveActiveCatalog({ workspaceKey: "ws-dual" })).toBeNull();
    const unownedEvent = await new Promise<ModelRelayStreamEvent>((resolve) => {
      registry.streamModel(
        {
          requestId: "req-unowned",
          providerId: "provider-a",
          modelId: "provider-a-chat",
          context: { messages: [] },
        },
        resolve,
        { workspaceKey: "ws-dual" },
      );
    });
    expect(unownedEvent.kind).toBe("error");
    if (unownedEvent.kind === "error") {
      expect(unownedEvent.error.code).toBe(LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE);
    }

    const routeDeadOwner = {
      workspaceKey: "ws-dual",
      sessionId: "sess-A",
      transportConnectionId: "conn-B",
    };
    expect(registry.resolveActiveCatalog(routeDeadOwner)).toBeNull();
    expect(await registry.whenActiveCatalogReady(routeDeadOwner)).toBeNull();
    const errEvent = await new Promise<ModelRelayStreamEvent>((resolve) => {
      registry.streamModel(
        {
          requestId: "req-dead",
          sessionId: "sess-A",
          providerId: "provider-a",
          modelId: "provider-a-chat",
          context: { messages: [] },
        },
        resolve,
        routeDeadOwner,
      );
    });
    expect(errEvent.kind).toBe("error");
    if (errEvent.kind === "error") {
      expect(errEvent.error.code).toBe(LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE);
    }

    // A 断线后，workspace 级归属已释放，新连接 B 可通过 workspace 级启动检查（不死锁），
    // 同时已有会话 sess-A 仍保持防串流保护（不落到 B）。
    expect(
      (
        await registry.whenActiveCatalogReady({
          workspaceKey: "ws-dual",
          transportConnectionId: "conn-B",
        })
      )?.connectionId,
    ).toBe("conn-B");

    regB.dispose();
    registry.dispose();
  });

  it("preserves physical WS transportConnectionId across two-layer Desktop Host -> Server connection scopes", async () => {
    let capturedParams: unknown;
    const base = {
      sendConversationCommandV4: vi.fn(async (params: unknown) => {
        capturedParams = params;
        return { commandId: "cmd-1", status: "accepted", sessionId: "sess-1" };
      }),
    } as unknown as LingAgentServiceType;

    // 外层：Server 物理 WS 连接（trusted-host-relay）
    const serverScope = createLingAgentConnectionScope(base, {
      connectionId: "server-core-ws-physical",
      clientMode: "desktop-continuous",
      role: "trusted-host-relay",
    });
    // 内层：Desktop Host 转发给 Server 的下游窗口连接
    const desktopAttachmentScope = createLingAgentConnectionScope(serverScope.service, {
      connectionId: "desktop-window-attachment-1",
      clientMode: "desktop-continuous",
      role: "trusted-host-relay",
    });

    await desktopAttachmentScope.service.sendConversationCommandV4({
      workspacePath: "/work",
      envelope: {
        commandId: "cmd-1",
        clientId: "client-1",
        sessionId: "sess-1",
        type: "sendText",
        payload: { text: "hi" },
      },
    } as never);

    const trusted = readTrustedLingAgentV4Connection(capturedParams);
    // 下游订阅 connectionId 保留命名空间隔离，而物理传输身份始终精确等于外层 WS connectionId
    expect(trusted?.connectionId).not.toBe("server-core-ws-physical");
    expect(readTrustedLingAgentTransportConnectionId(capturedParams)).toBe(
      "server-core-ws-physical",
    );

    await desktopAttachmentScope.dispose();
    await serverScope.dispose();
  });

  it("retains session ownership if client disconnects before accepted ACK and cleans up on unbindSession", async () => {
    const registry = createClientModelRelayRegistry();
    const callsA: string[] = [];
    const regA = registry.register({
      connectionId: "conn-A",
      getCatalog: async () => catalog("rev-A", "provider-a"),
      onDidChangeCatalog: () => ({ dispose() {} }),
      streamModel(req, onEvent) {
        callsA.push(req.requestId);
        queueMicrotask(() => onEvent({ requestId: req.requestId, kind: "end" }));
        return { dispose() {} };
      },
    });
    const regB = registry.register({
      connectionId: "conn-B",
      getCatalog: async () => catalog("rev-B", "provider-b"),
      onDidChangeCatalog: () => ({ dispose() {} }),
      streamModel: () => ({ dispose() {} }),
    });

    await registry.whenActiveCatalogReady({ transportConnectionId: "conn-A" });
    registry.bindOwner({
      workspaceKey: "ws-gap",
      sessionId: "sess-1",
      transportConnectionId: "conn-A",
    });

    // B 在提交命令后、收到 accepted 前断线
    regB.dispose();
    registry.bindOwner({
      workspaceKey: "ws-gap",
      sessionId: "sess-1",
      transportConnectionId: "conn-B",
    });

    // 已接受的 sess-1 必须绑定到断线的 B（返回不可用），绝不能借用旧归属 A
    const errEvent = await new Promise<ModelRelayStreamEvent>((resolve) => {
      registry.streamModel(
        {
          requestId: "req-gap",
          sessionId: "sess-1",
          providerId: "provider-b",
          modelId: "provider-b-chat",
          context: { messages: [] },
        },
        resolve,
        { workspaceKey: "ws-gap", sessionId: "sess-1" },
      );
    });
    expect(errEvent.kind).toBe("error");
    if (errEvent.kind === "error") {
      expect(errEvent.error.code).toBe(LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE);
    }
    expect(callsA).toEqual([]);
    // 工作区默认归属仍指向在线的 A（不被已断线的 B 污染）
    expect(registry.getWorkspaceOwner("ws-gap")).toBe("conn-A");

    // 会话删除后释放会话级归属映射
    registry.unbindSession("ws-gap", "sess-1");
    expect(registry.resolveActiveCatalog({ workspaceKey: "ws-gap", sessionId: "sess-1" })?.connectionId).toBe(
      "conn-A",
    );

    regA.dispose();
    registry.dispose();
  });
});
