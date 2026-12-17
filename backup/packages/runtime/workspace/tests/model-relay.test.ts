import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  buildModelRelayCatalogSnapshot,
  projectModelRelayCatalogSnapshot,
} from "@ling/provider";
import { NodeProviderRegistryRuntime, normalizeModelRelayError } from "@ling/provider-node";
import {
  LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE,
  MODEL_RELAY_PLACEHOLDER_BASE_URL,
  lingProtocolMethods,
  lingProtocolNotifications,
  type LingProtocolNotification,
  type ModelRelayCatalogSnapshot,
  type ModelRelayStreamRequest,
} from "@ling/shared";
import { createProtocolModelRelayBroker } from "../src/ling-protocol/model-relay-broker.js";
import type { LingProtocolAgentServerContext } from "../src/ling-protocol/server-types.js";

function sampleCatalog(revision = "client-relay:1"): ModelRelayCatalogSnapshot {
  return {
    revision,
    providers: [
      {
        id: "deepseek",
        name: "DeepSeek",
        enabled: true,
        apiType: "openai-chat-completions",
        models: [
          {
            id: "deepseek-chat",
            displayName: "DeepSeek Chat",
            contextWindow: 128_000,
            maxOutputTokens: 8_192,
            supportsImage: false,
            reasoningLevels: ["off"],
          },
        ],
      },
    ],
  };
}

describe("client model relay", () => {
  it("projects sanitized catalog onto placeholder baseUrl and never falls back to remote auth.json on disconnect", async () => {
    const dir = await mkdtemp(join(tmpdir(), "ling-model-relay-"));
    const agentDir = join(dir, "remote-agent");
    await mkdir(agentDir, { recursive: true });
    // 预置远端自有凭据，验证进入 client-relay 后断线绝不静默恢复远端配置。
    await writeFile(
      join(agentDir, "auth.json"),
      JSON.stringify({ groq: { type: "api_key", key: "remote-secret-key" } }),
    );
    await writeFile(
      join(agentDir, "models.json"),
      JSON.stringify({ providers: { groq: { baseUrl: "http://127.0.0.1:18493/v1" } } }),
    );
    const runtime = new NodeProviderRegistryRuntime({
      agentDir,
      personalFilePath: join(dir, "provider_config.json"),
      personalPollingIntervalMs: false,
    });
    try {
      await runtime.start();
      const catalog = sampleCatalog("client-relay:42");
      await runtime.setModelRelayCatalog(catalog);

      const provider = runtime.registryService.getProvider("deepseek");
      expect(provider).toBeDefined();
      expect(provider?.config.api.baseUrl).toBe(MODEL_RELAY_PLACEHOLDER_BASE_URL);
      expect(provider?.config.access.type).toBe("api-key");

      const model = runtime.registryService.getModel("deepseek", "deepseek-chat");
      expect(model?.config.properties.contextWindow).toBe(128_000);
      expect(model?.config.optionSpecs.maxOutputTokens.max).toBe(8_192);

      // 重新脱敏导出不得包含任何凭据或真实地址
      const exported = buildModelRelayCatalogSnapshot(runtime.registryService.getView());
      const serialized = JSON.stringify(exported);
      expect(serialized).not.toContain("apiKey");
      expect(serialized).not.toContain("Bearer");
      expect(serialized).not.toContain("remote-secret-key");
      expect(exported.providers[0]?.id).toBe("deepseek");

      const projected = projectModelRelayCatalogSnapshot(exported);
      expect(projected.lingBuiltinProviders.get("deepseek")?.api?.baseUrl).toBe(
        MODEL_RELAY_PLACEHOLDER_BASE_URL,
      );

      // 客户端断线（传 null）：必须保持空中继目录，绝不恢复远端 groq 配置。
      await runtime.setModelRelayCatalog(null);
      expect(runtime.isModelRelayMode()).toBe(true);
      expect(runtime.registryService.listProviders()).toHaveLength(0);
      expect(runtime.registryService.getProvider("groq")).toBeUndefined();

      // 同版本号（client-relay:1）但不同物理连接身份（conn-A vs conn-B）必须正确切换模型目录
      await runtime.setModelRelayCatalog({
        revision: "conn-A:client-relay:1",
        providers: [
          {
            id: "provider-a",
            name: "Provider A",
            enabled: true,
            apiType: "openai-chat-completions",
            models: [
              { id: "model-a", contextWindow: 64_000, maxOutputTokens: 4_096, supportsImage: false },
            ],
          },
        ],
      });
      expect(runtime.registryService.getModel("provider-a", "model-a")).toBeDefined();
      expect(runtime.registryService.getModel("provider-b", "model-b")).toBeUndefined();

      await runtime.setModelRelayCatalog({
        revision: "conn-B:client-relay:1",
        providers: [
          {
            id: "provider-b",
            name: "Provider B",
            enabled: true,
            apiType: "openai-chat-completions",
            models: [
              { id: "model-b", contextWindow: 64_000, maxOutputTokens: 4_096, supportsImage: false },
            ],
          },
        ],
      });
      expect(runtime.registryService.getModel("provider-b", "model-b")).toBeDefined();
      expect(runtime.registryService.getModel("provider-a", "model-a")).toBeUndefined();
    } finally {
      runtime.dispose();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("initialModelRelayMode starts without touching or creating remote auth.json", async () => {
    const dir = await mkdtemp(join(tmpdir(), "ling-model-relay-clean-"));
    const agentDir = join(dir, "empty-agent");
    const runtime = new NodeProviderRegistryRuntime({
      agentDir,
      personalFilePath: join(dir, "provider_config.json"),
      personalPollingIntervalMs: false,
      initialModelRelayMode: true,
    });
    try {
      await runtime.start();
      expect(runtime.isModelRelayMode()).toBe(true);
      expect(runtime.registryService.listProviders()).toHaveLength(0);
      await expect(access(join(agentDir, "auth.json"))).rejects.toThrow();
      await expect(access(join(agentDir, "models-store.json"))).rejects.toThrow();
    } finally {
      runtime.dispose();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("strictly sanitizes upstream error bodies while preserving statusCode and Retry-After", () => {
    const normalized401 = normalizeModelRelayError(
      new Error("Upstream secret leaked: sk-live-123456 invalid_api_key"),
      { statusCode: 401, headers: {} },
    );
    expect(normalized401.statusCode).toBe(401);
    expect(normalized401.retryable).toBe(false);
    expect(normalized401.message).toBe("Client model HTTP 401");
    expect(normalized401.message).not.toContain("sk-live");

    const normalized429 = normalizeModelRelayError(new Error("raw rate limit body"), {
      statusCode: 429,
      headers: { "retry-after": "12" },
    });
    expect(normalized429.statusCode).toBe(429);
    expect(normalized429.retryAfterMs).toBe(12_000);
    expect(normalized429.retryable).toBe(true);
    expect(normalized429.message).toBe("Client model HTTP 429");
  });

  it("streams events through protocol broker and aborts cleanly", async () => {
    const notifications: LingProtocolNotification[] = [];
    let startedRequest: ModelRelayStreamRequest | undefined;
    const context = {
      notify(notification: LingProtocolNotification) {
        notifications.push(notification);
      },
      requestClient: vi.fn(async (method, params) => {
        expect(method).toBe(lingProtocolMethods.interactionModelStreamStart);
        startedRequest = params as ModelRelayStreamRequest;
        return { accepted: true as const };
      }),
    } as unknown as LingProtocolAgentServerContext;

    const broker = createProtocolModelRelayBroker(context);
    const received: unknown[] = [];

    const streamPromise = (async () => {
      for await (const event of broker.stream({
        providerId: "deepseek",
        modelId: "deepseek-chat",
        context: { messages: [{ role: "user", content: "hi" }] },
      })) {
        received.push(event);
      }
    })();

    await vi.waitFor(() => expect(startedRequest).toBeDefined());
    const requestId = startedRequest!.requestId;

    broker.handleStreamEvent({
      requestId,
      kind: "event",
      event: { type: "text_delta", delta: "hello" },
    });
    broker.handleStreamEvent({
      requestId,
      kind: "end",
    });

    await streamPromise;
    expect(received).toEqual([{ type: "text_delta", delta: "hello" }]);
    expect(notifications).toHaveLength(0);
  });

  it("fails with local_model_relay_unavailable on disconnect and notifies abort on cancel", async () => {
    const notifications: LingProtocolNotification[] = [];
    let startedRequest: ModelRelayStreamRequest | undefined;
    const context = {
      notify(notification: LingProtocolNotification) {
        notifications.push(notification);
      },
      requestClient: vi.fn(async (_method, params) => {
        startedRequest = params as ModelRelayStreamRequest;
        return { accepted: true as const };
      }),
    } as unknown as LingProtocolAgentServerContext;

    const broker = createProtocolModelRelayBroker(context);
    const controller = new AbortController();

    const iter = broker.stream(
      {
        providerId: "deepseek",
        modelId: "deepseek-chat",
        context: { messages: [] },
      },
      controller.signal,
    )[Symbol.asyncIterator]();

    const nextPromise = iter.next();
    await vi.waitFor(() => expect(startedRequest).toBeDefined());
    broker.disconnectAll(new Error("ws closed"));

    await expect(nextPromise).rejects.toMatchObject({
      code: LOCAL_MODEL_RELAY_UNAVAILABLE_ERROR_CODE,
      retryable: true,
    });

    // 再测主动取消
    startedRequest = undefined;
    const cancelController = new AbortController();
    const cancelIter = broker.stream(
      {
        providerId: "deepseek",
        modelId: "deepseek-chat",
        context: { messages: [] },
      },
      cancelController.signal,
    )[Symbol.asyncIterator]();
    const cancelNext = cancelIter.next();
    await vi.waitFor(() => expect(startedRequest).toBeDefined());
    cancelController.abort(new Error("user cancelled"));
    await expect(cancelNext).rejects.toThrow("user cancelled");
    expect(notifications.some((n) => n.method === lingProtocolNotifications.modelStreamAbort)).toBe(
      true,
    );
  });
});
