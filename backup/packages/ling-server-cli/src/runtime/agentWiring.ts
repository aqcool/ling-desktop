import { access } from "node:fs/promises";
import { join } from "node:path";

export interface BundledAgentWiring {
  LING_AGENT_SERVER_COMMAND: string;
  LING_AGENT_SERVER_ARGS_JSON: string;
}

export function createReleaseAgentWiring(
  runtimeRoot: string,
  runtimeNode: string,
  env: Record<string, string | undefined>,
): BundledAgentWiring | null {
  if (env.LING_AGENT_SERVER_COMMAND?.trim()) return null;
  return {
    LING_AGENT_SERVER_COMMAND: runtimeNode,
    LING_AGENT_SERVER_ARGS_JSON: JSON.stringify([join(runtimeRoot, "ling.cjs"), "--stdio"]),
  };
}

// Pi 直接解析 --stdio，开发与发行入口共用参数，不能再传已移除的 CLI 子命令。
export async function resolveBundledAgentWiring(
  entryDir: string,
  env: Record<string, string | undefined>,
): Promise<BundledAgentWiring | null> {
  const wiring = createReleaseAgentWiring(entryDir, process.execPath, env);
  if (!wiring) return null;
  try {
    await access(join(entryDir, "ling.cjs"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  return wiring;
}
