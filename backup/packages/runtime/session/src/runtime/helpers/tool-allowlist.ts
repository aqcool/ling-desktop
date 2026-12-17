import { RESPOND_TO_COORDINATOR_TOOL_NAME } from "@ling/contracts";
import type { SessionConfig } from "../types.js";

import { normalizeToolNameAlias } from "../../tool/tool-visibility.js";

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
