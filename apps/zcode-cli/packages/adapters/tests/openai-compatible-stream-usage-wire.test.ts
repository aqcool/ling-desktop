import { wireResult, wireStream } from "./pi-capture.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TestProviderConfigFixture } from "./test-provider-config.js";

describe("OpenAI-compatible stream usage requests", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("always requests stream usage", async () => {
    let capturedBody: Record<string, unknown> | undefined;
    vi.stubGlobal("fetch", async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(
        [
          'data: {"id":"chatcmpl-test","object":"chat.completion.chunk","created":1,"model":"test-model","choices":[{"index":0,"delta":{"content":"ok"},"finish_reason":null}]}',
          'data: {"id":"chatcmpl-test","object":"chat.completion.chunk","created":1,"model":"test-model","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}',
          'data: {"id":"chatcmpl-test","object":"chat.completion.chunk","created":1,"model":"test-model","choices":[],"usage":{"prompt_tokens":3,"completion_tokens":2,"total_tokens":5}}',
          "data: [DONE]",
          "",
        ].join("\n\n"),
        { headers: { "content-type": "text/event-stream" } },
      );
    });

    const registry = new TestProviderConfigFixture({
      env: {},
      providers: {
        compatible: {
          apiKey: "test-key",
          baseURL: "https://api.example.test/v1",
          kind: "openai-compatible",
        },
      },
    });
    const result = await wireResult({
      model: registry.resolve("compatible/test-model"),
      prompt: "hello",
    });

    expect(result.text).toBe("ok");
    expect(capturedBody?.stream_options).toEqual({ include_usage: true });
    expect(result.usage).toMatchObject({
      inputTokens: 3,
      outputTokens: 2,
      totalTokens: 5,
    });
  });

  it("preserves a nonstandard max_tokens raw reason when normalized finish is other", async () => {
    vi.stubGlobal("fetch", async () => {
      return new Response(
        [
          'data: {"id":"chatcmpl-max-tokens","object":"chat.completion.chunk","created":1,"model":"test-model","choices":[{"index":0,"delta":{"content":"partial"},"finish_reason":null}]}',
          'data: {"id":"chatcmpl-max-tokens","object":"chat.completion.chunk","created":1,"model":"test-model","choices":[{"index":0,"delta":{},"finish_reason":"max_tokens"}]}',
          "data: [DONE]",
          "",
        ].join("\n\n"),
        { headers: { "content-type": "text/event-stream" } },
      );
    });

    // 修复原因：此断言遗漏了旧 Registry 测试替身迁移；保持真实请求和 raw reason 断言不变。
    const registry = new TestProviderConfigFixture({
      env: {},
      providers: {
        compatible: {
          apiKey: "test-key",
          baseURL: "https://api.example.test/v1",
          kind: "openai-compatible",
        },
      },
    });
    const result = await wireResult({
      model: registry.resolve("compatible/test-model"),
      prompt: "continue",
    });

    expect(result.text).toBe("partial");
    expect(result.finishReason).toBe("length");
  });

  it("keeps parsable partial tool input open until the response stream flushes", async () => {
    vi.stubGlobal("fetch", async () => {
      return new Response(
        [
          'data: {"id":"chatcmpl-tool","object":"chat.completion.chunk","created":1,"model":"test-model","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call_1","type":"function","function":{"name":"Count","arguments":"{\\"count\\":1"}}]},"finish_reason":null}]}',
          'data: {"id":"chatcmpl-tool","object":"chat.completion.chunk","created":1,"model":"test-model","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"0}"}}]},"finish_reason":null}]}',
          'data: {"id":"chatcmpl-tool","object":"chat.completion.chunk","created":1,"model":"test-model","choices":[{"index":0,"delta":{},"finish_reason":"tool_calls"}]}',
          "data: [DONE]",
          "",
        ].join("\n\n"),
        { headers: { "content-type": "text/event-stream" } },
      );
    });

    const registry = new TestProviderConfigFixture({
      env: {},
      providers: {
        compatible: {
          apiKey: "test-key",
          baseURL: "https://api.example.test/v1",
          kind: "openai-compatible",
        },
      },
    });
    const result = wireStream({
      model: registry.resolve("compatible/test-model"),
      prompt: "count",
      tools: [
        {
          name: "Count",
          description: "Return a count",
          inputSchema: { type: "object", properties: { count: { type: "number" } } },
        },
      ],
    });
    const parts = [];
    for await (const event of result) if (event.type.startsWith("tool_")) parts.push(event);
    expect(parts.map((p) => p.type)).toEqual([
      "tool_input_start",
      "tool_input_delta",
      "tool_input_delta",
      "tool_input_end",
      "tool_call",
    ]);
    expect(parts.at(-1)).toMatchObject({
      toolCall: { id: "call_1", name: "Count", input: { count: 10 } },
    });
  });
});
