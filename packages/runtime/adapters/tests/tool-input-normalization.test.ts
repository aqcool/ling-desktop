import { describe, expect, it, vi } from "vitest";
import { readUnparsedToolInput } from "@ling/contracts";
import { normalizeModelToolInput } from "../src/model/tool-input-normalization.js";
describe("model tool input normalization", () => {
  it("degrades JSON null to an empty object through the malformed input path", () => {
    const warn = vi.fn();

    expect(
      normalizeModelToolInput("null", {
        logger: testLogger(warn),
        source: "streamText",
        toolName: "Read",
      }),
    ).toEqual({});
    expect(warn).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith(
      "Model tool input JSON normalization failed",
      expect.objectContaining({
        inputLength: 4,
        parseErrorType: "TypeError",
        recovery: "empty_object",
        source: "streamText",
        status: "failed",
        toolName: "Read",
      }),
    );
  });

  it("degrades upstream-normalized null without inventing a raw input length", () => {
    const warn = vi.fn();

    expect(
      normalizeModelToolInput(null, {
        logger: testLogger(warn),
        source: "streamText",
        toolName: "Read",
      }),
    ).toEqual({});
    expect(warn).toHaveBeenCalledOnce();
    const [, context] = warn.mock.calls[0] ?? [];
    expect(context).toEqual(
      expect.objectContaining({
        inputType: "null",
        parseErrorType: "TypeError",
        recovery: "empty_object",
        source: "streamText",
        status: "failed",
        toolName: "Read",
      }),
    );
    expect(context).not.toHaveProperty("inputLength");
  });

  it("marks unparseable JSON on an empty object that serializes as {}", () => {
    // 缺少结尾的 `}`，JSON.parse 失败；第 200 个码元（下标 199）是高位代理。
    const raw = `{"content":"${"x".repeat(187)}\u{1F600}"`;
    const input = normalizeModelToolInput(raw, { source: "streamText", toolName: "Write" });

    // 只有 symbol 键：provider 历史、持久化与 model-io 序列化后仍是 {}。
    expect(JSON.stringify(input)).toBe("{}");
    expect(Object.keys(input as object)).toEqual([]);
    // 前 200 个码元的末尾是高位代理时去掉它；长度是完整原串的 UTF-16 长度。
    expect(readUnparsedToolInput(input)).toEqual({
      preview: raw.slice(0, 199),
      length: raw.length,
    });
    expect(readUnparsedToolInput({})).toBeUndefined();
    expect(readUnparsedToolInput(normalizeModelToolInput("null", { source: "streamText" }))).toBe(
      undefined,
    );
  });

  it.each([
    { input: undefined, name: "missing input" },
    { input: "", name: "empty string" },
    // 只含空白与空串同样是“没给参数”，不打解析失败标记（toEqual 会比较 symbol 键）。
    { input: " \n\t", name: "whitespace-only string" },
  ])("degrades $name to an empty object without a parse warning", ({ input }) => {
    const warn = vi.fn();

    expect(
      normalizeModelToolInput(input, {
        logger: testLogger(warn),
        source: "streamText",
        toolName: "Read",
      }),
    ).toEqual({});
    expect(warn).not.toHaveBeenCalled();
  });
});
function testLogger(warn: ReturnType<typeof vi.fn>) {
  return {
    child: vi.fn(),
    debug: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warn,
  } as never;
}
