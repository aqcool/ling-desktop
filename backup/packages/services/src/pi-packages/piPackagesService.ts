import { searchGallery, npmPackageName } from "./gallery.js";
import { isPiPackageEnabled } from "@ling/shared/pi-resources";
import { createHash } from "node:crypto";
import { atomicWritePrivateTextFile, withFileLock } from "@ling/shared/node";
import { Emitter } from "@ling/rpc";
import { lstat, readFile, rm } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import {
  type PackageSource,
  DefaultPackageManager,
  ProjectTrustStore,
  SettingsManager,
  getAgentDir,
  parseFrontmatter,
  loadSkills,
} from "@earendil-works/pi-coding-agent";
import { createServiceLogger } from "../logger/serviceLogger.js";
import type {
  IPiPackagesService,
  PiInstalledPackage,
  PiInstalledPackagesResult,
  PiPackageMutationResult,
  PiPackageUpdateInfo,
} from "./contract.js";

const logger = createServiceLogger("pi-packages");
const GALLERY_TIMEOUT_MS = 12_000;
const MAX_README_BYTES = 1024 * 1024;

function npmBaseUrl(name: string, version?: string) {
  if (
    !npmPackageName.test(name) ||
    !version ||
    !/^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(version)
  )
    return;
  return `https://cdn.jsdelivr.net/npm/${name}@${version}/`;
}

function derivePackageNameFromSource(source: string): string {
  const trimmed = source.trim();
  if (trimmed.startsWith("npm:")) {
    const rest = trimmed.slice(4);
    const atIndex = rest.startsWith("@") ? rest.indexOf("@", 1) : rest.indexOf("@");
    return atIndex > 0 ? rest.slice(0, atIndex) : rest;
  }
  if (trimmed.startsWith("git:") || /^https?:\/\//i.test(trimmed)) {
    const cleaned = trimmed
      .replace(/^git:/i, "")
      .replace(/\.git(?:@.*)?$/i, "")
      .replace(/@[^/]+$/, "");
    return cleaned.split("/").filter(Boolean).pop() ?? trimmed;
  }
  return basename(trimmed) || trimmed;
}

function normalizeRepositoryUrl(repo: unknown): string | undefined {
  if (typeof repo === "string" && repo.trim()) {
    return repo.replace(/^git\+/, "").replace(/\.git$/, "");
  }
  if (repo && typeof repo === "object" && "url" in repo && typeof repo.url === "string") {
    return repo.url.replace(/^git\+/, "").replace(/\.git$/, "");
  }
  return undefined;
}

function normalizeAuthor(author: unknown): string | undefined {
  if (typeof author === "string" && author.trim()) return author.trim();
  if (author && typeof author === "object" && "name" in author && typeof author.name === "string") {
    return author.name.trim() || undefined;
  }
  return undefined;
}

async function inspectInstalledPackage(
  source: string,
  scope: "user" | "project",
  filtered: boolean,
  installedPath: string | undefined,
): Promise<Omit<PiInstalledPackage, "enabled">> {
  const fallbackName = derivePackageNameFromSource(source);
  if (!installedPath) {
    return { source, scope, filtered, name: fallbackName };
  }
  try {
    const raw = await readFile(join(installedPath, "package.json"), "utf8");
    const manifest = JSON.parse(raw) as Record<string, unknown>;
    return {
      source,
      scope,
      filtered,
      installedPath,
      name:
        typeof manifest.name === "string" && manifest.name.trim() ? manifest.name : fallbackName,
      displayName:
        typeof manifest.displayName === "string" ? manifest.displayName.trim() : undefined,
      version: typeof manifest.version === "string" ? manifest.version : undefined,
      description: typeof manifest.description === "string" ? manifest.description : undefined,
      author: normalizeAuthor(manifest.author),
      homepage: typeof manifest.homepage === "string" ? manifest.homepage : undefined,
      repository: normalizeRepositoryUrl(manifest.repository),
    };
  } catch {
    return { source, scope, filtered, installedPath, name: fallbackName };
  }
}

export function createPiPackagesService(options?: { agentDir?: string }): IPiPackagesService {
  const changes = new Emitter<{ removedSources?: string[] }>();
  const resolveAgentDir = () => options?.agentDir ?? getAgentDir();

  function createManager(workspacePath?: string) {
    const agentDir = resolveAgentDir();
    const cwd = workspacePath?.trim() || process.cwd();
    const projectTrusted = workspacePath?.trim()
      ? new ProjectTrustStore(agentDir).get(cwd) === true
      : false;
    const settingsManager = SettingsManager.create(cwd, agentDir);
    const manager = new DefaultPackageManager({
      cwd,
      agentDir,
      settingsManager,
      commandOutput: "capture",
    });
    return { agentDir, cwd, projectTrusted, manager, settingsManager };
  }

  async function readInstalled(
    workspacePath?: string,
    resources?: "commands" | "details",
  ): Promise<PiInstalledPackagesResult> {
    const { agentDir, projectTrusted, manager, settingsManager } = createManager(workspacePath);
    const readScope = (scope: "user" | "project", entries: PackageSource[] = []) =>
      entries.map(async (entry) => {
        const source = typeof entry === "string" ? entry : entry.source;
        const pkg = await inspectInstalledPackage(
          source,
          scope,
          typeof entry !== "string",
          manager.getInstalledPath(source, scope),
        );
        return { ...pkg, enabled: isPiPackageEnabled(entry) };
      });
    const packages: PiInstalledPackage[] = await Promise.all([
      ...readScope("user", settingsManager.getGlobalSettings().packages),
      ...readScope("project", settingsManager.getProjectSettings().packages),
    ]);
    if (resources && packages.length) {
      // 清单可以指向目录或通配符。按 Pi 实际解析的文件归属展示，浏览时不安装或执行插件。
      const resolver = new DefaultPackageManager({
        cwd: workspacePath || agentDir,
        agentDir,
        commandOutput: "capture",
        settingsManager: SettingsManager.create(workspacePath || agentDir, agentDir, {
          projectTrusted,
        }),
      });
      const paths = await resolver.resolve(async () => "skip");
      await Promise.all(
        packages.map(async (pkg) => {
          if (pkg.scope === "project" && !projectTrusted) return;
          const belongs = ({ metadata }: (typeof paths.skills)[number]) =>
            metadata.origin === "package" &&
            metadata.source === pkg.source &&
            metadata.scope === pkg.scope;
          const read = async (
            path: string,
            enabled: boolean,
            skill?: { name: string; description: string },
          ) => {
            try {
              const { frontmatter, body } = parseFrontmatter(await readFile(path, "utf8"));
              return [
                {
                  name: skill?.name ?? basename(path, ".md"),
                  description:
                    skill?.description ??
                    (typeof frontmatter.description === "string"
                      ? frontmatter.description
                      : body.trim().split("\n")[0]!.slice(0, 100)),
                  body: resources === "details" ? body.trim() : "",
                  enabled,
                },
              ];
            } catch {
              return [];
            }
          };
          const skills =
            resources === "commands"
              ? []
              : paths.skills.filter(belongs).flatMap(({ path, enabled }) =>
                  loadSkills({
                    cwd: workspacePath || agentDir,
                    agentDir,
                    skillPaths: [path],
                    includeDefaults: false,
                  }).skills.map((skill) => read(skill.filePath, enabled, skill)),
                );
          const prompts = paths.prompts
            .filter(belongs)
            .map(({ path, enabled }) => read(path, enabled));
          pkg.resources = {
            extensions: paths.extensions.filter(belongs).length,
            themes: paths.themes.filter(belongs).length,
            skills: (await Promise.all(skills)).flat(),
            prompts: (await Promise.all(prompts)).flat(),
          };
        }),
      );
    }
    return { packages, projectTrusted, agentDir };
  }

  return {
    onDidChangePackages: changes.event,
    searchGallery,

    async listInstalled(params): Promise<PiInstalledPackagesResult> {
      return readInstalled(params?.workspacePath, params?.resources);
    },

    async readReadme(target, locale) {
      const files = locale.startsWith("zh") ? ["README.zh-CN.md", "README.md"] : ["README.md"];
      if ("scope" in target) {
        const { source, scope } = target;
        const { projectTrusted, manager, settingsManager } = createManager(target.workspacePath);
        const settings =
          scope === "user"
            ? settingsManager.getGlobalSettings()
            : scope === "project" && projectTrusted
              ? settingsManager.getProjectSettings()
              : null;
        if (!settings?.packages?.some((p) => (typeof p === "string" ? p : p.source) === source))
          return null;
        const dir = manager.getInstalledPath(source, scope);
        if (!dir) return null;
        for (const file of files) {
          const path = join(dir, file);
          const stat = await lstat(path).catch(() => null);
          if (!stat?.isFile() || stat.size > MAX_README_BYTES) continue;
          const markdown = await readFile(path, "utf8").catch(() => null);
          if (!markdown?.trim()) continue;
          if (!source.startsWith("npm:")) return { markdown };
          const pkg = await inspectInstalledPackage(source, scope, false, dir);
          return { markdown, baseUrl: npmBaseUrl(pkg.name, pkg.version) };
        }
        return null;
      }

      const baseUrl = npmBaseUrl(target.name, target.version);
      if (!baseUrl) return null;
      const signal = AbortSignal.timeout(GALLERY_TIMEOUT_MS);
      try {
        for (const file of files) {
          const response = await fetch(baseUrl + file, { signal, redirect: "error" });
          if (!response.ok || !response.body) {
            await response.body?.cancel();
            if (response.status === 404) continue;
            return null;
          }
          const chunks: Uint8Array[] = [];
          let bytes = 0;
          for await (const chunk of response.body) {
            bytes += chunk.byteLength;
            if (bytes > MAX_README_BYTES) return null;
            chunks.push(chunk);
          }
          const markdown = Buffer.concat(chunks).toString("utf8");
          if (markdown.trim()) return { markdown, baseUrl };
        }
      } catch {
        // 文档不可用时保留市场简介和安装操作。
      }
      return null;
    },

    async setPackageEnabled({ scope, source, workspacePath, enabled }) {
      if (typeof enabled !== "boolean" || (scope !== "user" && scope !== "project"))
        throw new Error("Invalid package choice");
      const dir = join(resolveAgentDir(), "desktop-package-filters");
      await withFileLock(join(dir, "settings"), async () => {
        const { cwd, settingsManager, projectTrusted } = createManager(workspacePath);
        const project = scope === "project";
        if (project && !projectTrusted) throw new Error("Untrusted project");
        const entries =
          (project ? settingsManager.getProjectSettings() : settingsManager.getGlobalSettings())
            .packages ?? [];
        const index = entries.findIndex((p) => (typeof p === "string" ? p : p.source) === source);
        const current = entries[index];
        if (!current || settingsManager.drainErrors().length) throw new Error("Check Pi settings");
        if (isPiPackageEnabled(current) === enabled) return;
        // Pi 的 autoload=false 仍会执行显式匹配项。仅备份自定义筛选，启停状态始终取自 Pi。
        const file = join(
          dir,
          createHash("sha256")
            .update(JSON.stringify([scope, project ? cwd : null, source]))
            .digest("hex"),
        );
        if (enabled) {
          const saved = await readFile(file, "utf8").catch((e) => {
            if (e.code !== "ENOENT") throw e;
            return null;
          });
          const previous = saved && JSON.parse(saved);
          entries[index] = previous?.source === source ? previous : source;
        } else {
          if (typeof current !== "string")
            await atomicWritePrivateTextFile(file, JSON.stringify(current));
          else await rm(file, { force: true });
          entries[index] = { source, autoload: false };
        }
        if (project) settingsManager.setProjectPackages(entries);
        else settingsManager.setPackages(entries);
        await settingsManager.flush();
        if (settingsManager.drainErrors().length) throw new Error("Could not save Pi settings");
        changes.fire({});
      });
    },

    async installPackage(params): Promise<PiPackageMutationResult> {
      const source = params.source.trim();
      if (!source) {
        const snapshot = await readInstalled(params.workspacePath);
        return { success: false, error: "Package source cannot be empty.", ...snapshot };
      }
      const { manager, settingsManager } = createManager(params.workspacePath);
      // 用本次 Pi 操作前后的清单差异识别新来源，不能把相对路径匹配到同名旧包。
      const sources = () =>
        manager
          .listConfiguredPackages()
          .filter((item) => item.scope === params.scope)
          .map((item) => item.source);
      const before = new Set(sources());
      try {
        logger.info(undefined, "Installing Pi package", { source, scope: params.scope });
        await manager.installAndPersist(source, { local: params.scope === "project" });
        await settingsManager.flush();
        changes.fire({});
        const snapshot = await readInstalled(params.workspacePath);
        const added = sources().filter((item) => !before.has(item));
        const installedSource = added.length === 1 ? added[0] : undefined;
        return { success: true, installedSource, ...snapshot };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn(undefined, "Failed to install Pi package", { source, error: message });
        const snapshot = await readInstalled(params.workspacePath);
        return { success: false, error: message, ...snapshot };
      }
    },

    async removePackage(params): Promise<PiPackageMutationResult> {
      const source = params.source.trim();
      const { manager, settingsManager, agentDir } = createManager(params.workspacePath);
      try {
        logger.info(undefined, "Removing Pi package", { source, scope: params.scope });
        // Pi 将本地包来源存成相对 agentDir 的路径，但卸载参数相对 cwd。
        // 用已安装目录匹配输入，并用清单中真正消失的来源撤销授权，避免重装自动启用。
        const userSources = () =>
          (settingsManager.getGlobalSettings().packages ?? []).map((item) =>
            typeof item === "string" ? item : item.source,
          );
        const before = userSources();
        const installed =
          params.scope === "user" && before.includes(source)
            ? manager.getInstalledPath(source, "user")
            : undefined;
        const input = installed && resolve(agentDir, source) === installed ? installed : source;
        const removed = await manager.removeAndPersist(input, {
          local: params.scope === "project",
        });
        if (!removed) throw new Error("Package is not configured in this scope.");
        await settingsManager.flush();
        const remaining = new Set(userSources());
        changes.fire({ removedSources: before.filter((item) => !remaining.has(item)) });
        const snapshot = await readInstalled(params.workspacePath);
        return { success: true, ...snapshot };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn(undefined, "Failed to remove Pi package", { source, error: message });
        const snapshot = await readInstalled(params.workspacePath);
        return { success: false, error: message, ...snapshot };
      }
    },

    async updatePackage(params): Promise<PiPackageMutationResult> {
      const { manager, settingsManager } = createManager(params?.workspacePath);
      try {
        logger.info(undefined, "Updating Pi packages", { source: params?.source ?? "all" });
        await manager.update(params?.source?.trim() || undefined);
        await settingsManager.flush();
        changes.fire({});
        const snapshot = await readInstalled(params?.workspacePath);
        return { success: true, ...snapshot };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn(undefined, "Failed to update Pi packages", { error: message });
        const snapshot = await readInstalled(params?.workspacePath);
        return { success: false, error: message, ...snapshot };
      }
    },

    async checkUpdates(params): Promise<PiPackageUpdateInfo[]> {
      const { manager } = createManager(params?.workspacePath);
      try {
        const updates = await manager.checkForAvailableUpdates();
        return updates.map((u) => ({
          source: u.source,
          displayName: u.displayName,
          type: u.type,
          scope: u.scope,
        }));
      } catch (error) {
        logger.warn(undefined, "Failed to check Pi package updates", {
          error: error instanceof Error ? error.message : String(error),
        });
        return [];
      }
    },
  };
}
