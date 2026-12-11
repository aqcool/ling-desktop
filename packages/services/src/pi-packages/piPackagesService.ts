import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import {
  DefaultPackageManager,
  ProjectTrustStore,
  SettingsManager,
  getAgentDir,
} from "@earendil-works/pi-coding-agent";
import { createServiceLogger } from "../logger/serviceLogger.js";
import type {
  IPiPackagesService,
  PiGalleryPackage,
  PiGallerySearchResult,
  PiInstalledPackage,
  PiInstalledPackageResources,
  PiInstalledPackagesResult,
  PiPackageMutationResult,
  PiPackageUpdateInfo,
} from "./contract.js";

const logger = createServiceLogger("pi-packages");
const NPM_SEARCH_ENDPOINT = "https://registry.npmjs.org/-/v1/search";
const GALLERY_TIMEOUT_MS = 12_000;

interface NpmSearchResponse {
  total?: number;
  objects?: Array<{
    score?: { final?: number };
    package?: {
      name?: string;
      version?: string;
      description?: string;
      keywords?: string[];
      date?: string;
      links?: {
        npm?: string;
        homepage?: string;
        repository?: string;
      };
      author?: { name?: string } | string;
      publisher?: { username?: string };
    };
  }>;
}

function derivePackageNameFromSource(source: string): string {
  const trimmed = source.trim();
  if (trimmed.startsWith("npm:")) {
    const rest = trimmed.slice(4);
    const atIndex = rest.startsWith("@") ? rest.indexOf("@", 1) : rest.indexOf("@");
    return atIndex > 0 ? rest.slice(0, atIndex) : rest;
  }
  if (trimmed.startsWith("git:") || /^https?:\/\//i.test(trimmed)) {
    const cleaned = trimmed.replace(/^git:/i, "").replace(/\.git(?:@.*)?$/i, "").replace(/@[^/]+$/, "");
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

async function countConventionalResources(root: string): Promise<PiInstalledPackageResources> {
  const countDir = async (sub: string) => {
    try {
      const entries = await readdir(join(root, sub));
      return entries.filter((name) => !name.startsWith(".")).length;
    } catch {
      return 0;
    }
  };
  const [extensions, skills, prompts, themes] = await Promise.all([
    countDir("extensions"),
    countDir("skills"),
    countDir("prompts"),
    countDir("themes"),
  ]);
  return { extensions, skills, prompts, themes };
}

async function inspectInstalledPackage(
  source: string,
  scope: "user" | "project",
  filtered: boolean,
  installedPath: string | undefined,
): Promise<PiInstalledPackage> {
  const fallbackName = derivePackageNameFromSource(source);
  if (!installedPath) {
    return { source, scope, filtered, name: fallbackName };
  }
  try {
    const raw = await readFile(join(installedPath, "package.json"), "utf8");
    const manifest = JSON.parse(raw) as Record<string, unknown>;
    const piField =
      manifest.pi && typeof manifest.pi === "object"
        ? (manifest.pi as Record<string, unknown>)
        : undefined;
    const conventional = await countConventionalResources(installedPath);
    const resources: PiInstalledPackageResources = piField
      ? {
          extensions: Array.isArray(piField.extensions)
            ? piField.extensions.length
            : conventional.extensions,
          skills: Array.isArray(piField.skills) ? piField.skills.length : conventional.skills,
          prompts: Array.isArray(piField.prompts) ? piField.prompts.length : conventional.prompts,
          themes: Array.isArray(piField.themes) ? piField.themes.length : conventional.themes,
        }
      : conventional;
    return {
      source,
      scope,
      filtered,
      installedPath,
      name: typeof manifest.name === "string" && manifest.name.trim() ? manifest.name : fallbackName,
      version: typeof manifest.version === "string" ? manifest.version : undefined,
      description: typeof manifest.description === "string" ? manifest.description : undefined,
      author: normalizeAuthor(manifest.author),
      homepage: typeof manifest.homepage === "string" ? manifest.homepage : undefined,
      repository: normalizeRepositoryUrl(manifest.repository),
      resources,
    };
  } catch {
    return { source, scope, filtered, installedPath, name: fallbackName };
  }
}

export function createPiPackagesService(options?: {
  agentDir?: string;
}): IPiPackagesService {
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
    return { agentDir, cwd, projectTrusted, manager };
  }

  async function readInstalled(workspacePath?: string): Promise<PiInstalledPackagesResult> {
    const { agentDir, projectTrusted, manager } = createManager(workspacePath);
    const configured = manager.listConfiguredPackages();
    const packages = await Promise.all(
      configured.map((pkg) =>
        inspectInstalledPackage(pkg.source, pkg.scope, pkg.filtered, pkg.installedPath),
      ),
    );
    return { packages, projectTrusted, agentDir };
  }

  return {
    async searchGallery(params): Promise<PiGallerySearchResult> {
      const query = params?.query?.trim() ?? "";
      const size = Math.min(Math.max(params?.size ?? 36, 1), 60);
      const from = Math.max(params?.from ?? 0, 0);
      const text = query ? `keywords:pi-package ${query}` : "keywords:pi-package";
      const url = `${NPM_SEARCH_ENDPOINT}?text=${encodeURIComponent(text)}&size=${size}&from=${from}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), GALLERY_TIMEOUT_MS);
      try {
        const response = await fetch(url, {
          signal: controller.signal,
          headers: { accept: "application/json" },
        });
        if (!response.ok) {
          throw new Error(`npm registry returned HTTP ${response.status}`);
        }
        const data = (await response.json()) as NpmSearchResponse;
        const packages: PiGalleryPackage[] = (data.objects ?? [])
          .filter((item) => Boolean(item.package?.name))
          .map((item) => {
            const pkg = item.package!;
            const name = pkg.name!;
            return {
              name,
              source: `npm:${name}`,
              version: pkg.version ?? "0.0.0",
              description: pkg.description ?? "",
              author: normalizeAuthor(pkg.author) ?? pkg.publisher?.username,
              keywords: Array.isArray(pkg.keywords) ? pkg.keywords : [],
              homepage: pkg.links?.homepage,
              repository: normalizeRepositoryUrl(pkg.links?.repository),
              npmUrl: pkg.links?.npm ?? `https://www.npmjs.com/package/${name}`,
              date: pkg.date,
              score: item.score?.final,
            };
          });
        return {
          packages,
          total: typeof data.total === "number" ? data.total : packages.length,
        };
      } catch (error) {
        logger.warn(undefined, "Pi package gallery search failed", {
          query,
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      } finally {
        clearTimeout(timer);
      }
    },

    async listInstalled(params): Promise<PiInstalledPackagesResult> {
      return readInstalled(params?.workspacePath);
    },

    async installPackage(params): Promise<PiPackageMutationResult> {
      const source = params.source.trim();
      if (!source) {
        const snapshot = await readInstalled(params.workspacePath);
        return { success: false, error: "Package source cannot be empty.", ...snapshot };
      }
      const { manager } = createManager(params.workspacePath);
      try {
        logger.info(undefined, "Installing Pi package", { source, scope: params.scope });
        await manager.installAndPersist(source, { local: params.scope === "project" });
        const snapshot = await readInstalled(params.workspacePath);
        return { success: true, ...snapshot };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn(undefined, "Failed to install Pi package", { source, error: message });
        const snapshot = await readInstalled(params.workspacePath);
        return { success: false, error: message, ...snapshot };
      }
    },

    async removePackage(params): Promise<PiPackageMutationResult> {
      const source = params.source.trim();
      const { manager } = createManager(params.workspacePath);
      try {
        logger.info(undefined, "Removing Pi package", { source, scope: params.scope });
        await manager.removeAndPersist(source, { local: params.scope === "project" });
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
      const { manager } = createManager(params?.workspacePath);
      try {
        logger.info(undefined, "Updating Pi packages", { source: params?.source ?? "all" });
        await manager.update(params?.source?.trim() || undefined);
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
