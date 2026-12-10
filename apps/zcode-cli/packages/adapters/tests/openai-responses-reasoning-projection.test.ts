import { expect, it } from "vitest";
import { piHistory } from "./pi-capture.js";
import type { ModelInputMessage } from "@zcode/contracts";

function reasoning(
  blockIndex: number,
  itemId: string,
  text: string,
  reasoningEncryptedContent?: string,
) {
  return {
    type: "reasoning" as const,
    blockIndex,
    text,
    providerOptions: { openai: { itemId, reasoningEncryptedContent } },
  };
}
function project(content: ModelInputMessage["content"], api = "openai-responses") {
  const [reply] = piHistory(
    [
      {
        role: "assistant",
        content,
        toolCalls: [{ id: "call", name: "Read", input: {}, blockIndex: 2 }],
      },
    ],
    api,
  );
  if (reply?.role !== "assistant") throw new Error("Expected assistant");
  return reply.content;
}
it("groups encrypted summary fragments by item and preserves tool order", () => {
  const result = project([
    reasoning(0, "rs1", "first"),
    reasoning(1, "rs1", "second", "secret"),
    reasoning(3, "legacy", "unsigned"),
    reasoning(4, "empty", "empty", ""),
    { type: "text", text: "answer", blockIndex: 5 },
  ]);
  expect(result.map((b) => b.type)).toEqual(["thinking", "toolCall", "text"]);
  const thought = result[0];
  if (thought?.type !== "thinking") throw new Error("Missing reasoning");
  expect(JSON.parse(thought.thinkingSignature!)).toMatchObject({
    id: "rs1",
    encrypted_content: "secret",
    summary: [{ text: "first" }, { text: "second" }],
  });
});
it("drops trailing encrypted reasoning with no output", () => {
  expect(
    project([reasoning(0, "a", "before", "first"), reasoning(3, "b", "after", "second")]).map(
      (b) => b.type,
    ),
  ).toEqual(["thinking", "toolCall"]);
});
it.each(["openai-completions", "anthropic-messages"])(
  "does not send Responses ciphertext on %s",
  (api) => {
    expect(
      JSON.stringify(project([reasoning(0, "a", "text", "encrypted-data")], api)),
    ).not.toContain("encrypted-data");
  },
);
