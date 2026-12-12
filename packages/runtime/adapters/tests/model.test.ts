import { describe, expect, it, vi } from "vitest";
import {
  ModelErrorCode,
  ModelFailureReason,
  ModelProtocolError,
  createModelId,
  createModelProviderId,
  runWithModelInvocationContext,
  type ModelEvent,
  type ModelProperties,
} from "@ling/contracts";
import {
  createModel as createRawModel,
  type ModelExecutionRequest,
  type ModelExecutor,
} from "../src/model/model.js";
import {
  TestPiModelAdapter as PiModelAdapter,
  TestProviderConfigFixture,
} from "./test-provider-config.js";
import { piReply } from "./pi-wire.js";
import { createTestInputFormat } from "./test-model-format.js";

const properties: ModelProperties = {
  requiresMfjsToolSchema: false,
  contextWindow: 128_000,
  inputFormat: {
    supportsText: true,
    supportsImage: true,
    supportsVideo: false,
    supportsAudio: false,
    supportsPdf: false,
  },
  outputFormat: { supportsText: true },
  supportsMidConversationSystem: false,
  supportsNativeWebSearch: false,
  supportsJsonSchemaOutput: true,
  supportsToolCall: true,
};

function createExecutor() {
  const requests: ModelExecutionRequest[] = [];
  const generateText = vi.fn(async (request: ModelExecutionRequest) => {
    requests.push(request);
    return {
      finishReason: "stop",
      providerId: createModelProviderId("test"),
      modelId: createModelId("model-a"),
      text: "done",
      usage: {},
    };
  });
  const executor: ModelExecutor = {
    generateText,
    async *streamText(): AsyncIterable<ModelEvent> {
      yield { type: "start" };
      yield { type: "finish", finishReason: "stop", usage: {} };
    },
  };
  return { executor, generateText, requests };
}

/** 测试夹具必须显式绑定执行预算，不能借已删除的 Option Spec default 偷渡请求值。 */
function createModel(input: Parameters<typeof createRawModel>[0]) {
  const reasoningLevel = input.optionSpecs.reasoningLevel ?? {
    values: ["disabled"],
  };
  return createRawModel({
    ...input,
    optionSpecs: {
      ...input.optionSpecs,
      reasoningLevel,
    },
    options: input.options ?? {
      maxOutputTokens: Math.min(8_000, input.optionSpecs.maxOutputTokens.max),
      reasoningLevel: reasoningLevel.values.at(-1) ?? "disabled",
    },
  });
}

describe("Model", () => {
  it("applies bound and request options without mutation", async () => {
    const { executor, requests } = createExecutor();
    const base = createModel({
      executor,
      modelId: "model-a",
      optionSpecs: {
        maxOutputTokens: { max: 128_000 },
        reasoningLevel: {
          values: ["low", "medium", "high"],
        },
      },
      properties,
      providerId: "test",
    });

    const bound = base.bind({ maxOutputTokens: 16_000, reasoningLevel: "high" });
    await bound.generateText({
      messages: [{ role: "user", content: "hello" }],
      options: { maxOutputTokens: 4_000, reasoningLevel: "low" },
    });

    expect(base.options).toEqual({ maxOutputTokens: 8_000, reasoningLevel: "high" });
    expect(bound.options).toEqual({ maxOutputTokens: 16_000, reasoningLevel: "high" });
    expect(requests[0]?.options).toEqual({
      maxOutputTokens: 4_000,
      reasoningLevel: "low",
    });
  });

  it("rejects a request without an explicit max output budget", async () => {
    const { executor } = createExecutor();
    const model = createRawModel({
      executor,
      modelId: "model-a",
      optionSpecs: {
        maxOutputTokens: { max: 16_000 },
        reasoningLevel: { values: ["disabled"] },
      },
      properties,
      providerId: "test",
    });

    await expect(
      model.generateText({ messages: [{ role: "user", content: "hello" }] }),
    ).rejects.toMatchObject({ code: ModelErrorCode.InvalidModelRequest });
  });

  it("validates option enum and limit constraints at bind and request boundaries", async () => {
    const { executor } = createExecutor();
    const model = createModel({
      executor,
      modelId: "model-a",
      optionSpecs: {
        maxOutputTokens: { max: 16_000 },
        reasoningLevel: { values: ["low", "high"] },
      },
      properties,
      providerId: "test",
    });

    expect(() => model.bind({ reasoningLevel: "unsupported" })).toThrowError(ModelProtocolError);
    await expect(
      model.generateText({
        messages: [{ role: "user", content: "hello" }],
        options: { maxOutputTokens: 4_000 },
      }),
    ).resolves.toMatchObject({ text: "done" });
    for (const maxOutputTokens of [0, -1, 1.5]) {
      await expect(
        model.generateText({
          messages: [{ role: "user", content: "hello" }],
          options: { maxOutputTokens },
        }),
      ).rejects.toMatchObject({
        code: ModelErrorCode.InvalidModelRequest,
        context: {
          reason: ModelFailureReason.InvalidRequest,
          retryable: false,
          source: "runtime",
        },
      });
    }
    await expect(
      model.generateText({
        messages: [{ role: "user", content: "hello" }],
        options: { maxOutputTokens: 32_000 },
      }),
    ).rejects.toMatchObject({
      code: ModelErrorCode.InvalidModelRequest,
      context: {
        reason: ModelFailureReason.InvalidRequest,
        retryable: false,
        source: "runtime",
      },
    });
  });

  it("validates request features against model properties before execution", async () => {
    const { executor, generateText } = createExecutor();
    const model = createModel({
      executor,
      modelId: "model-a",
      optionSpecs: {
        maxOutputTokens: { max: 8_000 },
      },
      properties: {
        ...properties,
        inputFormat: {
          ...properties.inputFormat,
          supportsImage: false,
          supportsVideo: false,
        },
        supportsJsonSchemaOutput: false,
        supportsToolCall: false,
      },
      providerId: "test",
    });

    await expect(
      model.generateText({
        messages: [{ role: "user", content: "hello" }],
        tools: [{ name: "Read", inputSchema: { type: "object" } }],
      }),
    ).rejects.toMatchObject({
      code: ModelErrorCode.InvalidModelRequest,
      context: {
        reason: ModelFailureReason.InvalidRequest,
        retryable: false,
        source: "runtime",
      },
    });
    await expect(
      model.generateText({
        messages: [{ role: "user", content: "hello" }],
        responseJsonSchema: { type: "object" },
      }),
    ).rejects.toMatchObject({
      code: ModelErrorCode.InvalidModelRequest,
      context: {
        reason: ModelFailureReason.InvalidRequest,
        retryable: false,
        source: "runtime",
      },
    });
    await expect(
      model.generateText({
        messages: [
          {
            role: "user",
            content: [
              { type: "image", dataUrl: "data:image/png;base64,AA==", mediaType: "image/png" },
            ],
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: ModelErrorCode.InvalidModelRequest,
      context: {
        reason: ModelFailureReason.InvalidRequest,
        retryable: false,
        source: "runtime",
      },
    });
    await expect(
      model.generateText({
        messages: [
          {
            role: "user",
            content: [
              {
                type: "file",
                dataUrl: "data:video/mp4;base64,AA==",
                mediaType: "video/mp4",
              },
            ],
          },
        ],
      }),
    ).rejects.toMatchObject({
      code: ModelErrorCode.InvalidModelRequest,
      context: {
        reason: ModelFailureReason.InvalidRequest,
        retryable: false,
        source: "runtime",
      },
    });
    expect(generateText).not.toHaveBeenCalled();
  });

  it("allows media input when the model properties explicitly support it", async () => {
    const { executor, generateText } = createExecutor();
    const model = createModel({
      executor,
      modelId: "model-a",
      optionSpecs: {
        maxOutputTokens: { max: 8_000 },
      },
      properties: {
        ...properties,
        inputFormat: createTestInputFormat(),
      },
      providerId: "test",
    });

    await model.generateText({
      messages: [
        {
          role: "user",
          content: [
            { type: "image", dataUrl: "data:image/png;base64,AA==", mediaType: "image/png" },
            {
              type: "file",
              dataUrl: "data:application/pdf;base64,AA==",
              mediaType: "application/pdf",
            },
          ],
        },
      ],
    });

    expect(generateText).toHaveBeenCalledOnce();
  });

  it("binds Provider headers without exposing them on Model", async () => {
    const receivedHeaders: unknown[] = [];

    const adapter = new PiModelAdapter({
      registry: new TestProviderConfigFixture({
        providers: {
          test: {
            kind: "custom",
            headers: { "x-provider": "yes", "x-shared": "provider" },
          },
        },
      }),
      transport: captureHeaders(receivedHeaders),
    });
    const model = adapter.createModel({
      providerId: "test" as never,
      modelId: "model-a" as never,
      optionSpecs: {
        maxOutputTokens: { max: 8_000 },
      },
      properties,
    });

    await model.generateText({ messages: [{ role: "user", content: "hello" }] });

    expect(receivedHeaders[0]).toMatchObject({
      "x-provider": "yes",
      "x-shared": "provider",
    });
    expect(model).not.toHaveProperty("headers");
  });

  it("forwards the Model-bound static account access to each account-auth attempt", async () => {
    const requestAuth = {
      apiKey: "attempt-key",
      headers: { "x-attempt": "attempt-header" },
    };
    const refresh = vi.fn(async () => ({ headersApplied: true, requestAuth }));
    const receivedHeaders: unknown[] = [];

    const registry = new TestProviderConfigFixture({
      providers: {
        account: {
          kind: "custom",
        },
      },
    });
    const adapter = new PiModelAdapter({
      registry,
      transport: captureHeaders(receivedHeaders),
    });
    const model = adapter.createModel({
      accountMode: "individual-coding-plan",
      providerId: "account" as never,
      modelId: "model-a" as never,
      optionSpecs: {
        maxOutputTokens: { max: 8_000 },
      },
      properties,
    });

    await runWithModelInvocationContext({ refreshRuntimeHeadersBeforeAttempt: refresh }, () =>
      model.generateText({ messages: [{ role: "user", content: "hello" }] }),
    );

    expect(refresh).toHaveBeenCalledWith(
      expect.objectContaining({
        accountAccess: {
          type: "zhipu-account",
          accountType: "zai",
          mode: "individual-coding-plan",
        },
        attempt: 1,
        providerId: "account",
        modelId: "model-a",
      }),
    );
    expect(receivedHeaders[0]).toMatchObject({
      "x-attempt": "attempt-header",
    });
  });

  it("does not refresh account runtime headers for a model without account access", async () => {
    const refresh = vi.fn(async () => ({
      headersApplied: false,
      requestAuth: { headers: { "x-account": "unexpected" } },
    }));
    const receivedHeaders: unknown[] = [];

    const adapter = new PiModelAdapter({
      registry: new TestProviderConfigFixture({
        providers: {
          personal: {
            kind: "custom",
            headers: { authorization: "Bearer personal-key" },
          },
        },
      }),
      transport: captureHeaders(receivedHeaders),
    });
    const model = adapter.createModel({
      providerId: "personal" as never,
      modelId: "model-a" as never,
      optionSpecs: {
        maxOutputTokens: { max: 8_000 },
      },
      properties,
    });

    await runWithModelInvocationContext({ refreshRuntimeHeadersBeforeAttempt: refresh }, () =>
      model.generateText({ messages: [{ role: "user", content: "hello" }] }),
    );

    expect(refresh).not.toHaveBeenCalled();
    expect(receivedHeaders[0]).toMatchObject({ authorization: "Bearer personal-key" });
  });

  it("resolves Model-bound request auth before every request without exposing it on ModelRequest", async () => {
    const resolve = vi
      .fn()
      .mockResolvedValueOnce({ headers: { authorization: "Bearer first" } })
      .mockResolvedValueOnce({ headers: { authorization: "Bearer second" } });
    const receivedHeaders: unknown[] = [];

    const adapter = new PiModelAdapter({
      registry: new TestProviderConfigFixture({
        providers: {
          request: {
            kind: "custom",
            headers: { "x-static": "yes" },
          },
        },
      }),
      transport: captureHeaders(receivedHeaders),
    });
    const model = adapter.createModel({
      providerId: "request" as never,
      modelId: "model-a" as never,
      optionSpecs: {
        maxOutputTokens: { max: 8_000 },
      },
      properties,
      accountMode: "highspeed",
      requestDependencies: { requestAuth: { source: { resolve } } },
    });
    const request = { messages: [{ role: "user" as const, content: "hello" }] };

    await model.generateText(request);
    await model.generateText(request);

    expect(resolve).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        attempt: 1,
        providerId: "request",
        modelId: "model-a",
      }),
    );
    expect(resolve).toHaveBeenCalledTimes(2);
    expect(receivedHeaders).toEqual([
      expect.objectContaining({ authorization: "Bearer first", "x-static": "yes" }),
      expect.objectContaining({ authorization: "Bearer second", "x-static": "yes" }),
    ]);
    expect(request).not.toHaveProperty("requestAuth");
  });

  it("resolves Model-bound request auth for streamed requests", async () => {
    const resolve = vi.fn().mockResolvedValue({
      headers: { authorization: "Bearer streamed" },
    });
    const receivedHeaders: unknown[] = [];

    const adapter = new PiModelAdapter({
      registry: new TestProviderConfigFixture({
        providers: {
          request: {
            kind: "custom",
            headers: { "x-static": "yes" },
          },
        },
      }),
      transport: captureHeaders(receivedHeaders),
    });
    const model = adapter.createModel({
      providerId: "request" as never,
      modelId: "model-a" as never,
      optionSpecs: {
        maxOutputTokens: { max: 8_000 },
      },
      properties,
      accountMode: "highspeed",
      requestDependencies: { requestAuth: { source: { resolve } } },
    });

    const events: ModelEvent[] = [];
    for await (const event of model.streamText({
      messages: [{ role: "user", content: "hello" }],
    })) {
      events.push(event);
    }

    expect(resolve).toHaveBeenCalledWith(
      expect.objectContaining({
        attempt: 1,
        providerId: "request",
        modelId: "model-a",
      }),
    );
    expect(receivedHeaders).toEqual([
      expect.objectContaining({ authorization: "Bearer streamed", "x-static": "yes" }),
    ]);
    expect(events.at(-1)).toMatchObject({ type: "finish", finishReason: "stop" });
  });

  it("fails with a typed error before network when required request auth is unavailable", async () => {
    const transport = vi.fn();
    const adapter = new PiModelAdapter({
      registry: new TestProviderConfigFixture({
        providers: {
          request: {
            kind: "custom",
          },
        },
      }),
      transport,
    });
    const model = adapter.createModel({
      providerId: "request" as never,
      modelId: "model-a" as never,
      optionSpecs: {
        maxOutputTokens: { max: 8_000 },
      },
      properties,
      accountMode: "highspeed",
      requestDependencies: { requestAuth: {} },
    });

    await expect(
      model.generateText({ messages: [{ role: "user", content: "hello" }] }),
    ).rejects.toMatchObject({ code: ModelErrorCode.ModelRequestAuthMissing });
    await expect(async () => {
      for await (const _event of model.streamText({
        messages: [{ role: "user", content: "hello" }],
      })) {
        // 请求必须在产生首个网络事件前 fail-closed。
      }
    }).rejects.toMatchObject({ code: ModelErrorCode.ModelRequestAuthMissing });
    expect(transport).not.toHaveBeenCalled();
  });

  it("applies execution-scoped request auth for highspeed models so the card id reaches the wire", async () => {
    // 回归（highspeed 401）：加速卡与 off-peak 同为 Coding Plan 派生模式，本轮鉴权
    // （ling JWT + Coding Plan 双 JWT + X-Highspeed-Card-ID）经 execution 作用域 requestAuth 下发。
    // 门禁一旦只认 off-peak，highspeed 的 requestAuth 会被整包丢弃，加速请求缺卡 ID 被网关判 401。
    const resolve = vi.fn().mockResolvedValue({
      apiKey: "ling-jwt",
      headers: {
        authorization: "Bearer ling-jwt",
        "x-bigmodel-authorization": "Bearer coding-plan-jwt",
        "Bigmodel-Target-Type": "PERSONAL",
        "x-highspeed-card-id": "hsc-1",
      },
    });
    const receivedHeaders: unknown[] = [];

    const adapter = new PiModelAdapter({
      registry: new TestProviderConfigFixture({
        providers: {
          request: {
            kind: "custom",
            headers: { "x-static": "yes" },
          },
        },
      }),
      transport: captureHeaders(receivedHeaders),
    });
    const model = adapter.createModel({
      providerId: "request" as never,
      modelId: "model-a" as never,
      accountMode: "highspeed",
      optionSpecs: {
        maxOutputTokens: { max: 8_000 },
      },
      properties,
      requestDependencies: { requestAuth: { source: { resolve } } },
    });

    await model.generateText({ messages: [{ role: "user", content: "hello" }] });

    expect(resolve).toHaveBeenCalledTimes(1);
    expect(receivedHeaders[0]).toMatchObject({
      authorization: "Bearer ling-jwt",
      "x-bigmodel-authorization": "Bearer coding-plan-jwt",
      "Bigmodel-Target-Type": "PERSONAL",
      "x-highspeed-card-id": "hsc-1",
      "x-static": "yes",
    });
  });

  it("fails closed before network when highspeed request auth is unavailable", async () => {
    const transport = vi.fn();
    const adapter = new PiModelAdapter({
      registry: new TestProviderConfigFixture({
        providers: {
          request: {
            kind: "custom",
          },
        },
      }),
      transport,
    });
    const model = adapter.createModel({
      providerId: "request" as never,
      modelId: "model-a" as never,
      accountMode: "highspeed",
      optionSpecs: {
        maxOutputTokens: { max: 8_000 },
      },
      properties,
      requestDependencies: { requestAuth: {} },
    });

    await expect(
      model.generateText({ messages: [{ role: "user", content: "hello" }] }),
    ).rejects.toMatchObject({ code: ModelErrorCode.ModelRequestAuthMissing });
    await expect(async () => {
      for await (const _event of model.streamText({
        messages: [{ role: "user", content: "hello" }],
      })) {
        // 请求必须在产生首个网络事件前 fail-closed。
      }
    }).rejects.toMatchObject({ code: ModelErrorCode.ModelRequestAuthMissing });
    expect(transport).not.toHaveBeenCalled();
  });

  it("keeps bound provider facts stable while applying request auth", async () => {
    const receivedHeaders: unknown[] = [];

    const registry = new TestProviderConfigFixture({
      providers: {
        account: {
          kind: "custom",
          headers: { "x-provider": "first" },
        },
      },
    });
    const adapter = new PiModelAdapter({ registry, transport: captureHeaders(receivedHeaders) });
    const model = adapter.createModel({
      accountMode: "individual-coding-plan",
      providerId: "account" as never,
      modelId: "model-a" as never,
      optionSpecs: {
        maxOutputTokens: { max: 8_000 },
      },
      properties,
    });

    registry.replaceConfig({
      providers: {
        account: {
          kind: "custom",
          headers: { "x-provider": "second" },
        },
      },
    });

    await runWithModelInvocationContext(
      {
        refreshRuntimeHeadersBeforeAttempt: async () => ({
          headersApplied: true,
          requestAuth: { headers: { "x-request-auth": "current" } },
        }),
      },
      () => model.generateText({ messages: [{ role: "user", content: "hello" }] }),
    );

    await runWithModelInvocationContext(
      {
        refreshRuntimeHeadersBeforeAttempt: async () => ({
          headersApplied: true,
          requestAuth: { apiKey: "next-attempt-key" },
        }),
      },
      () => model.generateText({ messages: [{ role: "user", content: "again" }] }),
    );
    const modelCreatedAfterReplacement = adapter.createModel({
      providerId: "account" as never,
      modelId: "model-a" as never,
      optionSpecs: {
        maxOutputTokens: { max: 8_000 },
      },
      properties,
    });
    await modelCreatedAfterReplacement.generateText({
      messages: [{ role: "user", content: "new model" }],
    });

    expect(receivedHeaders).toHaveLength(3);
    expect(receivedHeaders[0]).toEqual(
      expect.objectContaining({
        "x-provider": "first",
        "x-request-auth": "current",
      }),
    );
    expect(receivedHeaders[1]).toEqual(expect.objectContaining({ "x-provider": "first" }));
    expect(receivedHeaders[1]).not.toHaveProperty("x-request-auth");
    expect(receivedHeaders[2]).toEqual(expect.objectContaining({ "x-provider": "second" }));
  });
});
function captureHeaders(received: unknown[]): typeof fetch {
  return async (_url, init) => {
    received.push(Object.fromEntries(new Headers(init?.headers).entries()));
    return piReply("openai-chat-completions", "model-a", "done");
  };
}
