import { expect, it } from "vitest";
import { piHistory } from "./pi-capture.js";
import type { ModelInputMessage } from "@zcode/contracts";

function observation(id: string, isError = false): ModelInputMessage {
  return {
    role: "tool",
    toolName: "Read",
    toolCallId: id,
    isError,
    content: [
      { type: "text", text: "frame " + id },
      { type: "image", mediaType: "image/png", dataUrl: "DATA:image/png;base64,YQ==" },
      { type: "text", text: "state " + id },
      { type: "text", text: "app instructions" },
    ],
  };
}
it.each(["anthropic-messages", "openai-responses"])(
  "retains ordered observation media and text on %s",
  (api) => {
    const result = piHistory([observation("a"), observation("b", true)], api);
    expect(result).toHaveLength(2);
    for (const [idx, id] of ["a", "b"].entries()) {
      expect(result[idx]).toMatchObject({
        role: "toolResult",
        toolCallId: id,
        isError: idx === 1,
        content: [
          { type: "text", text: "frame " + id },
          { type: "image", mimeType: "image/png", data: "YQ==" },
          { type: "text", text: "state " + id },
          { type: "text", text: "app instructions" },
        ],
      });
    }
  },
);
it("defers Chat Completions media until the last consecutive tool result", () => {
  const result = piHistory(
    [observation("a"), observation("b", true), { role: "user", content: "continue" }],
    "openai-completions",
  );
  expect(result.map((m) => m.role)).toEqual(["toolResult", "toolResult", "user", "user", "user"]);
  for (const [idx, id] of ["a", "b"].entries()) {
    expect(result[idx]).toMatchObject({
      toolCallId: id,
      content: [{ text: "frame " + id }, { text: "state " + id }, { text: "app instructions" }],
    });
    expect(result[idx + 2]).toMatchObject({
      content: [{ text: "Tool result media from Read:" }, { type: "image", data: "YQ==" }],
    });
  }
});
it.each(["anthropic-messages", "openai-completions", "openai-responses"])(
  "keeps text-only tool errors with their matching ids on %s",
  (api) => {
    const result = piHistory(
      [{ role: "tool", toolName: "Read", toolCallId: "call", content: "failed", isError: true }],
      api,
    );
    expect(result).toMatchObject([
      {
        role: "toolResult",
        toolCallId: "call",
        isError: true,
        content: [{ type: "text", text: "failed" }],
      },
    ]);
  },
);
