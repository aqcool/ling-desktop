import type { Event } from "@ling/rpc";
import { createServiceDescriptor } from "../descriptors.js";
import { ServiceChannels } from "@ling/shared";

export type PiPackageScope = "user" | "project";

export interface PiGalleryQuery {
  query?: string;
  type?: "all" | "extension" | "skill" | "theme" | "prompt";
  sort?: "downloads" | "recent" | "name";
  page?: number;
}

export interface PiGalleryPackage {
  name: string;
  /** 标准化安装源，例如 `npm:@example/pi-tools` */
  source: string;
  version: string;
  description: string;
  author?: string;
  keywords: string[];
  homepage?: string;
  repository?: string;
  npmUrl?: string;
  date?: string;
  downloads?: number;
}

export interface PiGallerySearchResult {
  source: "pi" | "npm";
  hasMore: boolean;
  packages: PiGalleryPackage[];
  total: number;
}

export interface PiInstalledPackageResources {
  extensions: number;
  skills: { name: string; description: string; body: string; enabled: boolean }[];
  prompts: { name: string; description: string; body: string; enabled: boolean }[];
  themes: number;
}

export interface PiInstalledPackage {
  source: string;
  scope: PiPackageScope;
  filtered: boolean;
  enabled: boolean;
  displayName?: string;
  installedPath?: string;
  name: string;
  version?: string;
  description?: string;
  author?: string;
  homepage?: string;
  repository?: string;
  resources?: PiInstalledPackageResources;
}

export interface PiInstalledPackagesResult {
  packages: PiInstalledPackage[];
  projectTrusted: boolean;
  agentDir: string;
}

export interface PiPackageUpdateInfo {
  source: string;
  displayName: string;
  type: "npm" | "git";
  scope: PiPackageScope;
}

export interface PiPackageMutationResult {
  installedSource?: string;
  success: boolean;
  error?: string;
  packages: PiInstalledPackage[];
  projectTrusted: boolean;
  agentDir: string;
}

export interface IPiPackagesService {
  readonly onDidChangePackages: Event<{ removedSources?: string[] }>;
  searchGallery(params?: PiGalleryQuery): Promise<PiGallerySearchResult>;
  readReadme(
    target:
      | { source: string; scope: PiPackageScope; workspacePath?: string }
      | { name: string; version: string },
    locale: string,
  ): Promise<{ markdown: string; baseUrl?: string } | null>;
  listInstalled(params?: {
    workspacePath?: string;
    resources?: "commands" | "details";
  }): Promise<PiInstalledPackagesResult>;
  setPackageEnabled(params: {
    source: string;
    scope: PiPackageScope;
    workspacePath?: string;
    enabled: boolean;
  }): Promise<void>;
  installPackage(params: {
    source: string;
    scope: PiPackageScope;
    workspacePath?: string;
  }): Promise<PiPackageMutationResult>;
  removePackage(params: {
    source: string;
    scope: PiPackageScope;
    workspacePath?: string;
  }): Promise<PiPackageMutationResult>;
  updatePackage(params?: {
    source?: string;
    workspacePath?: string;
  }): Promise<PiPackageMutationResult>;
  checkUpdates(params?: { workspacePath?: string }): Promise<PiPackageUpdateInfo[]>;
}

export const IPiPackagesService = createServiceDescriptor<IPiPackagesService>(
  ServiceChannels.PiPackages,
);
