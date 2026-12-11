import { createServiceDescriptor } from "../descriptors.js";
import { ServiceChannels } from "@zcode/shared";

export type PiPackageScope = "user" | "project";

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
  score?: number;
}

export interface PiGallerySearchResult {
  packages: PiGalleryPackage[];
  total: number;
}

export interface PiInstalledPackageResources {
  extensions: number;
  skills: number;
  prompts: number;
  themes: number;
}

export interface PiInstalledPackage {
  source: string;
  scope: PiPackageScope;
  filtered: boolean;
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
  success: boolean;
  error?: string;
  packages: PiInstalledPackage[];
  projectTrusted: boolean;
  agentDir: string;
}

export interface IPiPackagesService {
  searchGallery(params?: {
    query?: string;
    from?: number;
    size?: number;
  }): Promise<PiGallerySearchResult>;
  listInstalled(params?: { workspacePath?: string }): Promise<PiInstalledPackagesResult>;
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
