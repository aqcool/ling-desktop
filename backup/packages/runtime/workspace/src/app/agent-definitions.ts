import { normalizeAgentProfiles } from "@ling/session-runtime";
import type { LingAppOptions } from "./types.js";
import { loadPiAgents } from "../subagents.js";
export function createAgentDefinitions(options: LingAppOptions, cwd: string) {
  return async (input: Parameters<NonNullable<LingAppOptions["readSubagentRuntimeConfig"]>>[0]) => {
    const snapshot = await options.readSubagentRuntimeConfig?.(input);
    const profiles = await loadPiAgents(cwd, options.env?.PI_CODING_AGENT_DIR, snapshot);
    return {
      activeAgents: normalizeAgentProfiles([
        ...(options.runtimeConfig?.subagents?.profiles ?? []),
        ...profiles,
      ]),
    };
  };
}
