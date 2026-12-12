/**
 * Ling session UI 状态 store
 *
 * 一个 tab 对应一个 workspace，所以聊天相关状态也必须按 workspace 分桶保存。
 * 这样切换标签页时，当前任务、输入中的草稿态和初始化状态才不会互相串台。
 */
import { create } from "zustand";
import { shouldExposeE2EStoreBridge } from "@/lib/e2eStoreBridge.js";
import { type LingSessionStoreState } from "./lingSessionStoreTypes.js";
import { getWorkspaceState } from "./lingSessionStoreSelectors.js";
import { createNavigationSlice } from "./lingSessionStoreNavigation.js";
import { createTaskSlice } from "./lingSessionStoreTaskSlice.js";
import { createWorkspaceSlice } from "./lingSessionStoreWorkspaceSlice.js";
import { uiMemoryDiagnosticsRegistry } from "@/lib/memoryDiagnostics.js";

export const useLingSessionStore = create<LingSessionStoreState>()((set, get) => ({
  workspaces: {},
  ...createNavigationSlice(set, get),
  ...createWorkspaceSlice(set),
  ...createTaskSlice(set),
  getWorkspaceState: (workspacePath: string, workspaceIdentity?: string) =>
    getWorkspaceState(get(), workspacePath, workspaceIdentity),
}));

type LingSessionStoreE2EBridge = typeof useLingSessionStore;

declare global {
  interface Window {
    __lingSessionStoreE2E?: LingSessionStoreE2EBridge;
  }
}

if (shouldExposeE2EStoreBridge()) {
  // E2E 诊断入口必须由 WDIO 显式打开，不能复用 LING_ENV=test，避免产品测试环境暴露可变全局 store。
  window.__lingSessionStoreE2E = useLingSessionStore;
}

// ────────────────────────────────────────────
// Re-exports: 保持外部 `from '@/store/lingSessionStore'` 的导入路径继续工作
// ────────────────────────────────────────────
export * from "./lingSessionStoreTypes.js";
export * from "./lingSessionStoreSelectors.js";
// Re-export navigation types used externally:
export type {
  TaskNavigationHistory,
  TaskNavEntry,
  WorkspaceNavEntry,
} from "@/lib/taskNavigationHistory.js";

// 内存诊断计数器：workspace 桶全仓无删除路径，先落日志。
uiMemoryDiagnosticsRegistry.register("sessionStore", () => ({
  workspaces: Object.keys(useLingSessionStore.getState().workspaces).length,
}));
