import {
  CONFIG_DIR_NAME,
  DefaultPackageManager,
  getAgentDir,
  ProjectTrustStore,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";
import { basename, dirname, join, normalize, relative } from "node:path";

export function skillRoot(workspace?: string) {
  return join(workspace ? join(workspace, CONFIG_DIR_NAME) : getAgentDir(), "skills");
}

function skillSettings(cwd?: string) {
  const agentDir = getAgentDir();
  const projectTrusted = !!cwd && new ProjectTrustStore(agentDir).get(cwd) === true;
  return SettingsManager.create(cwd || agentDir, agentDir, { projectTrusted });
}

export async function piSkillResources(cwd?: string) {
  const agentDir = getAgentDir();
  const settingsManager = skillSettings(cwd);
  const manager = new DefaultPackageManager({
    cwd: cwd || agentDir,
    agentDir,
    settingsManager,
    commandOutput: "capture",
  });
  const { skills } = await manager.resolve(async () => "skip");
  return skills;
}

interface SkillChange {
  path: string;
  baseDir?: string;
  enabled: boolean;
}

let writing = Promise.resolve();
export function writeSkillStates(changes: SkillChange[], workspace?: string) {
  // Pi 写回整个 skills 数组。串行读取和写入，避免同步导入与设置开关相互覆盖。
  const task = writing.then(async () => {
    const manager = skillSettings(workspace);
    if (workspace && !manager.isProjectTrusted()) throw new Error("Untrusted Pi project");
    if (manager.drainErrors().length) throw new Error("Invalid Pi settings");
    const settings = workspace ? manager.getProjectSettings() : manager.getGlobalSettings();
    let rules = settings.skills ?? [];
    if (!Array.isArray(rules) || !rules.every((rule) => typeof rule === "string"))
      throw new Error("Invalid Pi skill paths");
    for (const { path, baseDir, enabled } of changes) {
      const base = baseDir ?? dirname(skillRoot(workspace));
      const exact = new Set([path, relative(base, path)]);
      if (basename(path) === "SKILL.md") {
        exact.add(dirname(path));
        exact.add(relative(base, dirname(path)));
      }
      rules = rules.filter((rule) => !(/^[+-]/.test(rule) && exact.has(normalize(rule.slice(1)))));
      // .agents 与 .pi 下可能有同名技能，绝对路径只命中当前条目。
      rules.push((enabled ? "+" : "-") + path.replaceAll("\\", "/"));
    }
    if (workspace) manager.setProjectSkillPaths(rules);
    else manager.setSkillPaths(rules);
    await manager.flush();
    if (manager.drainErrors().length) throw new Error("Failed to save Pi settings");
  });
  writing = task.catch(() => {});
  return task;
}
