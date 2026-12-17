// Command 相关类型定义
import type { SettingsDirectoryLocation } from "./settings-source.js";

export interface CommandInfo {
  name: string;
  prompt: string;
  content: string;
  filePath: string;
  description?: string;
  argumentHint?: string;
}

export interface UserCommand extends CommandInfo {
  id: string;
  source: "user";
  location: SettingsDirectoryLocation;
  enabled: boolean;
  scope: "global" | "project";
  projectPath?: string;
}

export interface CommandConfig {
  name: string;
  prompt: string;
  description?: string;
  argumentHint?: string;
  filePath?: string;
}

export type CommandStorageLevel = "user" | "project";

export interface CommandsListResult {
  commands: UserCommand[];
  projectTrusted: boolean;
}

export interface CommandCreateParams {
  config: CommandConfig;
  storageLevel?: CommandStorageLevel;
  workspacePath?: string;
}

export interface CommandUpdateParams {
  commandId: string;
  config: CommandConfig;
  oldFilePath?: string;
  storageLevel?: CommandStorageLevel;
  workspacePath?: string;
}

export interface CommandDeleteParams {
  commandId: string;
  workspacePath?: string;
  filePath: string;
}

export interface CommandSetEnabledParams {
  commandId: string;
  workspacePath?: string;
  filePath: string;
  enabled: boolean;
}
