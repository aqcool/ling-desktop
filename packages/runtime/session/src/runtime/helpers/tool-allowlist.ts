import { RESPOND_TO_COORDINATOR_TOOL_NAME } from "@ling/contracts";
import type { SessionConfig } from "../types.js";

import { normalizeToolNameAlias } from "../../tool/tool-visibility.js";

/**
 * Agent 是否总在后台运行（07-subagent.md「Ling 当前实现」）。缺席即开启，只有显式 false 回到旧形态。
 * 与上面的灰度门同理收在这里：两个注册入口必须用同一规则，否则分支刷新会把 Agent 换成另一种形态。
 */
export function resolveRuntimeAgentAlwaysBackground(config: SessionConfig): boolean {
  return config.subagents?.alwaysBackground !== false;
}

export function resolveBuiltInToolAllowlist(config: SessionConfig): readonly string[] | undefined {
  return appendChildControlTool(config, normalizeBuiltInToolAllowlist(config.toolAllowlist));
}

function appendChildControlTool(
  config: SessionConfig,
  allowlist: readonly string[] | undefined,
): readonly string[] | undefined {
  if (!allowlist) {
    return allowlist;
  }

  if (config.taskType === "subagent_child") {
    if (allowlist.includes(RESPOND_TO_COORDINATOR_TOOL_NAME)) {
      return allowlist;
    }
    return [...allowlist, RESPOND_TO_COORDINATOR_TOOL_NAME];
  }

  return allowlist;
}

function normalizeBuiltInToolAllowlist(
  allowlist: readonly string[] | undefined,
): readonly string[] | undefined {
  return allowlist?.map((toolName) => normalizeToolNameAlias(toolName));
}
