import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { WorktreeActions } from "@/managed-worktrees/WorktreeTaskCard.js";
import { ChevronRight, GitFork, Network, SquareTerminal } from "lucide-react";
import { formatBackgroundTaskElapsedLabel } from "@/BackgroundTaskElapsedLabel.js";
import { ControlHintTooltip } from "@/ControlHintTooltip.js";
import { Button } from "@/components/ui/button.js";
import { cn } from "@/components/lib/utils.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import type { ConversationStoreState } from "@/sessions/conversationProjectionStore.js";
import {
  resolveExtensionIcon,
  useTaskMonitorSlot,
  useHasActivePluginTasks,
  type TaskMonitorSlotProps,
  type PluginMonitorTask,
} from "@/extension-slots/index.js";
import { useTaskMonitorToggle } from "./TaskMonitorSource.js";
import { useOptionalProjectDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
import {
  workspaceTasks,
  hasActiveTasks,
  isActive,
  monitorTasks,
  type MonitorTask,
} from "./tasks.js";

const icons = { worktree: GitFork, subagent: Network, bash: SquareTerminal };

export function TaskMonitor({
  workspacePath,
  workspaceIdentity,
  remoteSessionId,
  sessionId,
}: {
  workspacePath: string;
  workspaceIdentity?: string;
  remoteSessionId?: string;
  sessionId: string;
}) {
  const { intl } = useLingIntl();
  const label = intl.formatMessage({ id: "taskNav.monitor" });
  const directory = useOptionalProjectDirectory();
  const workspaceKey = workspaceIdentity?.trim() || workspacePath;
  const pluginRunning = useHasActivePluginTasks({
    workspacePath,
    workspaceIdentity,
    sessionId,
    remoteSessionId,
  });
  const control = useTaskMonitorToggle(workspaceKey, remoteSessionId, sessionId);
  const store = control?.lease.store;
  const subscribe = useCallback(
    (listener: () => void) => store?.subscribe(listener) ?? (() => {}),
    [store],
  );
  // 监控栏关闭时只观察是否有活动任务，流式文本不触发标题栏重绘。
  const running = useSyncExternalStore(subscribe, () => {
    const state = store?.getState();
    return (
      state?.status === "live" &&
      state.snapshot?.sessionId === sessionId &&
      (hasActiveTasks(state.snapshot) ||
        (!workspaceIdentity &&
          !remoteSessionId &&
          workspaceTasks(state.snapshot, workspacePath, directory?.tree.tasks).some(isActive)))
    );
  });
  return (
    <ControlHintTooltip title={label} side="bottom">
      <Button
        type="button"
        variant="ghost"
        size="icon-md"
        aria-label={label}
        data-testid="pi-task-monitor"
        data-running={running || pluginRunning}
        disabled={!control}
        aria-expanded={control?.open ?? false}
        onClick={control?.toggle}
        onKeyDown={(event) => {
          if (event.key === "Escape" && control?.open) {
            event.stopPropagation();
            control.toggle();
          }
        }}
        className="text-foreground-subtle aria-expanded:bg-hover aria-expanded:text-foreground"
      >
        <svg
          aria-hidden="true"
          className="size-4"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.45}
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <path d="M2.5 2.75h3.25V6H2.5z M9 4.4h4.5M9 9h4.5M9 12.5h4.5" />
          <path className="task-monitor-trace" d="m2.25 11.1 1.55 1.55 2.6-3.25" pathLength={1} />
        </svg>
      </Button>
    </ControlHintTooltip>
  );
}

export function MonitorContent({
  state,
  pane,
}: {
  state: Pick<ConversationStoreState, "status" | "snapshot">;
  pane: TaskMonitorSlotProps;
}) {
  const { intl } = useLingIntl();
  const jobs = useTaskMonitorSlot(pane);
  const live = state.status === "live" ? state.snapshot : null;
  const failed = state.status === "error" || state.status === "closed";
  const directory = useOptionalProjectDirectory();
  const tasks = [
    ...jobs,
    ...(live ? monitorTasks(live) : []),
    ...(live && !pane.workspaceIdentity && !pane.remoteSessionId
      ? workspaceTasks(live, pane.workspacePath, directory?.tree.tasks)
      : []),
  ];
  const running = tasks.filter(isActive);
  const ended = tasks
    .filter((task) => !isActive(task))
    .sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0));
  if (live && !tasks.length) return null;
  return (
    <div className="space-y-2">
      {running.length > 0 && <TaskGroup tasks={running} active />}
      {ended.length > 0 && (
        <details className="group/history">
          <summary className="flex cursor-pointer items-center justify-between py-1 text-ui-sm text-foreground-subtle hover:text-foreground">
            {intl.formatMessage({ id: "monitor.ended" })} ({ended.length})
            <ChevronRight className="size-3.5 group-open/history:rotate-90" />
          </summary>
          <TaskGroup tasks={ended} active={false} />
        </details>
      )}
      {!live && (
        <p
          role={failed ? "alert" : "status"}
          className="px-2 pb-4 pt-6 text-center text-ui-sm text-foreground-subtle"
        >
          {intl.formatMessage({ id: failed ? "monitor.unavailable" : "common.loading" })}
        </p>
      )}
    </div>
  );
}

function TaskAction({ task }: { task: PluginMonitorTask }) {
  const { intl } = useLingIntl();
  const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
  const { action, runAction } = task;
  if (!action || !runAction) return null;
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        type="button"
        disabled={state === "pending"}
        onClick={async () => {
          setState("pending");
          try {
            await runAction();
            setState("idle");
          } catch {
            setState("failed");
          }
        }}
      >
        {intl.formatMessage({ id: action === "retry" ? "common.retry" : "common.cancel" })}
      </Button>
      {state === "failed" && (
        <p role="alert" className="text-destructive">
          {intl.formatMessage({ id: "monitor.actionFailed" })}
        </p>
      )}
    </>
  );
}

function TaskGroup({
  tasks,
  active,
}: {
  tasks: (MonitorTask | PluginMonitorTask)[];
  active: boolean;
}) {
  const { intl, locale } = useLingIntl();
  const clock = useMemo(() => new Intl.DateTimeFormat(locale, { timeStyle: "medium" }), [locale]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return (
    <section className="-mx-2">
      {active && (
        <h3 className="flex items-center gap-1.5 px-2 py-1 text-ui-sm font-medium text-foreground-subtle">
          {intl.formatMessage({ id: "monitor.active" })}
          <span className="tabular-nums text-foreground-subtlest">{tasks.length}</span>
        </h3>
      )}
      {tasks.map((task) => {
        const Icon = task.kind === "plugin" ? resolveExtensionIcon(task.icon) : icons[task.kind];
        const kind =
          task.kind === "plugin"
            ? task.pluginName
            : intl.formatMessage({ id: "monitor." + task.kind });
        const end = active ? now : task.endedAt;
        const duration =
          task.startedAt !== undefined && end !== undefined ? end - task.startedAt : undefined;
        const title = task.title || kind;
        return (
          <details
            key={task.id}
            data-monitor-kind={task.kind}
            data-monitor-status={task.status}
            className="group rounded-lg open:bg-hover"
          >
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg p-2 hover:bg-hover focus-visible:outline-ring">
              <Icon className="size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{title}</span>
                <span
                  className={cn(
                    "block truncate text-ui-xs text-foreground-subtle",
                    task.status === "success" && "text-success",
                    task.status === "failed" && "text-destructive",
                    (task.status === "blocked" || task.status === "waiting") && "text-warning",
                  )}
                >
                  {intl.formatMessage({ id: "monitor.status." + task.status })}
                  {task.kind === "plugin" && task.progress !== undefined && (
                    <span className="ml-1.5 tabular-nums">{task.progress}%</span>
                  )}
                  {task.kind === "plugin" && <span> · {task.pluginName}</span>}
                </span>
              </span>
              {duration !== undefined && duration >= 0 && (
                <span className="shrink-0 text-ui-sm tabular-nums text-foreground-subtle">
                  {formatBackgroundTaskElapsedLabel(duration, intl.formatMessage)}
                </span>
              )}
              <ChevronRight
                aria-hidden="true"
                className="size-3.5 shrink-0 text-foreground-subtlest motion-safe:transition-transform group-open:rotate-90"
              />
            </summary>
            <div className="space-y-1 whitespace-pre-wrap px-3 pb-3 pl-8 text-ui-sm [overflow-wrap:anywhere] text-foreground-subtle">
              <p>{kind}</p>
              {task.title && (
                <p className={cn(task.kind === "bash" && "font-mono")}>{task.title}</p>
              )}
              {task.summary && <p>{task.summary}</p>}
              {task.kind === "worktree" && task.worktree && (
                <WorktreeActions task={task.worktree} />
              )}
              {task.kind === "plugin" && <TaskAction key={task.action} task={task} />}
              {task.startedAt !== undefined && (
                <p className="text-ui-xs tabular-nums">
                  {intl.formatMessage(
                    { id: "monitor.started" },
                    {
                      time: clock.format(task.startedAt),
                    },
                  )}
                </p>
              )}
            </div>
          </details>
        );
      })}
    </section>
  );
}
