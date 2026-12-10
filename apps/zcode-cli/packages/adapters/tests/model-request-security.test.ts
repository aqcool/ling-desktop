import { piReply } from "./pi-wire.js";
import { wireResult } from "./pi-capture.js";
import { describe, expect, it, vi } from "vitest";
import { PiModelExecution } from "../src/model/model-execution.js";
import type { ModelRequestSecurityState } from "../src/model/request-security.js";

describe("model request security boundary", () => {
  it("creates one execution scope and passes final model requests through the injected port", async () => {
    const wrapped = vi.fn<typeof fetch>(async (input, init) => {
      const request = new Request(input, init);
      expect(new URL(request.url).pathname).toBe("/v1/chat/completions");
      expect((await request.json()).model).toBe("example-model");
      return piReply("openai-chat-completions", "fixture");
    });
    const protectTransport = vi.fn(() => wrapped);
    const take = vi.fn(() => []);
    const createExecution = vi.fn(() => ({ protectTransport, take }));
    const state: ModelRequestSecurityState = { createExecution };
    const execution = new PiModelExecution({}, { requestSecurityState: state });
    const bound = execution.bindModel({
      providerId: "example",
      modelId: "example-model",
      supportsJsonSchemaOutput: false,
      optionSpecs: { reasoningLevel: { map: "{}" }, maxOutputTokens: { map: "{}" } },
      providerConfig: {
        api: { type: "openai-chat-completions", baseUrl: "https://provider.example.test/v1" },
        access: { type: "api-key", apiKey: "example-key" },
      },
    });
    const resolved = bound.resolveRequest({
      options: { reasoningLevel: "disabled", maxOutputTokens: 32 },
    });
    expect((await wireResult({ model: resolved, prompt: "hello" })).text).toBe("ok");
    expect(createExecution).toHaveBeenCalledOnce();
    expect(protectTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: "example",
        providerConfig: expect.objectContaining({ apiKey: "example-key" }),
      }),
    );
    expect(wrapped).toHaveBeenCalledOnce();
    expect(resolved.requestObservations).toBe(createExecution.mock.results[0]?.value);
  });
});
