import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { CONFIG_DIR_NAME, getAgentDir, ProjectTrustStore } from "@earendil-works/pi-coding-agent";
import { parseRuntimeSubagentConfig } from "./runtime-subagents/index.js";
import type { AgentProfile, SubagentRuntimeConfig } from "@ling/shared";
export async function loadPiAgents(
  cwd: string,
  agentDir = getAgentDir(),
  snapshot?: SubagentRuntimeConfig,
): Promise<AgentProfile[]> {
  const trusted = new ProjectTrustStore(agentDir).get(cwd) === true;
  if (snapshot)
    return snapshot.kind === "ready"
      ? snapshot.profiles.filter((profile) => profile.source === "user" || trusted)
      : [];
  const roots = [{ path: join(agentDir, "agents"), source: "user" as const }];
  const directories = [
    ...roots,
    ...(trusted
      ? [{ path: join(cwd, CONFIG_DIR_NAME, "agents"), source: "project" as const }]
      : []),
  ];
  const documents = (
    await Promise.all(
      directories.map(async ({ path: root, source }) =>
        Promise.all(
          (await listMarkdownFiles(root)).map(async (path) => ({
            source,
            path,
            content: await readFile(path, "utf8"),
          })),
        ),
      ),
    )
  ).flat();
  const raw = await readFile(join(agentDir, "desktop-agents.json"), "utf8").catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return "{}";
      throw error;
    },
  );
  const state = JSON.parse(raw);
  return parseRuntimeSubagentConfig({
    documents,
    state: {
      disabledAgentIds: state.disabledAgentIds ?? [],
      pluginAgentModelSelectionOverrides: {},
    },
  }).profiles;
}
async function listMarkdownFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true }).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return [];
      throw error;
    },
  );
  const result: string[] = [];
  for (const entry of entries) {
    const path = join(root, entry.name);
    // 与 Host / Settings 一致，只加载根目录直接文件；插件使用独立发现入口。
    if (entry.isFile() && /\.(md|markdown)$/iu.test(entry.name)) {
      result.push(path);
    }
  }
  return result.sort((left, right) => left.localeCompare(right));
}
