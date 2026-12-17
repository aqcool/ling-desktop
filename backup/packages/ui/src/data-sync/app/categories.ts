import {
  Anchor,
  Bot,
  Cable,
  LayoutDashboard,
  Terminal,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import type { IDataSyncCategoryService, IServiceAccessor } from "@ling/services";
import {
  SKILL_DATA_SYNC_MAX_ITEM_BYTES,
  type SourceServerWorkspaceHistoryEntry,
  type UserConfigSyncCategory,
} from "@ling/shared";
import { getWorkspaceSourceServerId } from "@/conversation-workspace-target/sourceIdentity.js";
import { refreshSlashCommandsAfterRemoteSync } from "@/lib/remotePluginSyncRefresh.js";
import {
  invalidateDeferredDraftSessionForRuntimeChange,
  invalidateDeferredDraftSessionForSkillChange,
} from "@/lib/lingDraftSkillInvalidation.js";
import { refreshSubagentsStoreForRemoteWorkspaces } from "@/store/subagentsStore.js";
import type { WorkspaceTabState } from "@/store/tabStore.js";
export interface DataSyncPushControl {
  setStoppable(key: string, stop: (() => void) | null): void;
}
export const DATA_SYNC_STOPPED_ERROR = "stopped";
import type { DataSyncCategoryId } from "@/data-sync/contract.js";

export interface DataSyncAfterPushContext {
  sourceServerId: string;
  targetServices: IServiceAccessor;
  workspaceHistory?: readonly SourceServerWorkspaceHistoryEntry[];
  /** 当前窗口打开的 workspace tab，用于刷新该设备上项目的运行态。 */
  workspaceTabs?: readonly WorkspaceTabState[];
}

/**
 * 数据同步分类适配器。新增分类只需：服务实现 IDataSyncCategoryService → 在这里注册 → 文案
 * `remoteSync.category.<id>`。导航顺序即数组顺序（设计稿：概览、模型提供商、子智能体、插件、MCP、技能、命令、钩子）。
 */
export interface DataSyncCategoryAdapter {
  id: DataSyncCategoryId;
  icon: LucideIcon;
  /**
   * 该端的分类服务。推送时弹窗为目标端传入 control，用于按行「停止」（marketplace 插件的远端 add / install）。
   */
  getService(
    services: IServiceAccessor,
    control?: DataSyncPushControl,
  ): IDataSyncCategoryService<unknown>;
  /** 单次导出 / 导入的来源字节上限；超过时按批次串行推送。 */
  maxBatchBytes?: number;
  /** 推送结束后刷新依赖该分类的运行态（列表、草稿会话）。 */
  afterPush?(context: DataSyncAfterPushContext): Promise<void>;
}

export const DATA_SYNC_OVERVIEW_ICON = LayoutDashboard;

/** 当前窗口中打开在该设备上的 workspace tab。 */
function tabsOnDevice(context: DataSyncAfterPushContext): WorkspaceTabState[] {
  return (context.workspaceTabs ?? []).filter(
    (tab) =>
      getWorkspaceSourceServerId(tab, { workspaceHistory: context.workspaceHistory }) ===
      context.sourceServerId,
  );
}

/** Pi 在打开技能面板时重新发现技能，推送后只需让对应设备的预热草稿失效。 */
async function refreshSkillsAfterPush(context: DataSyncAfterPushContext): Promise<void> {
  for (const tab of tabsOnDevice(context)) {
    await invalidateDeferredDraftSessionForSkillChange({
      workspacePath: tab.workspacePath,
      workspaceIdentity: tab.workspaceIdentity,
      reason: "data-sync-skill-push",
    });
  }
}

/**
 * 插件推送后复用旧插件同步入口的完整刷新链：依次刷新技能、slash commands，并发送插件管理通知。
 */

/** 用户配置同步通道（子智能体 / 命令 / 钩子共用）按 category 绑定成单个分类服务。 */
function bindUserConfigSyncCategory(
  services: IServiceAccessor,
  category: UserConfigSyncCategory,
): IDataSyncCategoryService<unknown> {
  const channel = services.userConfigSyncService;
  return {
    listSyncItems: () => channel.listSyncItems({ category }),
    getSyncContentHashes: ({ keys }) => channel.getSyncContentHashes({ category, keys }),
    checkSyncWriteAccess: () => channel.checkSyncWriteAccess({ category }),
    exportSyncItems: ({ keys }) => channel.exportSyncItems({ category, keys }),
    importSyncItems: ({ payload, items }) =>
      channel.importSyncItems({
        category,
        payload: payload as Parameters<typeof channel.importSyncItems>[0]["payload"],
        items,
      }),
  };
}

/**
 * 刷新该设备上已打开项目斜杠（/）建议中的子智能体。
 * Bug 根因：原实现按 targetServices（source-settings 服务）刷新，而建议缓存按项目服务分桶，一个都刷不到。
 * 修法：按各项目已注册的服务逐个刷新，取不到服务就跳过（见 refreshSubagentsStoreForRemoteWorkspaces）。
 */
async function refreshSubagentsAfterPush(context: DataSyncAfterPushContext): Promise<void> {
  await refreshSubagentsStoreForRemoteWorkspaces(tabsOnDevice(context));
}

/**
 * 钩子推送后使该设备上已打开项目的预热会话失效，与设置页保存钩子（HooksSection）走同一入口。
 * 修复：这里原来不做推送后处理，理由是「Agent 侧沿用现有的配置读取时机」。但会话只在创建时读一次钩子，
 * 推送前打开的新建任务页已建好预热会话，发出的第一条消息不执行推送的钩子；本机设置页保存会作废预热会话，两端因此不一致。
 */
async function refreshHooksAfterPush(context: DataSyncAfterPushContext): Promise<void> {
  for (const tab of tabsOnDevice(context)) {
    await invalidateDeferredDraftSessionForRuntimeChange({
      logScope: "hooks",
      reason: "data-sync-hook-push",
      workspacePath: tab.workspacePath,
      workspaceIdentity: tab.workspaceIdentity,
    });
  }
}

/** 命令推送后刷新该设备上已打开项目的 slash commands（沿用插件同步后的命令刷新）。 */
async function refreshCommandsAfterPush(context: DataSyncAfterPushContext): Promise<void> {
  for (const tab of tabsOnDevice(context)) {
    await refreshSlashCommandsAfterRemoteSync({
      commandsService: context.targetServices.commandsService,
      reason: "data-sync-command-push",
      workspacePath: tab.workspacePath,
      workspaceIdentity: tab.workspaceIdentity?.trim() || null,
    });
  }
}

export const DATA_SYNC_CATEGORIES: readonly DataSyncCategoryAdapter[] = [
  {
    id: "subagents",
    icon: Bot,
    getService: (services) => bindUserConfigSyncCategory(services, "subagents"),
    afterPush: refreshSubagentsAfterPush,
  },
  {
    id: "mcp",
    icon: Cable,
    getService: (services) => services.mcpSyncService,
  },
  {
    id: "skills",
    icon: WandSparkles,
    getService: (services) => services.skillSyncService,
    maxBatchBytes: SKILL_DATA_SYNC_MAX_ITEM_BYTES,
    afterPush: refreshSkillsAfterPush,
  },
  {
    id: "commands",
    icon: Terminal,
    getService: (services) => bindUserConfigSyncCategory(services, "commands"),
    afterPush: refreshCommandsAfterPush,
  },
  {
    id: "hooks",
    icon: Anchor,
    getService: (services) => bindUserConfigSyncCategory(services, "hooks"),
    afterPush: refreshHooksAfterPush,
  },
];
