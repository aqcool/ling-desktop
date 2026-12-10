import { describe, expect, it } from "vitest";
import { piHistory } from "./pi-capture.js";

describe("Anthropic canonical reasoning replay", () => {
  it("does not synthesize thinking for tool-call history without reasoning", () => {
    const toolCallId = "call_anthropic_plain";
    const messages = piHistory([
      {
        role: "assistant",
        content: "",
        toolCalls: [{ id: toolCallId, name: "Read", input: { file_path: "README.md" } }],
      },
    ]);

    expect((messages[0] as any).content).toEqual([
      {
        type: "toolCall",
        id: toolCallId,
        name: "Read",
        arguments: { file_path: "README.md" },
      },
    ]);
  });
});
