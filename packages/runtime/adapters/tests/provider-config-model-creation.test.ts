import { describe, expect, it } from "vitest";
import type { ModelNetworkStatusEvent } from "@ling/contracts";
import {
  ApiKeyAccessConfig,
  ModelConfig,
  ModelInputFormatConfig,
  ModelOptionSpecsConfig,
  ModelOutputFormatConfig,
  ModelPropertiesConfig,
  ProviderApiConfig,
  ProviderConfig,
  type RegistryModelConfig,
  type RegistryProviderConfig,
} from "@ling/provider";
import { PiModelAdapter } from "../src/model/runner.js";
import { piReply } from "./pi-wire.js";

describe("PiModelAdapter Provider Config creation", () => {
  it("maps per-request effort into Pi Responses payloads", async () => {
    const requests: Array<{ reasoning: { effort: string } }> = [];
    const statusEvents: ModelNetworkStatusEvent[] = [];
    const providerConfig = new ProviderConfig({
      access: new ApiKeyAccessConfig({ apiKey: "test-key" }),
      api: new ProviderApiConfig({
        type: "openai-responses",
        baseUrl: "https://api.openai.com/v1",
      }),
      builtinModelIds: ["gpt-5.6-sol"],
      enabled: true,
      id: "openai",
      personalModelIds: [],
      name: "OpenAI",
      visibility: "visible",
    }) as RegistryProviderConfig;
    const modelConfig = new ModelConfig({
      enabled: true,

      properties: new ModelPropertiesConfig({
        requiresMfjsToolSchema: false,
        contextWindow: 1_050_000,
        inputFormat: new ModelInputFormatConfig({
          supportsText: true,
          supportsImage: true,
          supportsVideo: false,
          supportsAudio: false,
          supportsPdf: true,
        }),
        outputFormat: new ModelOutputFormatConfig({ supportsText: true }),
        supportsToolCall: true,
        supportsJsonSchemaOutput: true,
        supportsNativeWebSearch: false,
        supportsMidConversationSystem: false,
      }),
      optionSpecs: new ModelOptionSpecsConfig({
        reasoningLevel: {
          values: ["none", "low", "medium", "high", "xhigh", "max"],
          map: '{"reasoning":{"effort":reasoningLevel}}',
        },
        maxOutputTokens: {
          max: 128_000,
          map: '{"max_output_tokens":maxOutputTokens}',
        },
      }),
    }) as RegistryModelConfig;
    const adapter = new PiModelAdapter({
      transport: async (_url, init) => {
        requests.push(JSON.parse(String(init?.body)));
        return piReply("openai-responses", "gpt-5.6-sol");
      },
      statusSink: { publish: (event) => statusEvents.push(event) },
    });
    const model = adapter.createModel({
      providerId: "openai",
      modelId: "gpt-5.6-sol",
      providerConfig,
      modelConfig,
      options: { maxOutputTokens: 128_000, reasoningLevel: "max" },
    });

    await model.generateText({ messages: [{ role: "user", content: "hello" }] });
    await model.generateText({
      messages: [{ role: "user", content: "summarize cheaply" }],
      options: { reasoningLevel: "none" },
    });

    expect(requests.map((request) => request.reasoning.effort)).toEqual(["max", "none"]);
    expect(model.options).toEqual({ maxOutputTokens: 128_000, reasoningLevel: "max" });
    expect(
      statusEvents
        .filter((event) => event.type === "model_request_started")
        .map((event) => event.modelCall.reasoning),
    ).toEqual([
      expect.objectContaining({
        requestedControl: "provider_default",
        requestedLevel: "max",
        requestedState: "provider_default",
      }),
      expect.objectContaining({
        requestedControl: "provider_default",
        requestedLevel: "none",
        requestedState: "provider_default",
      }),
    ]);
  });
});
