import { expect, it } from "vitest";
import { piHistory } from "./pi-capture.js";
import type { ModelInputMessage } from "@zcode/contracts";

const protocols = ["anthropic-messages", "openai-completions", "openai-responses"];
it.each(protocols)("orders indexed tool calls and text on %s", (api) => {
  const [assistant, result] = piHistory(
    [
      {
        role: "assistant",
        content: [
          { type: "text", text: "A", blockIndex: 0 },
          { type: "text", text: "B", blockIndex: 2 },
        ],
        toolCalls: [{ id: "c", name: "Read", input: { path: "a" }, blockIndex: 1 }],
      },
      { role: "tool", toolCallId: "c", toolName: "Read", content: "ok" },
    ],
    api,
  );
  expect(assistant).toMatchObject({
    content: [
      { type: "text", text: "A" },
      { type: "toolCall", id: "c", name: "Read", arguments: { path: "a" } },
      { type: "text", text: "B" },
    ],
  });
  expect(result).toMatchObject({ role: "toolResult", toolCallId: "c", toolName: "Read" });
  expect(JSON.stringify(assistant)).not.toContain("blockIndex");
});
it.each(protocols)("uses content-first history when indices are incomplete on %s", (api) => {
  const [reply] = piHistory(
    [
      {
        role: "assistant",
        content: "before",
        toolCalls: [{ id: "1", name: "Read", input: {}, blockIndex: 0 }],
      },
    ],
    api,
  );
  expect(reply).toMatchObject({
    content: [
      { type: "text", text: "before" },
      { type: "toolCall", id: "1" },
    ],
  });
});
it.each(protocols)("retains user text, media and mid-conversation instructions on %s", (api) => {
  const input: ModelInputMessage[] = [
    { role: "system", content: "first" },
    {
      role: "user",
      content: [{ type: "image", mediaType: "image/png", dataUrl: "data:image/png;base64,YQ==" }],
    },
    { role: "system", content: "second" },
    { role: "user", content: "continue" },
  ];
  const result = piHistory(input, api);
  expect(result.map((m) => m.role)).toEqual(["system", "user", "system", "user"]);
  expect(result[1]).toMatchObject({
    content: [{ type: "image", mimeType: "image/png", data: "YQ==" }],
  });
  expect(JSON.stringify(result)).not.toContain("(no content)");
});
it.each(["", " ", "\n"])("substitutes empty user text on the wire only (%j)", (content) => {
  const input = [{ role: "user" as const, content }];
  expect(piHistory(input, "openai-completions")[0]).toMatchObject({ content: "(no content)" });
  expect(input[0].content).toBe(content);
});
it.each(protocols)("never manufactures a thinking signature for plain history on %s", (api) => {
  const result = piHistory(
    [
      {
        role: "assistant",
        content: [
          { type: "reasoning", text: "" },
          { type: "text", text: "answer" },
        ],
      },
    ],
    api,
  );
  expect(result[0]).toMatchObject({ content: [{ type: "text", text: "answer" }] });
});
it("replays signed Anthropic thinking without exposing signatures on other APIs", () => {
  const input: ModelInputMessage[] = [
    {
      role: "assistant",
      content: [
        {
          type: "reasoning",
          text: "thought",
          providerOptions: { anthropic: { signature: "private-signature" } },
        },
        { type: "text", text: "answer" },
      ],
    },
  ];
  expect(piHistory(input)[0]).toMatchObject({
    content: [
      { type: "thinking", thinking: "thought", thinkingSignature: "private-signature" },
      { type: "text", text: "answer" },
    ],
  });
  expect(JSON.stringify(piHistory(input, "openai-completions"))).not.toContain("private-signature");
});
