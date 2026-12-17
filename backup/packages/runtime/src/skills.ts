import { readFile } from "node:fs/promises";
import {
  DefaultPackageManager,
  getAgentDir,
  loadSkills,
  ProjectTrustStore,
  SettingsManager,
  stripFrontmatter,
  type Skill,
} from "@earendil-works/pi-coding-agent";
import { piSkillSource, type LingSkillReferenceCatalogEntry } from "@ling/shared";

// 只解析已安装的资源。浏览建议时不能安装包或运行第三方扩展。
export async function resolvePiSkills(
  cwd: string,
  agentDir: string,
  settingsManager: SettingsManager,
) {
  const manager = new DefaultPackageManager({
    cwd,
    agentDir,
    settingsManager,
    commandOutput: "capture",
  });
  const { skills: resources } = await manager.resolve(async () => "skip");
  const active = resources.filter((resource) => resource.enabled);
  const { skills } = loadSkills({
    cwd,
    agentDir,
    skillPaths: active.map((resource) => resource.path),
    includeDefaults: false,
  });
  return { skills, active };
}

export async function listPiSkills(
  cwd: string,
  agentDir = getAgentDir(),
): Promise<LingSkillReferenceCatalogEntry[]> {
  const projectTrusted = new ProjectTrustStore(agentDir).get(cwd) === true;
  const settings = SettingsManager.create(cwd, agentDir, { projectTrusted });
  const { skills, active } = await resolvePiSkills(cwd, agentDir, settings);
  return skills.map(({ name, description, filePath, baseDir }) => {
    const resource = active.find((item) => item.path === filePath || item.path === baseDir);
    const { id, scope, ownerScope, pluginName } = piSkillSource(filePath, resource?.metadata);
    return {
      id,
      name,
      description,
      path: filePath,
      enabled: true,
      scope,
      ...(pluginName ? { pluginName, ownerScope } : {}),
    };
  });
}

// 桌面选择器携带路径。只按 Pi 本轮已加载的技能匹配，不能把消息中的路径当作文件读取。
export async function expandSkillMentions(text: string, skills: readonly Skill[]) {
  if (!text.includes("$") || text.startsWith("/skill:")) return text;
  const selected = new Set<Skill>();
  // 按匹配位置移除引用，全局替换会误删同一条消息里代码示例中的同名链接。
  const token = /`{3}[\s\S]*?`{3}|`[^`\n]*`|\[\$([\w.-]+)\]\(|(?<!\S)\$([\w.-]+)(?=\s|$)/g;
  let args = "";
  let cursor = 0;
  for (const match of text.matchAll(token)) {
    const [raw, linked, bare] = match;
    if (match.index < cursor || (!linked && !bare)) continue;
    const skill = skills.find((item) => item.name === (linked ?? bare));
    if (!skill) continue;
    let end = match.index + raw.length;
    if (linked) {
      const suffix = skill.filePath.replaceAll("\\", "\\\\").replaceAll(">", "\\>") + ")";
      if (!text.startsWith(suffix, end)) continue;
      end += suffix.length;
    }
    selected.add(skill);
    args += text.slice(cursor, match.index);
    cursor = end;
  }
  const [first, ...others] = selected;
  if (!first) return text;
  args += text.slice(cursor);
  // Pi 每条消息只展开开头的一条 /skill 指令，其余引用沿用相同的上下文格式。
  const extra = await Promise.all(
    others.map(async (skill) => {
      const body = stripFrontmatter(await readFile(skill.filePath, "utf8")).trim();
      return `<skill name="${skill.name}" location="${skill.filePath}">\nReferences are relative to ${skill.baseDir}.\n\n${body}\n</skill>`;
    }),
  );
  return "/skill:" + first.name + " " + [...extra, args.trim()].join("\n\n");
}
