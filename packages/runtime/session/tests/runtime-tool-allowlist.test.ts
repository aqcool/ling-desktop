import { RESPOND_TO_COORDINATOR_TOOL_NAME } from "@ling/contracts";

import { describe, expect, it } from "vitest";

import { resolveBuiltInToolAllowlist } from "../src/runtime/helpers/tool-allowlist.js";

import type { SessionConfig } from "../src/runtime/types.js";

function config(patch: Partial<SessionConfig>): SessionConfig {
  return patch as SessionConfig;
}

describe("resolveBuiltInToolAllowlist", () => {
  it("adds RespondToCoordinator to a custom child allowlist", () => {
    expect(
      resolveBuiltInToolAllowlist(
        config({
          taskType: "subagent_child",
          toolAllowlist: ["Read"],
        }),
      ),
    ).toEqual(["Read", RESPOND_TO_COORDINATOR_TOOL_NAME]);
  });

  it("keeps an unrestricted general child allowlist unrestricted", () => {
    expect(resolveBuiltInToolAllowlist(config({ taskType: "subagent_child" }))).toBeUndefined();
  });

  it("keeps a custom main allowlist unchanged", () => {
    expect(resolveBuiltInToolAllowlist(config({ toolAllowlist: ["Read"] }))).toEqual(["Read"]);
  });
});

// workflow_child 强制 yolo 且交互事件不镜像到父会话，CreateWorkflow 的 alwaysAsk 会在
// child 里发出无人可见的确认请求（见 docs/dynamic-workflow/launch.md「Recorded exceptions」）。
// SaveWorkflow 因同一个根因入列：它也声明了 alwaysAsk。ResumeWorkflowRun 同根因入列
//（2026-08-29）：恢复一个 run 等于重新执行整块脚本，它的 alwaysAsk 在 child 里同样无窗可弹。
// ResolveWorkflowQuestion 是第四条，守的是另一条不变式（tools/ling-cli/packages/dynamic-workflow/docs/execution-engine.md）：
// 升级问答里作答权只属于创建工作流的那一方，child 不得替它拍板。
