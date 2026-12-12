import type { ModelToolContract } from "../deps.js";
import type { SessionContext } from "../internal.js";
import { resolveEmbeddedSearchBranchCapability } from "../../embedded-search/capability.js";
import { resolveBuiltInToolAllowlist } from "../helpers/tool-allowlist.js";
import { isToolNameDisallowed } from "../../tool/tool-visibility.js";

export function resolveRuntimeEmbeddedSearchEnabled(runtime: SessionContext): boolean {
  const builtInToolAllowlist = resolveBuiltInToolAllowlist(runtime.config);
  const decision = resolveEmbeddedSearchBranchCapability({
    // bashAvailable 的含义是「Bash 最终会被注册」，所以要和注册时用同一份 resolved 名单。
    // 现在的结构性禁用里没有 Bash，这里的结果不变；用同一个 helper 是为了以后名单变化时两边不漂移。
    bashAvailable:
      (builtInToolAllowlist === undefined || builtInToolAllowlist.includes("Bash")) &&
      !isToolNameDisallowed("Bash", runtime.config.toolDisallowlist),
  });
  return decision.useEmbeddedSearchBranch;
}

export function filterEmbeddedSearchRuntimeVisibleTools(
  runtime: SessionContext,
  tools: ModelToolContract[],
): ModelToolContract[] {
  if (!resolveRuntimeEmbeddedSearchEnabled(runtime)) return tools;
  return tools.filter((tool) => tool.name !== "Glob" && tool.name !== "Grep");
}
