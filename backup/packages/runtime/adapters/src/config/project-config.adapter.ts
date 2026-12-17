import { basename, dirname, resolve, join } from "node:path";
import { existsSync, statSync } from "node:fs";
import { loadFileConfig, type LoadedConfig } from "./file-config.adapter.js";

export interface ProjectConfigFile extends LoadedConfig {
  baseDir: string;
}

export interface ProjectConfigDiscovery {
  files: ProjectConfigFile[];
  diagnostics: LoadedConfig["diagnostics"];
  loaded: boolean;
  paths: string[];
}

export function loadProjectConfigs(
  workingDirectory?: string,
  explicitProjectConfigPath?: string,
): ProjectConfigDiscovery {
  const resolvedWorkingDirectory = resolve(workingDirectory ?? process.cwd());
  const paths = new Set(
    getProjectConfigDirectories(resolvedWorkingDirectory).flatMap((dir) => [
      join(dir, "ling.json"),
      join(dir, ".ling", "config.json"),
    ]),
  );
  if (explicitProjectConfigPath) paths.add(resolve(explicitProjectConfigPath));
  return summarizeProjectConfigs(
    [...paths].filter((path) => existsSync(path)).map((path) => loadProjectConfigFile(path)),
  );
}

export function loadProjectConfigFile(path: string): ProjectConfigFile {
  const result = loadFileConfig(path, { scope: "project" });
  return { ...result, baseDir: getProjectConfigBaseDir(result.path) };
}

export function summarizeProjectConfigs(files: ProjectConfigFile[]): ProjectConfigDiscovery {
  const loadedFiles = files.filter((file) => file.loaded);

  return {
    diagnostics: files.flatMap((file) => file.diagnostics),
    files: loadedFiles,
    loaded: loadedFiles.length > 0,
    paths: loadedFiles.map((file) => file.path),
  };
}

export function getProjectConfigBaseDir(path: string): string {
  const configDirectory = dirname(path);
  return basename(configDirectory) === ".ling" ? dirname(configDirectory) : configDirectory;
}

function getProjectConfigDirectories(start: string): string[] {
  const directories: string[] = [];
  let current = start;
  while (true) {
    directories.push(current);
    if (hasWorktreeMarker(current)) return directories.reverse();
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return [start];
}

function hasWorktreeMarker(directory: string): boolean {
  const marker = join(directory, ".git");
  try {
    if (!existsSync(marker)) return false;
    const stats = statSync(marker);
    return stats.isDirectory() || stats.isFile();
  } catch {
    return false;
  }
}
