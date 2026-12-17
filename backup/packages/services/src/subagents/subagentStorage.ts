import { CONFIG_DIR_NAME, getAgentDir } from "@earendil-works/pi-coding-agent";
import { homedir } from "node:os";
import { join } from "node:path";

export interface SubagentStorageOptions {
  homeDir?: string;
}

export function resolveUserHomeDir(options?: SubagentStorageOptions): string {
  if (options?.homeDir && options.homeDir.trim().length > 0) {
    return options.homeDir;
  }
  const envHome = process.env.HOME?.trim() || process.env.USERPROFILE?.trim();
  return envHome && envHome.length > 0 ? envHome : homedir();
}

export async function resolveUserSubagentRoot(_options?: SubagentStorageOptions) {
  return join(getAgentDir(), "agents");
}
export function resolveWorkspaceSubagentRoot(workspacePath: string) {
  return join(workspacePath, CONFIG_DIR_NAME, "agents");
}
export async function resolveSubagentStateFile(_options?: SubagentStorageOptions) {
  return join(getAgentDir(), "desktop-agents.json");
}
