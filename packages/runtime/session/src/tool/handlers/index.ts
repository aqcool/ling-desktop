import {
  SESSION_CONTROL_TOOL_NAMES,
  sessionControlTools,
  sessionControlToolsByKind,
} from "../session-control/index.js";
// ============================================================
// Built-in Tool Handlers
// ============================================================

import { LIST_MODELS_TOOL_NAME, WAIT_FOR_MCP_SERVERS_TOOL_NAME } from "@ling/contracts";
import type { ToolEntry } from "../types.js";
import { deferredToolCallEntry } from "./deferred-tool-call.js";
import { toolSearchToolEntry } from "./tool-search.js";
import { readToolEntry } from "./read.js";
import { writeToolEntry } from "./write.js";
import { editToolEntry } from "./edit.js";
import { bashToolEntry, createBashToolEntry } from "./bash.js";
import type { BashTimeoutPolicy } from "../bash-timeout-policy.js";
import { createJsToolEntry, jsToolEntry } from "./node-repl.js";
import { globToolEntry } from "./glob.js";
import { grepToolEntry } from "./grep.js";
import { webFetchToolEntry } from "./webfetch.js";
import { webSearchToolEntry } from "./websearch.js";
import {
  agentToolEntry,
  createAgentToolEntry,
  createTaskToolEntry,
  taskToolEntry,
} from "./agent.js";
import { isSubagentDispatchToolName } from "../compat.js";
import { skillToolEntry } from "./skill.js";
import { todoReadToolEntry, todoWriteToolEntry } from "./todo.js";
import { searchPluginsToolEntry, suggestPluginInstallToolEntry } from "./plugin-discovery.js";
import {
  createEnterPlanModeToolEntry,
  enterPlanModeToolEntry,
  exitPlanModeToolEntry,
} from "./plan-mode.js";
import { askUserQuestionToolEntry } from "./ask-user-question.js";
import { sendMessageToolEntry } from "./send-message.js";
import { respondToCoordinatorToolEntry } from "./respond-to-coordinator.js";

import { taskOutputToolEntry } from "./task-output.js";
import { taskStopToolEntry } from "./task-stop.js";
import { listModelsToolEntry } from "./list-models.js";
import { waitForMcpServersToolEntry } from "./wait-for-mcp-servers.js";
import { createToolRuleNameSet } from "../tool-visibility.js";

// direct 分支保留 Glob/Grep 工具实现；embedded search 分支由 registerBuiltInTools
// 统一隐藏 Glob/Grep，并通过 Bash find/grep 接管搜索。

export const builtInTools: ToolEntry[] = [
  searchPluginsToolEntry,
  suggestPluginInstallToolEntry,
  ...sessionControlTools,
  toolSearchToolEntry,
  deferredToolCallEntry,
  readToolEntry,
  writeToolEntry,
  editToolEntry,
  // applyPatchToolEntry,
  bashToolEntry,
  globToolEntry,
  grepToolEntry,
  webFetchToolEntry,
  webSearchToolEntry,
  todoReadToolEntry,
  todoWriteToolEntry,
  enterPlanModeToolEntry,
  exitPlanModeToolEntry,
  askUserQuestionToolEntry,
  sendMessageToolEntry,
  respondToCoordinatorToolEntry,

  taskOutputToolEntry,
  taskStopToolEntry,
  // 渠道回复等待插件入口接入；仅注释默认注册，保留完整实现。
  agentToolEntry,
  taskToolEntry,
  skillToolEntry,
  jsToolEntry,
  listModelsToolEntry,
  // MCP 连接中的等待入口；只在 runtime 持有 MCP 会话时注册，本轮是否可见由 getTools(model) 决定。
  waitForMcpServersToolEntry,
];

interface RegisterBuiltInToolsOptions {
  includePluginDiscovery?: boolean;
  bashTimeoutPolicy?: BashTimeoutPolicy;
  includeSkill?: boolean;
  includeAgent?: boolean;
  includeSendMessage?: boolean;
  includeRespondToCoordinator?: boolean;

  /** 只由可信启动绑定指定：选择同名会话工具的变体；未指定时这些工具都不注册。 */
  sessionControlKind?: "cli" | "app";

  agentAlwaysBackground?: boolean;
  /** WaitForMcpServers：runtime 持有可等待的 MCP 会话时才注册。 */
  includeMcpServerWait?: boolean;
  /** node_repl（js）默认关闭，由官方 browser-use 插件启用。 */
  includeNodeRepl?: boolean;
  /** browser-use 说明和 agent.browsers 注入由官方 browser-use 插件 + 宿主 browser bridge 共同启用。 */
  includeBrowserUse?: boolean;
  embeddedSearchEnabled?: boolean;
  allowedTools?: readonly string[];
  disallowedTools?: readonly string[];
  silentDuplicateWarnings?: boolean;
}

export function registerBuiltInTools(
  registry: {
    register(entry: ToolEntry, options?: { silentDuplicateWarning?: boolean }): void;
  },
  options: RegisterBuiltInToolsOptions = {},
): void {
  const allowedTools = options.allowedTools ? new Set(options.allowedTools) : undefined;
  const disallowedTools = createToolRuleNameSet(options.disallowedTools);

  const sessionControlEntries = options.sessionControlKind
    ? new Map(
        sessionControlToolsByKind[options.sessionControlKind].map((entry) => [
          entry.metadata.name,
          entry,
        ]),
      )
    : undefined;
  for (const builtIn of builtInTools) {
    // 会话工具同名两种实现：独立 CLI 只有共有 8 个，App 另有 4 个；缺席即不注册。
    let entry = builtIn;
    if (SESSION_CONTROL_TOOL_NAMES.has(builtIn.metadata.name)) {
      const selected = sessionControlEntries?.get(builtIn.metadata.name);
      if (!selected) continue;
      entry = selected;
    }
    if (
      options.embeddedSearchEnabled === true &&
      (entry.metadata.name === "Glob" || entry.metadata.name === "Grep")
    ) {
      continue;
    }
    if (allowedTools && !allowedTools.has(entry.metadata.name)) {
      continue;
    }
    if (disallowedTools?.has(entry.metadata.name)) {
      continue;
    }
    if (isSubagentDispatchToolName(entry.metadata.name) && options.includeAgent !== true) {
      continue;
    }
    if (entry.metadata.name === "Skill" && options.includeSkill === false) {
      continue;
    }
    if (entry.metadata.name === "SendMessage" && options.includeSendMessage !== true) {
      continue;
    }
    if (
      entry.metadata.name === "RespondToCoordinator" &&
      options.includeRespondToCoordinator !== true
    ) {
      continue;
    }

    if (
      (entry.metadata.name === "SearchPlugins" || entry.metadata.name === "SuggestPluginInstall") &&
      options.includePluginDiscovery !== true
    )
      continue;

    if (entry.metadata.name === LIST_MODELS_TOOL_NAME && options.sessionControlKind === undefined) {
      continue;
    }
    if (
      entry.metadata.name === WAIT_FOR_MCP_SERVERS_TOOL_NAME &&
      options.includeMcpServerWait !== true
    ) {
      continue;
    }
    if (entry.metadata.name === "js" && options.includeNodeRepl !== true) {
      continue;
    }
    registry.register(resolveBuiltInToolEntryForBranch(entry, options), {
      silentDuplicateWarning: options.silentDuplicateWarnings,
    });
  }
}

function resolveBuiltInToolEntryForBranch(
  entry: ToolEntry,
  options: RegisterBuiltInToolsOptions,
): ToolEntry {
  if (entry.metadata.name === "Bash") {
    return createBashToolEntry({
      bashTimeoutPolicy: options.bashTimeoutPolicy,
      embeddedSearchEnabled: options.embeddedSearchEnabled,
    });
  }

  if (entry.metadata.name === "Agent") {
    return createAgentToolEntry({
      alwaysBackground: options.agentAlwaysBackground !== false,
    });
  }
  if (entry.metadata.name === "Task") {
    return createTaskToolEntry({
      alwaysBackground: options.agentAlwaysBackground !== false,
    });
  }
  if (entry.metadata.name === "EnterPlanMode") {
    return createEnterPlanModeToolEntry({
      embeddedSearchEnabled: options.embeddedSearchEnabled,
    });
  }
  if (entry.metadata.name === "js") {
    return createJsToolEntry({
      browserUseEnabled: options.includeBrowserUse === true,
    });
  }
  return entry;
}
