import { BUILTIN_LING_SLASH_COMMAND_HELP_ENTRIES, type LingSlashCommand } from "@ling/shared";

import {
  getAgentDir,
  CONFIG_DIR_NAME,
  ProjectTrustStore,
  parseFrontmatter,
} from "@earendil-works/pi-coding-agent";
import { readPiPrompts } from "@ling/shared/pi-prompts";
import { join } from "node:path";
import type { Logger } from "@ling/contracts";

import {
  APP_PROTOCOL_VISIBLE_BUILTIN_SLASH_COMMAND_NAMES,
  isReservedLingSlashCommandName,
} from "../slash-command-surface.js";

export interface ListProtocolSlashCommandsOptions {
  env?: NodeJS.ProcessEnv;
  workingDirectory?: string;
  workspaceIdentity?: string;
  remoteSessionId?: string;
  logger?: Logger;
}
export async function listProtocolSlashCommands(
  options: ListProtocolSlashCommandsOptions = {},
): Promise<LingSlashCommand[]> {
  const commands = listAppProtocolBuiltinSlashCommands();
  const cwd = options.workingDirectory ?? process.cwd();
  const agent = options.env?.PI_CODING_AGENT_DIR || getAgentDir();
  const roots = [agent];
  if (new ProjectTrustStore(agent).get(cwd) === true) roots.push(join(cwd, CONFIG_DIR_NAME));
  for (const root of roots) {
    const files = await readPiPrompts(join(root, "prompts")).catch(() => []);
    for (const { name, content } of files) {
      if (isReservedLingSlashCommandName(name) || commands.some((c) => c.name === name)) continue;
      try {
        const { frontmatter, body } = parseFrontmatter(content);
        const hint = frontmatter["argument-hint"];
        commands.push({
          name,
          description:
            typeof frontmatter.description === "string"
              ? frontmatter.description
              : body.trim().split("\n")[0].slice(0, 60),
          inputHint: "/" + name + (typeof hint === "string" ? " " + hint : ""),
          source: "custom",
        });
      } catch {
        // 单个模板的 YAML 错误不应阻断工作区快照。
        continue;
      }
    }
  }
  return commands;
}

/** App `/` 面板按本目录顺序展示；内置段的顺序由 APP_PROTOCOL_VISIBLE_BUILTIN_SLASH_COMMAND_NAMES 决定。 */
function listAppProtocolBuiltinSlashCommands(): LingSlashCommand[] {
  const sharedBuiltins = APP_PROTOCOL_VISIBLE_BUILTIN_SLASH_COMMAND_NAMES.flatMap((name) => {
    const command = BUILTIN_LING_SLASH_COMMAND_HELP_ENTRIES.find((entry) => entry.name === name);
    if (!command) return [];
    return [
      {
        description: command.summary,
        inputHint: command.usage,
        name: command.name,
        source: "builtin" as const,
      },
    ];
  });
  return sharedBuiltins;
}
