import { piReply } from "./pi-wire.js";
import { wireProvider, wireInput, wireResult } from "./pi-capture.js";
import { describe, expect, it } from "vitest";
import type { ResolvedPiModel } from "../src/model/runner-runtime.js";
import { createTestModelProperties } from "./test-model-format.js";

describe("OpenAI-compatible system message wire shape", () => {
  it.each([
    {
      expectedSystem: "cli prefix\nstable context\n\ndynamic context",
      name: "concatenates self-delimited Main blocks without adding separators",
      systemMessages: [
        { role: "system", content: "cli prefix" },
        { role: "system", content: "\nstable context" },
        { role: "system", content: "\n\ndynamic context" },
      ],
    },
  ] as const)("$name", async ({ expectedSystem, systemMessages }) => {
    let capturedBody: Record<string, unknown> | undefined;
    const provider = wireProvider("openai-compatible", {
      apiKey: "fake-ak",
      baseURL: "https://api.example.test/v1",
      name: "Compatible System E2E",
      fetch: async (_input, init) => {
        if (typeof init?.body !== "string") {
          throw new Error("Expected a JSON request body");
        }
        capturedBody = JSON.parse(init.body) as Record<string, unknown>;
        return piReply("openai-chat-completions", "fixture");
      },
    });
    const options = wireInput({
      includeModelIO: false,
      request: {
        messages: [
          ...systemMessages,
          { role: "user", content: "first question" },
          { role: "assistant", content: "first answer" },
          { role: "user", content: "follow-up" },
        ],
      },
      resolved: {
        properties: createTestModelProperties(),
        baseURL: "https://api.example.test/v1",
        model: provider("legacy-chat-template"),
        providerKind: "openai-compatible",
        providerId: "legacy-compatible",
        modelId: "legacy-chat-template",
      } as ResolvedPiModel,
      statusContext: {
        providerId: "legacy-compatible",
        modelId: "legacy-chat-template",
        providerKind: "openai-compatible",
        requestId: "req_system_merge_wire",
        sessionId: "sess_system_merge_wire",
        traceId: "trace_system_merge_wire",
      } as never,
    });

    await wireResult(options);

    expect(capturedBody?.messages).toEqual([
      {
        role: "system",
        content: expectedSystem,
      },
      { role: "user", content: "first question" },
      { role: "assistant", content: "first answer" },
      { role: "user", content: "follow-up" },
    ]);
  });
});
