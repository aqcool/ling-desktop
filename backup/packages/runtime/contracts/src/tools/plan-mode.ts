import type { CollaborationMode } from "../interfaces/session.port.js";

// 仅用于子会话的历史工具名过滤，模式只能由用户提交时选择。
export const ENTER_PLAN_MODE_TOOL_NAME = "EnterPlanMode";
export const EXIT_PLAN_MODE_TOOL_NAME = "ExitPlanMode";

export interface SessionModePort {
  supportsPermissionFullAccess?(): boolean;
  isPlanEnabled?(): boolean;
  getMode(): CollaborationMode;
}
