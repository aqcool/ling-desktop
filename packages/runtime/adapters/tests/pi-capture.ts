import { createModelRequestAttributionHeaders } from "../src/model/runner-attribution.js";
import type { ModelStatusContext } from "../src/model/runner-status.js";
import type { NativeModelConnection } from "@ling/contracts";
import { collectPiResult, streamPiRequest } from "../src/model/pi-request.js";
import type { ResolvedPiModel } from "../src/model/runner-runtime.js";
import type { ModelExecutionRequest } from "../src/model/model.js";
import { createTestModelProperties } from "./test-model-format.js";

export function wireProvider(
  kind: NativeModelConnection["kind"],
  options: {
    baseURL?: string;
    apiKey?: string;
    fetch: typeof fetch;
    headers?: Record<string, string>;
    name?: string;
  },
) {
  return (modelId: string) => ({
    modelId,
    providerId: "fixture",
    providerKind: kind,
    properties: createTestModelProperties(),
    nativeConnection: () => ({
      kind,
      modelId,
      apiKey: options.apiKey,
      baseUrl: options.baseURL ?? "https://fixture.invalid/v1",
      fetch: options.fetch,
      headers: options.headers,
    }),
  });
}

type WireInput = Partial<ModelExecutionRequest> & {
  model: ResolvedPiModel;
  prompt?: string;
  headers?: Record<string, string>;
  maxOutputTokens?: number;
};
export function wireInput({
  request,
  resolved,
  statusContext,
  anthropicMetadataUserId,
}: {
  statusContext: ModelStatusContext;
  anthropicMetadataUserId?: string;
  includeModelIO?: boolean;
  request: Omit<WireInput, "model">;
  resolved: ResolvedPiModel & { model?: ResolvedPiModel };
}) {
  return {
    ...request,
    anthropicMetadataUserId,
    headers: {
      ...resolved.headers,
      ...createModelRequestAttributionHeaders({ ...statusContext, baseURL: resolved.baseURL }),
    },
    model: {
      ...resolved,
      ...(resolved.model ? { nativeConnection: resolved.model.nativeConnection } : {}),
    },
  };
}

export function wireStream(input: WireInput) {
  const model = input.model;
  const maxTokens = input.maxOutputTokens ?? 512;
  const connection = model.nativeConnection!();
  return streamPiRequest(
    {
      maxTokens,
      providerRetries: 0,
      maxRetryDelayMs: 0,
      attempt: (signal) => ({
        signal,
        open: async () => ({ ...connection, headers: { ...connection.headers, ...input.headers } }),
        next: (iterator) => iterator.next(),
        complete: async () => {},
        failed: async (error) => {
          throw error;
        },
        dispose() {},
      }),
    },
    {
      ...input,
      messages: input.messages ?? [{ role: "user", content: input.prompt ?? "" }],
      options: { reasoningLevel: "none", maxOutputTokens: maxTokens },
    },
    { ...model, properties: model.properties ?? createTestModelProperties() },
  );
}

export function wireResult(input: WireInput) {
  return collectPiResult(wireStream(input));
}

import { piTool, nativeTool } from "../src/model/tool-transform.js";
export function projectTools(
  contracts: Parameters<typeof piTool>[0][],
  options: Parameters<typeof piTool>[1] = {},
) {
  return Object.fromEntries(
    contracts.map((contract) => [
      contract.name,
      contract.providerNative ? nativeTool(contract, options) : piTool(contract, options),
    ]),
  );
}

import { cost, transcript } from "../src/model/pi-messages.js";
export function piHistory(messages: Parameters<typeof transcript>[0], api = "anthropic-messages") {
  return transcript(
    messages,
    {
      api,
      provider: "fixture",
      id: "fixture",
      name: "fixture",
      baseUrl: "https://fixture.invalid",
      input: ["text", "image"],
      cost,
      maxTokens: 512,
      contextWindow: 8192,
      reasoning: false,
    },
    createTestModelProperties().inputFormat,
  );
}
