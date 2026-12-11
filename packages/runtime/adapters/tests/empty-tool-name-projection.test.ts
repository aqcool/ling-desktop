import { wireProvider, wireResult } from "./pi-capture.js";
import { ModelErrorCode } from "@zcode/contracts";
import { describe, expect, it } from "vitest";
import { AiSdkModelAdapterError } from "../src/model/errors.js";
import { piHistory } from "./pi-capture.js";

const TOOL_CALL_ID = "call_empty_name";
const MODEL_CONTENT = "<tool_use_error>Error: No such tool available: </tool_use_error>";

describe("empty tool name provider projection", () => {
  it.each(["anthropic-messages", "openai-completions", "openai-responses"] as const)(
    "uses the selected protocol for empty names (%s)",
    (api) => {
      const [assistant, result] = piHistory(emptyToolMessages(), api);
      const expected = api === "anthropic-messages" ? "" : "empty_tool_name";
      expect(assistant).toMatchObject({ content: [{ type: "toolCall", name: expected }] });
      expect(result).toMatchObject({ toolName: expected });
    },
  );

  it.each([{ toolCallId: undefined, toolName: "Read" }])(
    "keeps rejecting incomplete tool-result identity %#",
    ({ toolCallId, toolName }) => {
      expect(() =>
        piHistory([
          {
            role: "tool",
            content: MODEL_CONTENT,
            isError: true,
            toolCallId,
            toolName,
          } as never,
        ]),
      ).toThrow("Tool model messages require toolCallId and toolName");
    },
  );

  it.each([undefined, null, 42, { invalid: true }])(
    "rejects non-string tool name %j at both projection call sites",
    (toolName) => {
      const invalidMessages = [
        [
          {
            role: "assistant",
            content: "",
            toolCalls: [{ id: TOOL_CALL_ID, input: {}, name: toolName }],
          },
        ],
        [
          {
            role: "tool",
            content: MODEL_CONTENT,
            isError: true,
            toolCallId: TOOL_CALL_ID,
            toolName,
          },
        ],
      ];

      for (const messages of invalidMessages) {
        let error: unknown;
        try {
          piHistory(messages as never);
        } catch (caught) {
          error = caught;
        }
        expect(error).toBeInstanceOf(AiSdkModelAdapterError);
        expect(error).toMatchObject({
          code: ModelErrorCode.InvalidModelRequest,
          message: "Tool model messages require toolCallId and toolName",
        });
      }
    },
  );

  it("keeps the raw empty name on Anthropic wire", async () => {
    let requestBody: any;
    const provider = wireProvider("anthropic", {
      apiKey: "fake-key",
      baseURL: "https://api.example.test",
      fetch: captureRejectedRequest((body) => {
        requestBody = body;
      }),
    });
    const messages = emptyToolMessages();

    await expect(
      wireResult({ maxRetries: 0, messages, model: provider("anthropic-model") }),
    ).rejects.toBeDefined();

    expect(requestBody.messages).toEqual([
      {
        role: "assistant",
        content: [{ id: TOOL_CALL_ID, input: {}, name: "", type: "tool_use" }],
      },
      {
        role: "user",
        content: [
          {
            content: MODEL_CONTENT,
            is_error: true,
            tool_use_id: TOOL_CALL_ID,
            type: "tool_result",
          },
        ],
      },
    ]);
  });

  it("uses the placeholder only for Chat Completions assistant function name", async () => {
    let requestBody: any;
    const provider = wireProvider("openai-compatible", {
      apiKey: "fake-key",
      baseURL: "https://api.example.test/v1",
      name: "empty-name-chat",
      fetch: captureRejectedRequest((body) => {
        requestBody = body;
      }),
    });
    const messages = emptyToolMessages();

    await expect(
      wireResult({ maxRetries: 0, messages, model: provider("chat-model") }),
    ).rejects.toBeDefined();

    const assistant = requestBody.messages.find((message: any) => message.role === "assistant");
    const toolResult = requestBody.messages.find((message: any) => message.role === "tool");
    expect(assistant.tool_calls[0]).toMatchObject({
      function: { arguments: "{}", name: "empty_tool_name" },
      id: TOOL_CALL_ID,
      type: "function",
    });
    expect(toolResult).toMatchObject({
      content: MODEL_CONTENT,
      role: "tool",
      tool_call_id: TOOL_CALL_ID,
    });
    expect(toolResult).not.toHaveProperty("name");
  });

  it("uses the placeholder only for Responses function_call name", async () => {
    let requestBody: any;
    const provider = wireProvider("openai", {
      apiKey: "fake-key",
      baseURL: "https://api.example.test/v1",
      fetch: captureRejectedRequest((body) => {
        requestBody = body;
      }),
    });
    const messages = emptyToolMessages();

    await expect(
      wireResult({ maxRetries: 0, messages, model: provider("responses-model") }),
    ).rejects.toBeDefined();

    const functionCall = requestBody.input.find((item: any) => item.type === "function_call");
    const functionOutput = requestBody.input.find(
      (item: any) => item.type === "function_call_output",
    );
    expect(functionCall).toMatchObject({
      arguments: "{}",
      call_id: TOOL_CALL_ID,
      name: "empty_tool_name",
      type: "function_call",
    });
    expect(functionOutput).toMatchObject({
      call_id: TOOL_CALL_ID,
      output: MODEL_CONTENT,
      type: "function_call_output",
    });
    expect(functionOutput).not.toHaveProperty("name");
  });
});

function emptyToolMessages() {
  return [
    {
      role: "assistant" as const,
      content: "",
      toolCalls: [{ id: TOOL_CALL_ID, input: {}, name: "" }],
    },
    {
      role: "tool" as const,
      content: MODEL_CONTENT,
      isError: true,
      toolCallId: TOOL_CALL_ID,
      toolName: "",
    },
  ];
}

function captureRejectedRequest(
  capture: (body: Record<string, unknown>) => void,
): typeof globalThis.fetch {
  return async (_input, init) => {
    capture(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(
      JSON.stringify({ error: { message: "wire capture", type: "invalid_request_error" } }),
      {
        headers: { "content-type": "application/json" },
        status: 400,
      },
    );
  };
}
