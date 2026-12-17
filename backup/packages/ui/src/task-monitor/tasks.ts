import {
  readWorkspaceReceipt,
  linkedWorktreeTask,
  worktreeStatus,
} from "@/managed-worktrees/worktreeTask.js";
import { getTaskListRowActivity } from "@/sessions/taskListRowActivity.js";
import type { ProjectTask } from "@/project-sidebar/contract.js";
import { isActiveMonitorStatus } from "@ling/shared/extension-host";
import type { ConversationSnapshot } from "@ling/shared/ling-protocol-v4";

export interface MonitorTask {
  id: string;
  kind: "subagent" | "bash" | "worktree";
  worktree?: ProjectTask;
  title?: string;
  summary?: string;
  status:
    | "running"
    | "starting"
    | "stopping"
    | "waiting"
    | "blocked"
    | "success"
    | "cancelled"
    | "failed"
    | "resultPending";
  startedAt?: number;
  endedAt?: number;
}

export function isActive(task: Pick<MonitorTask, "status">) {
  return (
    isActiveMonitorStatus(task.status) || task.status === "starting" || task.status === "stopping"
  );
}

function primaryStatus(
  snapshot: ConversationSnapshot,
  compacting: boolean,
): MonitorTask["status"] | undefined {
  const { control } = snapshot;
  switch (compacting ? "running" : control.phase) {
    case "prewarming":
      return "starting";
    case "running":
      if (control.stopState === "stopping") return "stopping";
      return snapshot.pendingInteractions.length > 0 ? "waiting" : "running";
    case "completedSuccess":
      return "success";
    case "completedInterrupted":
      return "cancelled";
    case "error":
      return "failed";
    case "draft":
      return undefined;
  }
}

export function hasActiveTasks(snapshot: ConversationSnapshot) {
  return (
    snapshot.control.phase === "running" ||
    snapshot.control.phase === "prewarming" ||
    snapshot.control.activeWorks.some((work) => work.kind === "compact") ||
    Boolean(snapshot.subagents?.running.length) ||
    snapshot.backgroundWorks.some((work) => work.kind === "bash" && work.status === "running")
  );
}

export function primaryTask(snapshot: ConversationSnapshot) {
  // 手动压缩没有新的对话轮次，不能沿用上一轮的完成状态、耗时和计划。
  const compact = snapshot.control.activeWorks.find((work) => work.kind === "compact");
  const standalone = compact && snapshot.control.phase !== "running";
  const status = primaryStatus(snapshot, !!compact);
  if (status) {
    const turn = snapshot.rows.window.findLast((row) => row.kind === "turnHeader");
    const primary = snapshot.control.activeWorks.find((work) => work.kind === "primaryTurn");
    const current =
      !standalone &&
      turn?.state === (snapshot.control.phase === "error" ? "failed" : snapshot.control.phase)
        ? turn
        : undefined;
    return {
      id: "primary:" + (current?.turnId ?? primary?.foregroundExecutionId ?? snapshot.sessionId),
      turnId: current?.turnId,
      status,
      title: snapshot.meta.title,
      summary: status === "failed" ? snapshot.control.lastError?.message : undefined,
      compactStartedAt: compact?.startedAt,
      startedAt: current?.startedAt ?? primary?.startedAt ?? compact?.startedAt,
      endedAt: current?.endedAt,
      activeMs: current?.endedAt !== undefined ? current.activeMs : undefined,
    };
  }
}

export function monitorTasks(snapshot: ConversationSnapshot) {
  const tasks: MonitorTask[] = [];
  // 子任务可能同时出现在 backgroundWorks 中。只信任 subagents 的状态和身份。
  const children = snapshot.subagents;
  for (const child of [...(children?.running ?? []), ...(children?.ended ?? [])]) {
    tasks.push({
      id: "subagent:" + child.childSessionId,
      kind: "subagent",
      title: child.title || child.subagentType,
      summary: child.summary,
      status: child.status,
      startedAt: child.startedAt,
      endedAt: "endedAt" in child ? child.endedAt : undefined,
    });
  }
  for (const work of snapshot.backgroundWorks) {
    if (work.kind !== "bash") continue;
    tasks.push({
      id: "bash:" + work.workId,
      kind: "bash",
      title: work.title,
      summary: work.resultSummary,
      status: work.status === "running" && work.blocked ? "blocked" : work.status,
      startedAt: work.startedAt,
      endedAt: work.endedAt,
    });
  }
  return tasks;
}

/** 工具回执只标识关联任务。运行状态和目录沿用侧栏的项目与会话索引。 */
export function workspaceTasks(
  snapshot: ConversationSnapshot,
  workspacePath: string,
  tasks?: readonly ProjectTask[],
): MonitorTask[] {
  if (!tasks?.length) return [];
  const seen = new Set<string>();
  const result: MonitorTask[] = [];
  for (const row of snapshot.rows.window) {
    const receipt = readWorkspaceReceipt(row);
    if (!receipt || seen.has(receipt.sessionId)) continue;
    seen.add(receipt.sessionId);
    const task = linkedWorktreeTask(tasks, workspacePath, snapshot.sessionId, receipt);
    if (!task) continue;
    result.push({
      id: "worktree:" + task.taskId,
      kind: "worktree",
      worktree: task,
      title: task.title,
      summary: task.cwd ?? task.worktreeRoot,
      status: worktreeStatus(task),
      startedAt: task.createdAt,
      endedAt: getTaskListRowActivity(task)?.lastActivityAt ?? task.updatedAt,
    });
  }
  return result;
}
