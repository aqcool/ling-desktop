import { piReply } from "./pi-wire.js";
import { wireProvider, wireInput, wireResult } from "./pi-capture.js";
import { describe, expect, it } from "vitest";
import type { ResolvedPiModel } from "../src/model/runner-runtime.js";
import { createTestModelProperties } from "./test-model-format.js";

describe("Anthropic effort wire shape", () => {
  it.each(["low", "high", "max"] as const)(
    "sends Kimi K3 %s effort through output_config without K2 thinking",
    async (effort) => {
      const capturedBody = await captureAnthropicEffortRequest({
        effort,
        modelId: "kimi-k3",
        providerId: "moonshot-kimi",
      });

      expect(capturedBody).toMatchObject({ output_config: { effort } });
      expect(capturedBody).not.toHaveProperty("thinking");
    },
  );

  it.each(["low", "high", "max"] as const)(
    "maps canonical %s config through to adaptive wire fields",
    async (effort) => {
      const modelId = "opaque-model";
      const canonicalOptions = { effort, thinking: { type: "adaptive" } };
      const capturedBody = await captureAnthropicEffortRequest({
        effort,
        modelId,
        providerId: "openrouter-anthropic",
        providerOptions: canonicalOptions,
      });

      expect(capturedBody).toMatchObject({
        model: modelId,
        output_config: { effort },
        thinking: { type: "adaptive" },
      });
      expect(capturedBody).not.toHaveProperty("thinking.budget_tokens");
      expect(capturedBody).not.toHaveProperty("reasoning_effort");
    },
  );

  it("sends GPT xhigh effort through Anthropic output_config", async () => {
    const capturedBody = await captureAnthropicEffortRequest({
      effort: "xhigh",
      modelId: "gpt-5.6-sol",
      providerId: "custom-anthropic-gpt",
    });

    expect(capturedBody).toMatchObject({ output_config: { effort: "xhigh" } });
    expect(capturedBody).not.toHaveProperty("reasoning_effort");
  });
});

async function captureAnthropicEffortRequest(input: {
  effort: "low" | "medium" | "high" | "xhigh" | "max";
  modelId: string;
  providerId: string;
  providerOptions?: Record<string, unknown>;
}): Promise<Record<string, unknown> | undefined> {
  let capturedBody: Record<string, unknown> | undefined;
  const provider = wireProvider("anthropic", {
    apiKey: "fake-ak",
    baseURL: "https://example.com/v1",
    fetch: async (_request, init) => {
      if (typeof init?.body !== "string") {
        throw new Error("Expected a JSON request body");
      }
      capturedBody = JSON.parse(init.body) as Record<string, unknown>;
      return piReply("anthropic-messages", "fixture");
    },
  });
  const options = wireInput({
    includeModelIO: false,
    request: {
      messages: [{ content: "hi", role: "user" }],
      providerOptions: { anthropic: input.providerOptions ?? { effort: input.effort } },
    },
    resolved: {
      properties: createTestModelProperties(),
      baseURL: "https://example.com/v1",
      model: provider(input.modelId),
      providerKind: "anthropic",
      providerId: input.providerId,
      modelId: input.modelId,
    } as ResolvedPiModel,
    statusContext: {
      providerId: input.providerId,
      modelId: input.modelId,
      providerKind: "anthropic",
      requestId: `req_${input.providerId}_${input.effort}`,
      sessionId: `sess_${input.providerId}_${input.effort}`,
      traceId: `trace_${input.providerId}_${input.effort}`,
    } as never,
  });

  await wireResult(options);
  return capturedBody;
}
