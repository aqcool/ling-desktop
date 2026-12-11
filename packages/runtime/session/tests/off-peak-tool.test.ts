import { describe, expect, it } from "vitest";
import { createToolRegistry } from "../src/tool/index.js";
import { registerBuiltInTools } from "../src/tool/handlers/index.js";

describe("retired idle-time tools", () => {
  it("does not register idle-time tools even when an older caller passes the flag", () => {
    const registry = createToolRegistry();
    const legacyOptions = { includeOffPeak: true, includeDynamicWorkflow: true };
    registerBuiltInTools(registry, legacyOptions);

    expect(registry.has("OffPeakCreate")).toBe(false);
    expect(registry.has("OffPeakList")).toBe(false);
    expect(registry.has("CreateWorkflow")).toBe(true);
  });
});
