import { describe, expect, it } from "vitest";
import { parseMcpAppsHostOptions } from "../scripts/mcp-apps-host-options.mjs";

describe("MCP App formal regression selection", () => {
  it("selects only the approved readiness case and preserves its artifact path", () => {
    expect(
      parseMcpAppsHostOptions(["--session-ready-only", "--output-dir", "path with spaces"]),
    ).toEqual({ modes: ["session-ready"], outputDir: "path with spaces", reuseAgentBuild: false });
  });

  it("keeps the existing managed regression group", () => {
    expect(parseMcpAppsHostOptions(["--managed-only", "--reuse-agent-build"])).toEqual({
      modes: ["interaction", "managed", "managed-empty"],
      outputDir: undefined,
      reuseAgentBuild: true,
    });
  });

  it.each([
    ["--session-ready-only", "--managed-only"],
    ["--session-redy-only"],
    ["--session-ready-only", "--output-dir"],
    ["--session-ready-only", "--output-dir", ""],
  ])("rejects ambiguous or invalid selection instead of running the full suite: %j", (...args) => {
    expect(() => parseMcpAppsHostOptions(args)).toThrow();
  });
});
