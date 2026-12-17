import { createContext, useContext } from "react";
import { GitBranch } from "lucide-react";
import { Button } from "@/components/ui/button.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import type { ProjectTask } from "@/project-sidebar/contract.js";
import { useOptionalProjectDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
import { linkedWorktreeTask, worktreeStatus, type readWorkspaceReceipt } from "./worktreeTask.js";

export const WorktreeNavigation = createContext<
  ((task: ProjectTask, review: boolean) => void) | null
>(null);

export function WorktreeActions({ task }: { task: ProjectTask }) {
  const { intl } = useLingIntl();
  const navigate = useContext(WorktreeNavigation);
  if (!navigate) return null;
  return (
    <div className="flex shrink-0 flex-wrap gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        data-testid="worktree-open"
        onClick={() => navigate(task, false)}
      >
        {intl.formatMessage({ id: "git.managedWorktree.dialog.openTask" })}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-testid="worktree-review"
        onClick={() => navigate(task, true)}
      >
        {intl.formatMessage({ id: "sidePane.review" })}
      </Button>
    </div>
  );
}

export function WorktreeTaskCard({
  receipt,
  workspacePath,
  parentId,
}: {
  receipt: NonNullable<ReturnType<typeof readWorkspaceReceipt>>;
  workspacePath: string;
  parentId?: string | null;
}) {
  const { intl } = useLingIntl();
  const directory = useOptionalProjectDirectory();
  const task =
    parentId && directory
      ? linkedWorktreeTask(directory.tree.tasks, workspacePath, parentId, receipt)
      : undefined;
  const branch =
    receipt.branch && receipt.base ? receipt.base + " → " + receipt.branch : receipt.branch;
  return (
    <div
      data-testid="worktree-task-card"
      className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-ui-sm"
    >
      <GitBranch aria-hidden="true" className="size-4 shrink-0 text-foreground-subtle" />
      <div className="min-w-0 flex-1 basis-44">
        <div className="flex items-center gap-2">
          <span className="truncate text-ui-base font-medium">
            {task?.title || intl.formatMessage({ id: "monitor.worktree" })}
          </span>
          {task && (
            <span className="shrink-0 text-ui-xs text-foreground-subtle">
              {intl.formatMessage({
                id: task.archived
                  ? "git.managedWorktree.dialog.archived"
                  : "monitor.status." + worktreeStatus(task),
              })}
            </span>
          )}
        </div>
        <div
          className="truncate font-mono text-ui-xs text-foreground-subtle"
          title={receipt.directory}
        >
          {branch || receipt.directory}
        </div>
      </div>
      {task && <WorktreeActions task={task} />}
    </div>
  );
}
