import { startedWorkspace } from "@ling/shared";
import type { ConversationRow, ToolCallRow } from "@ling/shared/ling-protocol-v4";
import type { ProjectTask } from "@/project-sidebar/contract.js";
import {
  getTaskListAttention,
  getTaskListRowActivity,
  isTaskListRowActive,
} from "@/sessions/taskListRowActivity.js";

type Receipt = ReturnType<typeof startedWorkspace.parse>;
// 工具行不可变。监控按钮每次读取快照时不重复解析同一份结果。
const receipts = new WeakMap<ToolCallRow, Receipt | null>();
export function readWorkspaceReceipt(row: ConversationRow) {
  if (
    row.kind !== "toolCall" ||
    row.toolName !== "start_workspace" ||
    row.status !== "success" ||
    !row.output?.text
  )
    return null;
  const cached = receipts.get(row);
  if (cached !== undefined) return cached;
  let receipt: Receipt | null = null;
  try {
    receipt = startedWorkspace.safeParse(JSON.parse(row.output.text)).data ?? null;
  } catch {
    // 旧会话或截断的输出仍按普通工具行渲染。
  }
  receipts.set(row, receipt);
  return receipt;
}

export function linkedWorktreeTask(
  tasks: readonly ProjectTask[],
  workspacePath: string,
  parentId: string,
  receipt: Receipt,
) {
  const local = (task: ProjectTask) =>
    task.hostId === "local" &&
    !task.workspaceIdentity?.trim() &&
    task.workspacePath === workspacePath;
  const parent = tasks.find((task) => task.taskId === parentId && local(task));
  if (!parent?.projectId || parentId === receipt.sessionId) return;
  return tasks.find(
    (task) =>
      task.taskId === receipt.sessionId &&
      local(task) &&
      task.projectId === parent.projectId &&
      task.worktreeRoot &&
      (task.cwd ?? task.worktreeRoot) === receipt.directory,
  );
}

export function worktreeStatus(task: ProjectTask) {
  const activity = getTaskListRowActivity(task);
  return getTaskListAttention(task)
    ? "waiting"
    : isTaskListRowActive(task)
      ? "running"
      : activity?.phase === "completedInterrupted"
        ? "cancelled"
        : activity?.phase === "error" || task.status === "error"
          ? "failed"
          : activity?.phase === "completedSuccess" || task.status === "completed"
            ? "success"
            : "resultPending";
}
