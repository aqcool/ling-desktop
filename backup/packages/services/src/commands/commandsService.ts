import { lstat, mkdir, readFile, rename, rm } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { CONFIG_DIR_NAME, getAgentDir, ProjectTrustStore } from "@earendil-works/pi-coding-agent";
import { readPiPrompts } from "@ling/shared/pi-prompts";
import { type CommandCreateParams, type CommandUpdateParams, type UserCommand } from "@ling/shared";
import { pathExists, withAtomicFileLock, writeFileAtomically } from "#src/fs/atomicFileUtils.js";
import { parseCommand, serializeCommand } from "./commandFileParser.js";
import type { ICommandsService } from "./commands.js";

export function promptRoot(workspacePath?: string) {
  return resolve(workspacePath ? join(workspacePath, CONFIG_DIR_NAME) : getAgentDir(), "prompts");
}

function command(filePath: string, content: string, projectPath?: string): UserCommand {
  const name = "/" + basename(filePath).replace(/\.md(?:\.disabled)?$/, "");
  return {
    ...parseCommand(content),
    name,
    filePath,
    enabled: filePath.endsWith(".md"),
    id: filePath.replace(/\.disabled$/, ""),
    source: "user",
    location: {
      source: "pi",
      scope: projectPath ? "project" : "user",
      directoryPath: dirname(filePath),
      projectPath,
    },
    scope: projectPath ? "project" : "global",
    projectPath,
  };
}

function checkedPath(path: string, workspacePath?: string) {
  if (
    dirname(resolve(path)) !== promptRoot(workspacePath) ||
    !/^.+\.md(?:\.disabled)?$/.test(basename(path))
  )
    throw new Error("Invalid Pi template path");
  return resolve(path);
}
async function regularFile(path: string) {
  const stat = await lstat(path);
  if (!stat.isFile()) throw new Error("Pi template must be a regular file");
  return stat;
}

export function createCommandsService(): ICommandsService {
  async function save(params: CommandCreateParams | CommandUpdateParams) {
    const project = params.storageLevel === "project" ? params.workspacePath : undefined;
    if (params.storageLevel === "project" && !project) throw new Error("Missing project path");
    const root = promptRoot(project);
    const name = params.config.name.replace(/^\//, "");
    if (!name || /[\\/:\s]/.test(name) || name.includes("\0") || name === "." || name === "..")
      throw new Error("Invalid Pi template name");
    const target = join(root, name + ".md");
    await mkdir(root, { recursive: true });
    return withAtomicFileLock(target, async () => {
      let path = target;
      let previous = "",
        mode = 0o600;
      if ("commandId" in params) {
        path = checkedPath(params.oldFilePath ?? "", project);
        if (path !== target && path !== target + ".disabled")
          throw new Error("Pi template path changed");
        mode = (await regularFile(path)).mode;
        previous = await readFile(path, "utf8");
      } else if ((await pathExists(target)) || (await pathExists(target + ".disabled")))
        throw new Error("Pi template already exists");
      const content = serializeCommand(params.config, previous);
      const saved = command(path, content, project);
      await writeFileAtomically(path, Buffer.from(content), mode);
      return { command: saved };
    });
  }
  return {
    async list({ workspacePath }) {
      const scopes = workspacePath ? [undefined, workspacePath] : [undefined];
      const userCommands = (
        await Promise.all(
          scopes.map(async (project) => {
            const files = await readPiPrompts(promptRoot(project), true);
            return files.map((file) => command(file.path, file.content, project));
          }),
        )
      ).flat();
      return {
        commands: userCommands,
        projectTrusted:
          !!workspacePath && new ProjectTrustStore(getAgentDir()).get(workspacePath) === true,
      };
    },
    writeCommandFile: save,
    updateCommandFile: save,
    async deleteCommandFile({ filePath, workspacePath }) {
      const path = checkedPath(filePath, workspacePath);
      await withAtomicFileLock(path.replace(/\.disabled$/, ""), async () => {
        await regularFile(path);
        await rm(path);
      });
    },
    async setCommandEnabled({ filePath, workspacePath, enabled }) {
      const path = checkedPath(filePath, workspacePath);
      const active = path.replace(/\.disabled$/, "");
      const target = enabled ? active : active + ".disabled";
      await withAtomicFileLock(active, async () => {
        await regularFile(path);
        if (path === target) return;
        if (await pathExists(target)) throw new Error("Pi template already exists");
        await rename(path, target);
      });
    },
  };
}
