import { describe, expect, it, vi } from "vitest";
import {
  buildTurnToolDisallowlist,
  resolveTurnOffPeakTaskId,
  startPromptTurn,
} from "../src/zcode-protocol-v4/commands/prompt-turn.js";
import { createFakeApp } from "./helpers/fake-zcode-app.js";
import type { V4SessionRecordView } from "../src/zcode-protocol-v4/commands/types.js";

describe("buildTurnToolDisallowlist (off-peak, D49)", () => {
  it("automation 轮只隐藏三个 cron 写工具，不隐藏 OffPeakCreate（D49-3 反向断言）", () => {
    const tools = buildTurnToolDisallowlist({ automationId: "automation-1" });
    expect(tools).not.toContain("SendMessage");
    expect(tools).toEqual(expect.arrayContaining(["CronCreate", "CronUpdate", "CronDelete"]));
    expect(tools).not.toContain("OffPeakCreate");
    expect(tools).not.toContain("Workflow");
  });

  it("闲时轮隐藏 OffPeakCreate 与工作流执行入口，SendMessage 可用，OffPeakList 与 cron 工具不受影响", () => {
    const tools = buildTurnToolDisallowlist({ offPeakTaskId: "offpeak-1" });
    expect(tools).toEqual([
      "OffPeakCreate",
      "Workflow",
      "CreateWorkflow",
      "AmendWorkflow",
      "ResumeWorkflowRun",
      "EvalWorkflowSnippet",
    ]);
  });

  it("闲时轮合并调用方已有 denylist（host 派发同时带 CronCreate，D45+D49）", () => {
    const tools = buildTurnToolDisallowlist({
      offPeakTaskId: "offpeak-1",
      toolDisallowlist: ["CronCreate"],
    });
    expect(tools).toEqual(expect.arrayContaining(["CronCreate", "OffPeakCreate", "Workflow"]));
    expect(tools).toHaveLength(7);
  });

  it("普通用户轮不追加任何隐藏", () => {
    expect(buildTurnToolDisallowlist({})).toBeUndefined();
  });
});

describe("resolveTurnOffPeakTaskId", () => {
  it("显式 offPeakTaskId 优先", () => {
    expect(resolveTurnOffPeakTaskId({ offPeakTaskId: "offpeak-1", inputId: "whatever" })).toBe(
      "offpeak-1",
    );
  });

  it("续跑 inputId 前缀兜底（offpeak-<uuid>:resume:<uuid>）", () => {
    expect(resolveTurnOffPeakTaskId({ inputId: "offpeak-abc:resume:def" })).toBe("offpeak-abc");
  });

  it("普通与 automation inputId 不误判", () => {
    expect(resolveTurnOffPeakTaskId({ inputId: "user-input-1" })).toBeUndefined();
    expect(resolveTurnOffPeakTaskId({ inputId: "automation-1:run:x" })).toBeUndefined();
    // 裸前缀（无 id 主体）不算有效身份。
    expect(resolveTurnOffPeakTaskId({ inputId: "offpeak-" })).toBeUndefined();
  });
});

describe("retired idle-time execution", () => {
  it("rejects a legacy dispatch before changing session persistence or admitting input", async () => {
    const sendInput = vi.fn();
    const record = {
      app: createFakeApp(undefined, { sendInput }),
      workspace: { workspacePath: "/test/workspace" },
      persistence: "deferred",
    } as V4SessionRecordView;

    await expect(startPromptTurn({ getRecord: () => record }, record, {
      content: "Finish the old task",
      inputId: "legacy-dispatch",
      offPeakTaskId: "offpeak-1",
    })).rejects.toMatchObject({ reasonCode: "idleTimeTaskRetired" });
    expect(sendInput).not.toHaveBeenCalled();
    expect(record.persistence).toBe("deferred");
  });
});
