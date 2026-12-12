import { resolveModelStreamIdleTimeoutMs } from "../src/model/stream-idle-timeout.js";
import { expect, it, vi } from "vitest";
import { createRegistryProviderConfig, parseProviderConfig } from "@ling/provider";
import { PiModelAdapter } from "../src/model/runner.js";
import { createTestModelProperties } from "./test-model-format.js";

const prompt = { messages: [{ role: "user" as const, content: "ping" }] };
function fixture(
  transport: typeof fetch,
  type:
    | "openai-chat-completions"
    | "anthropic-messages"
    | "openai-responses" = "openai-chat-completions",
  maxAttempts = 1,
) {
  const provider = createRegistryProviderConfig(
    parseProviderConfig({
      group: "standard-personal",
      access: { type: "api-key", apiKey: "fixture" },
      api: { type, baseUrl: "https://fixture.invalid/v1" },
    }),
  );
  if (!provider.ok) throw new Error("invalid fixture");
  return new PiModelAdapter({ transport, retry: { maxAttempts, baseDelayMs: 0 } }).createModel({
    providerId: "fixture",
    modelId: "test",
    providerConfig: provider.config,
    modelConfig: {
      enabled: true,
      properties: createTestModelProperties(),
      optionSpecs: {
        reasoningLevel: { values: ["none"], map: "{}" },
        maxOutputTokens: { max: 4096, map: '{"max_tokens":maxOutputTokens}' },
      },
    },
    options: { reasoningLevel: "none", maxOutputTokens: 512 },
  });
}
function reply() {
  const chunks = [{ content: "pong" }, {}].map((delta, index) => ({
    id: "test",
    object: "chat.completion.chunk",
    created: 1,
    model: "test",
    choices: [{ index: 0, delta, finish_reason: index ? "stop" : null }],
  }));
  return new Response(
    chunks.map((c) => "data: " + JSON.stringify(c) + "\n\n").join("") + "data: [DONE]\n\n",
    { headers: { "content-type": "text/event-stream" } },
  );
}
it("uses one Pi stream for direct generation", async () => {
  const send = vi.fn(async (_url, init) => {
    expect(JSON.parse(init.body).stream).toBe(true);
    return reply();
  });
  expect(await fixture(send).generateText(prompt)).toMatchObject({
    text: "pong",
    finishReason: "stop",
  });
  expect(send).toHaveBeenCalledTimes(1);
});
it("cancels before dispatch", async () => {
  const send = vi.fn(async () => reply());
  await expect(
    fixture(send).generateText({ ...prompt, abortSignal: AbortSignal.abort() }),
  ).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();
});
function emptyReply() {
  const frame = { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] };
  return new Response("data: " + JSON.stringify(frame) + "\n\ndata: [DONE]\n\n", {
    headers: { "content-type": "text/event-stream" },
  });
}
it("retries an empty Pi stream once within the request budget", async () => {
  const send = vi.fn(async () => reply()).mockResolvedValueOnce(emptyReply());
  expect(await fixture(send, undefined, 3).generateText(prompt)).toMatchObject({ text: "pong" });
  expect(send).toHaveBeenCalledTimes(2);
});
it.each([1, 3])("rejects persistent empty streams with budget %i", async (budget) => {
  const send = vi.fn(async () => emptyReply());
  await expect(fixture(send, undefined, budget).generateText(prompt)).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(Math.min(2, budget));
});
it.each(["openai-chat-completions", "anthropic-messages"] as const)(
  "preserves video on %s",
  async (type) => {
    let body;
    const model = fixture(async (_url, init) => {
      body = JSON.parse(String(init?.body));
      return new Response("bad request", { status: 400 });
    }, type);
    await expect(
      model.generateText({
        messages: [
          {
            role: "user",
            content: [
              { type: "video", mediaType: "video/mp4", dataUrl: "data:video/mp4;base64,ZmFrZQ==" },
            ],
          },
        ],
      }),
    ).rejects.toThrow();
    expect(body.messages[0].content[0]).toMatchObject(
      type === "anthropic-messages"
        ? { type: "video", source: { media_type: "video/mp4", data: "ZmFrZQ==" } }
        : { type: "video_url", video_url: { url: "data:video/mp4;base64,ZmFrZQ==" } },
    );
  },
);

it("does not multiply the provider retry budget in the desktop adapter", async () => {
  const send = vi.fn(async () => new Response("unavailable", { status: 503 }));
  await expect(fixture(send, "openai-chat-completions", 2).generateText(prompt)).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(2);
});
it("extends SSE idle timeout by 30 seconds for each retry", () => {
  expect(resolveModelStreamIdleTimeoutMs({})).toBe(600_000);
  expect(resolveModelStreamIdleTimeoutMs({ retryNumber: 1 })).toBe(630_000);
  expect(resolveModelStreamIdleTimeoutMs({ retryNumber: 2 })).toBe(660_000);
  expect(resolveModelStreamIdleTimeoutMs({ baseTimeoutMs: 0, retryNumber: 2 })).toBe(0);
});

it("recovers on the next Pi attempt after a transient response", async () => {
  const send = vi
    .fn(async () => reply())
    .mockResolvedValueOnce(new Response("unavailable", { status: 503 }));
  expect(await fixture(send, undefined, 2).generateText(prompt)).toMatchObject({ text: "pong" });
  expect(send).toHaveBeenCalledTimes(2);
});
it("stops on invalid API credentials", async () => {
  const send = vi.fn(async () => new Response("unauthorized", { status: 401 }));
  await expect(fixture(send, undefined, 3).generateText(prompt)).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(1);
});
