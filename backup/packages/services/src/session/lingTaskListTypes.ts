import type { WorkspacePurpose, LingTaskMeta } from "@ling/shared";

export type LingTaskListKind = "pinned" | "archived" | "timeline" | "active";
export type LingTaskListSortBy = "created" | "updated";

export interface LingTaskListWorkspaceScope {
  workspacePath: string;
  workspaceIdentity?: string;
  workspacePurpose?: WorkspacePurpose;
}

export interface LingTaskListQuery {
  kind: LingTaskListKind | "all";
  /** host 由存储 owner 确定全部范围，不接受 UI 已打开工作区作为历史目录。 */
  workspaceScopes: LingTaskListWorkspaceScope[] | "host";
  sortBy: LingTaskListSortBy;
  search?: string;
  limit?: number;
  /** 只返回指定的会话；空数组返回空结果。 */
  taskIds?: readonly string[];
}

export type LingTaskListItem = LingTaskMeta & {
  searchSnippet?: string;
  searchSnippets?: string[];
};

export interface LingTaskListResult {
  items: LingTaskListItem[];
  total: number;
  hasMore: boolean;
}

export interface LingWorkspaceEventSubscriptionParams {
  workspacePath: string;
  workspaceIdentity?: string;
}
