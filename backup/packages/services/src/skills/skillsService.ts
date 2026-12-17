import { lstat, readFile, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { getAgentDir, loadSkills, stripFrontmatter } from "@earendil-works/pi-coding-agent";
import {
  piSkillSource,
  type SkillMetadata,
  type SkillsListResult,
  type SkillSummary,
} from "@ling/shared";
import type { ISkillsService } from "./skills.js";
import { piSkillResources, skillRoot, writeSkillStates } from "./piSkills.js";

async function readSkillMetadata(skillPath: string): Promise<SkillMetadata | undefined> {
  const metaPath = join(dirname(skillPath), "_meta.json");
  const raw = await readFile(metaPath, "utf-8").catch(() => null);
  if (!raw) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return undefined;
    }
    const metadata: SkillMetadata = {};
    if (typeof parsed.slug === "string" && parsed.slug.trim().length > 0) {
      metadata.slug = parsed.slug.trim();
    }
    if (typeof parsed.version === "string" && parsed.version.trim().length > 0) {
      metadata.version = parsed.version.trim();
    }
    if (typeof parsed.ownerId === "string" && parsed.ownerId.trim().length > 0) {
      metadata.ownerId = parsed.ownerId.trim();
    }
    if (typeof parsed.publishedAt === "number" && Number.isFinite(parsed.publishedAt)) {
      metadata.publishedAt = parsed.publishedAt;
    }
    return Object.keys(metadata).length > 0 ? metadata : undefined;
  } catch {
    // _meta.json 是 skill 安装器的附加信息，损坏时不应影响 SKILL.md 本体展示。
    return undefined;
  }
}
// 只允许删除独立的一级技能。目录软链只解除链接，不能沿根目录软链删除外部文件。
async function deletionTarget(path: string, workspace?: string) {
  const folder = dirname(path);
  const root = dirname(folder);
  if (
    basename(path) !== "SKILL.md" ||
    ![skillRoot(workspace), join(workspace || homedir(), ".agents", "skills")].includes(root)
  )
    return;
  if ((await lstat(dirname(root))).isSymbolicLink() || (await lstat(root)).isSymbolicLink()) return;
  if ((await lstat(folder)).isSymbolicLink()) return folder;
  if ((await lstat(path)).isFile()) return folder;
}

export function createSkillsService(options?: { isDesktopRuntime?: boolean }): ISkillsService {
  const userScopeAvailable = options?.isDesktopRuntime ?? Boolean(process.env.LING_PROCESS_LABEL);
  async function discover(cwd: string) {
    const result: SkillsListResult = {
      skills: [],
      diagnostics: [],
      capability: userScopeAvailable
        ? { userScopeAvailable }
        : { userScopeAvailable, userScopeReason: "desktop_only" },
    };
    const resources = await piSkillResources(cwd);
    const sources = new Map<string, (typeof resources)[number]>();
    for (const resource of resources) {
      if (!userScopeAvailable && resource.metadata.scope !== "project") continue;
      // 单项解析保留已停用和同名条目，聊天则交由 Pi 统一决定优先级。
      const { skills, diagnostics } = loadSkills({
        cwd,
        agentDir: getAgentDir(),
        skillPaths: [resource.path],
        includeDefaults: false,
      });
      for (const diagnostic of diagnostics) {
        result.diagnostics.push({
          severity: "warning",
          code: "skill_invalid_frontmatter",
          message: diagnostic.message,
          path: diagnostic.path,
        });
      }
      for (const { name, description, filePath } of skills) {
        const source = piSkillSource(filePath, resource.metadata);
        if (sources.has(source.id)) continue;
        try {
          const body = stripFrontmatter(await readFile(filePath, "utf8")).trim();
          const deletable =
            source.scope !== "plugin" &&
            !!(await deletionTarget(filePath, source.scope === "workspace" ? cwd : undefined));
          const skill: SkillSummary = {
            ...source,
            name,
            description,
            body,
            enabled: resource.enabled,
            path: filePath,
            deletable,
            metadata: await readSkillMetadata(filePath),
          };
          sources.set(skill.id, resource);
          result.skills.push(skill);
        } catch {
          result.diagnostics.push({
            code: "skill_read_failed",
            severity: "warning",
            message: "Failed to read Pi skill",
            path: filePath,
          });
        }
      }
    }
    return { result, sources };
  }
  async function editable({ workspacePath, skillId }: { workspacePath: string; skillId: string }) {
    const { result, sources } = await discover(workspacePath);
    const skill = result.skills.find((item) => item.id === skillId);
    const resource = sources.get(skillId);
    if (!skill || !resource || skill.scope === "plugin")
      throw new Error("Pi skill unavailable or managed by a package");
    return { skill, resource, workspace: skill.scope === "workspace" ? workspacePath : undefined };
  }
  return {
    async list({ workspacePath }) {
      return (await discover(workspacePath)).result;
    },
    async setEnabled(params) {
      const { resource, workspace } = await editable(params);
      await writeSkillStates(
        [{ path: resource.path, baseDir: resource.metadata.baseDir, enabled: params.enabled }],
        workspace,
      );
    },
    async deleteSkill(params) {
      const { skill, workspace } = await editable(params);
      const target = await deletionTarget(skill.path, workspace);
      if (!target) throw new Error("Cannot remove this Pi skill");
      await rm(target, { recursive: true });
    },
  };
}
