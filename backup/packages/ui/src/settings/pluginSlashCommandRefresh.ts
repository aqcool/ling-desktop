import type { UserCommand, LingSlashCommand, CommandsListResult } from "@ling/shared";

function normalizeSlashCommandName(name: string): string {
  return name.trim().replace(/^\/+/, "");
}

function slashCommandKey(name: string): string {
  return normalizeSlashCommandName(name).toLowerCase();
}

function commandToSlashCommand(command: UserCommand): LingSlashCommand | null {
  if (!command.enabled) {
    return null;
  }

  const name = normalizeSlashCommandName(command.name);
  if (!name) {
    return null;
  }

  return {
    name,
    description: command.description ?? "",
    inputHint: command.argumentHint ? `/${name} ${command.argumentHint}` : `/${name}`,
    source: "custom",
  };
}

export function mergeSlashCommandsAfterCommandRefresh(
  currentSlashCommands: readonly LingSlashCommand[],
  { commands, projectTrusted }: CommandsListResult,
): LingSlashCommand[] {
  const preservedCommands = currentSlashCommands.filter((command) => command.source !== "custom");
  const preservedNames = new Set(
    preservedCommands.map((command) => slashCommandKey(command.name)).filter(Boolean),
  );
  const customCommands: LingSlashCommand[] = [];
  const seenCustomNames = new Set<string>();

  for (const command of commands) {
    // 设置页要列出未信任的项目模板，但同步后的聊天菜单必须与 Pi 的可执行范围一致。
    if (command.scope === "project" && !projectTrusted) continue;
    const slashCommand = commandToSlashCommand(command);
    if (!slashCommand) {
      continue;
    }

    const key = slashCommandKey(slashCommand.name);
    if (!key || preservedNames.has(key) || seenCustomNames.has(key)) {
      continue;
    }

    seenCustomNames.add(key);
    customCommands.push(slashCommand);
  }

  return [...preservedCommands, ...customCommands];
}
