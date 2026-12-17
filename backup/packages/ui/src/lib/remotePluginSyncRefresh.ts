import type { ICommandsService } from "@ling/services";
import { logger } from "@/logger.js";

import { mergeSlashCommandsAfterCommandRefresh } from "@/settings/pluginSlashCommandRefresh.js";
import { useCommandsStore } from "@/store/commandsStore.js";
import { useLingSessionStore } from "@/store/lingSessionStore.js";

function toMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** 重新拉取远端 workspace 的命令并写回 commandsStore 与输入框 `/` 面板（命令推送后）。 */
export async function refreshSlashCommandsAfterRemoteSync(params: {
  commandsService: ICommandsService;
  reason: string;
  workspacePath: string;
  workspaceIdentity: string | null;
}): Promise<void> {
  const { commandsService, reason, workspacePath, workspaceIdentity } = params;
  const workspaceIdentityParam = workspaceIdentity ?? undefined;

  try {
    const result = await commandsService.list({
      workspacePath,
      ...(workspaceIdentityParam ? { workspaceIdentity: workspaceIdentityParam } : {}),
    });

    const commandsStore = useCommandsStore.getState();
    // 这里刷新的是项目（没有 authority）；store 指向同路径的远端「用户」时属于另一个目标，不写回。
    if (
      commandsStore.workspacePath === workspacePath &&
      commandsStore.workspaceIdentity === workspaceIdentity &&
      commandsStore.authorityKey === null
    ) {
      useCommandsStore.setState({
        commands: result.commands,
        loadedWorkspacePath: workspacePath,
        loadedWorkspaceIdentity: workspaceIdentity,
        loadedAuthorityKey: null,
        loading: false,
        error: null,
      });
    }

    const lingSessionStore = useLingSessionStore.getState();
    const currentSlashCommands = lingSessionStore.getWorkspaceState(
      workspacePath,
      workspaceIdentityParam,
    ).slashCommands;
    // 远程命令同步入口不一定打开过命令设置页，commandsStore 可能尚未初始化。
    // 输入框 `/` 面板读取的是 lingSessionStore.slashCommands，所以同步后必须直接
    // 向当前远端 workspace 拉取 commands 并写回 slashCommands，不能只刷新设置页 store。
    lingSessionStore.setSlashCommands(
      workspacePath,
      mergeSlashCommandsAfterCommandRefresh(currentSlashCommands, result),
      workspaceIdentityParam,
    );
  } catch (error) {
    const commandsStore = useCommandsStore.getState();
    if (
      commandsStore.workspacePath === workspacePath &&
      commandsStore.workspaceIdentity === workspaceIdentity &&
      commandsStore.authorityKey === null
    ) {
      useCommandsStore.setState({
        loading: false,
        error: toMessage(error),
      });
    }
    logger.warn("[commands] refresh slash commands after remote sync failed", {
      reason,
      workspaceIdentity,
      workspacePath,
      error: toMessage(error),
    });
  }
}
