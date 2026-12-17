import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { ConversationSnapshot, ToolCallRow } from "@ling/shared/ling-protocol-v4";
import { formatApiRetryStatus } from "@/chat-input-toolbar/display.js";
import { ControlHintTooltip } from "@/ControlHintTooltip.js";
import { cn } from "@/components/lib/utils.js";
import { getAssistantSummaryToolCategory } from "@/conversation/conversationAssistantWorkItems.js";
import { buildPlanModel } from "@/conversation/conversationStatusPanelModel.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { getPathLeaf } from "@/lib/path.js";
import { useLingStore } from "@/store/StoreProvider.js";
import { ProgressOrb, type OrbShape } from "./ProgressOrb.js";
import type { MessageLocation } from "./resources.js";
import { isActive, primaryTask } from "./tasks.js";

type Primary = NonNullable<ReturnType<typeof primaryTask>>;
type Jump = (location: MessageLocation) => void;

function toolLabel(row: ToolCallRow) {
  const input = row.input;
  if (input && typeof input === "object") {
    if ("description" in input && typeof input.description === "string" && input.description.trim())
      return input.description.trim();
    const path = "path" in input ? input.path : "file_path" in input ? input.file_path : null;
    if (typeof path === "string" && path) return getPathLeaf(path);
  }
  return row.toolName;
}

function stageOf(
  snapshot: ConversationSnapshot,
  task: Primary,
  calls: ToolCallRow[],
): { id: string; shape: OrbShape; name?: string } {
  if (task.status === "waiting") return { id: "monitor.confirm", shape: "breathing" };
  if (task.status !== "running")
    return {
      id: "monitor.status." + task.status,
      shape:
        task.status === "success"
          ? "complete"
          : task.status === "cancelled"
            ? "stopped"
            : task.status === "failed"
              ? "error"
              : task.status === "stopping"
                ? "working"
                : "connecting",
    };
  const tool = calls.findLast(
    (row) =>
      !row.backgrounded &&
      (row.status === "running" ||
        row.status === "inputStreaming" ||
        row.status === "pendingApproval"),
  );
  if (tool?.status === "pendingApproval") return { id: "monitor.confirm", shape: "breathing" };
  if (task.compactStartedAt !== undefined)
    return { id: "chat.contextCompaction.started", shape: "working" };
  if (snapshot.control.activeWorks.some((work) => work.kind === "foregroundSubagent"))
    return { id: "monitor.connecting", shape: "connecting" };
  if (tool) {
    const category = getAssistantSummaryToolCategory(tool);
    if (category === "session" || /^subagent(s|_.*)?$/i.test(tool.toolName))
      return { id: "monitor.connecting", shape: "connecting" };
    const search =
      category === "explore" ||
      /^(web_?search|web_?fetch|fetch_content|get_search_content|source_check|find|grep|ls|read)$/i.test(
        tool.toolName,
      );
    return {
      id: search ? "monitor.searching" : "monitor.working",
      shape: search ? "searching" : "working",
      name: toolLabel(tool),
    };
  }
  const last = snapshot.rows.window.findLast(
    (row) =>
      row.turnId === task.turnId &&
      (row.kind === "reasoning" || row.kind === "assistantText" || row.kind === "toolCall"),
  );
  if (last?.kind === "reasoning" && last.state === "streaming")
    return { id: "monitor.solving", shape: "solving" };
  if (last?.kind === "assistantText" && last.state === "streaming")
    return { id: "monitor.composing", shape: "composing" };
  return { id: "monitor.model", shape: "connecting" };
}

function Elapsed({
  task,
  inline = false,
  since = task.startedAt,
}: {
  task: Primary;
  inline?: boolean;
  since?: number;
}) {
  const { intl } = useLingIntl();
  const [now, setNow] = useState(Date.now);
  const active = isActive(task);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  const end = active ? now : task.endedAt;
  const ms = task.activeMs ?? (since !== undefined && end !== undefined ? end - since : undefined);
  if (ms === undefined) return null;
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (inline)
    return seconds >= 3 ? (
      <> ({intl.formatMessage({ id: "monitor.seconds" }, { seconds: String(seconds) })})</>
    ) : null;
  const time = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  return (
    <span className="ml-auto shrink-0 tabular-nums text-foreground-subtle">
      {intl.formatMessage({ id: "monitor.elapsed" }, { time })}
    </span>
  );
}

function ToolHistory({
  calls,
  onJump,
  task,
}: {
  calls: ToolCallRow[];
  onJump: Jump;
  task: Primary;
}) {
  const { intl } = useLingIntl();
  const [expanded, setExpanded] = useState(true);
  const [all, setAll] = useState(false);
  return (
    <div className="text-ui-sm">
      <div className="flex min-h-6 items-center gap-1">
        {calls.length > 0 && (
          <button
            type="button"
            className="flex items-center gap-1 rounded-sm hover:text-foreground-subtle"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {intl.formatMessage({ id: "monitor.calls" }, { count: String(calls.length) })}
            <ChevronRight
              aria-hidden="true"
              className={cn("size-3 motion-safe:transition-transform", expanded && "rotate-90")}
            />
          </button>
        )}
        <Elapsed task={task} />
      </div>
      {expanded && (
        <div className="mt-1">
          <div className="space-y-0.5">
            {(all ? calls : calls.slice(-4)).map((row) => {
              const label = toolLabel(row);
              const start = row.startedAt ?? row.createdAt;
              const duration =
                row.endedAt !== undefined && row.endedAt >= start
                  ? ((row.endedAt - start) / 1000).toFixed(1)
                  : null;
              const status =
                row.status === "pendingApproval"
                  ? "waiting"
                  : row.status === "error"
                    ? "failed"
                    : row.status === "inputStreaming"
                      ? "running"
                      : row.status;
              const text = intl.formatMessage({
                id: status === "running" ? "monitor.executing" : "monitor.status." + status,
              });
              const running = status === "running";
              return (
                <ControlHintTooltip
                  key={row.rowId}
                  title={label + " · " + text}
                  side="left"
                  sideOffset={6}
                >
                  <button
                    type="button"
                    className="group flex w-full items-center gap-2 rounded-md pl-1 pr-1.5 text-left hover:bg-hover"
                    onClick={() => onJump({ turnId: row.turnId, rowId: row.rowId })}
                  >
                    <span
                      aria-hidden="true"
                      className="relative flex h-6 w-3 shrink-0 items-center justify-center before:absolute before:inset-y-0 before:w-px before:bg-border group-first:before:top-1/2 group-last:before:bottom-1/2"
                    >
                      <span
                        className={cn(
                          "relative size-1.5 rounded-full ring-2 ring-background",
                          status === "success"
                            ? "bg-success"
                            : status === "failed"
                              ? "bg-destructive"
                              : status === "waiting"
                                ? "bg-warning"
                                : status === "cancelled"
                                  ? "bg-foreground-subtlest"
                                  : "bg-progress-surface-foreground",
                        )}
                      />
                    </span>
                    <span className={cn("min-w-0 flex-1 truncate", running && "font-semibold")}>
                      {label}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 tabular-nums",
                        running ? "text-progress-surface-foreground" : "text-foreground-subtle",
                      )}
                    >
                      {duration && status === "success"
                        ? intl.formatMessage({ id: "monitor.seconds" }, { seconds: duration })
                        : text}
                    </span>
                  </button>
                </ControlHintTooltip>
              );
            })}
          </div>
          {calls.length > 4 && (
            <button
              type="button"
              aria-expanded={all}
              className="rounded-sm py-1 text-foreground-subtle hover:text-foreground"
              onClick={() => setAll(!all)}
            >
              {intl.formatMessage(
                { id: all ? "monitor.less" : "monitor.more" },
                { count: String(calls.length) },
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function TaskMonitorProgress({
  snapshot,
  onJump,
}: {
  snapshot: ConversationSnapshot;
  onJump: Jump;
}) {
  const language = useLingIntl();
  const { intl } = language;
  const orb = useLingStore((state) => state.taskProgressOrbEnabled);
  const task = primaryTask(snapshot);
  if (!task) return null;
  const calls = snapshot.rows.window.filter(
    (row): row is ToolCallRow => row.kind === "toolCall" && row.turnId === task.turnId,
  );
  const stage = stageOf(snapshot, task, calls);
  // 重试期间仍是运行中，不能只看最后一条工具或文本。停止、审批和终态优先。
  const retry = task.status === "running" && snapshot.control.apiRetry;
  const label = retry
    ? formatApiRetryStatus(retry, language)
    : intl.formatMessage({ id: stage.id }, { name: stage.name ?? "" });
  // 新轮与旧轮可能同毫秒开始，优先按投影绑定的轮次匹配。
  const plan =
    snapshot.plan &&
    (snapshot.plan.turnId
      ? snapshot.plan.turnId === task.turnId
      : task.startedAt !== undefined && snapshot.plan.updatedAt >= task.startedAt)
      ? buildPlanModel(snapshot.plan)
      : null;
  const percent = plan ? Math.round((100 * plan.completedCount) / plan.totalCount) : 0;
  const title = intl.formatMessage({ id: "monitor.progress" });
  return (
    <section
      key={task.id}
      data-monitor-kind="primary"
      data-monitor-status={task.status}
      className="space-y-1.5 text-ui-sm"
    >
      <h3
        title={task.title}
        className="flex min-h-5 items-center gap-1.5 font-semibold text-foreground-subtle"
      >
        {title}
        {plan && (
          <span className="rounded-full bg-progress-surface px-1.5 text-ui-sm leading-4 tabular-nums text-progress-surface-foreground">
            {plan.completedCount}/{plan.totalCount}
          </span>
        )}
      </h3>
      <div className="flex min-h-6 items-center gap-2.5">
        {orb && <ProgressOrb shape={retry ? "breathing" : stage.shape} />}
        <ControlHintTooltip title={label} side="left" sideOffset={8}>
          <span
            role="status"
            className={cn(
              "min-w-0 flex-1 truncate text-ui-caption font-semibold",
              task.status === "failed" && "text-destructive",
              task.status === "waiting" && "text-warning",
            )}
          >
            {label}
            {!retry && stage.id === "chat.contextCompaction.started" && (
              <Elapsed task={task} inline since={task.compactStartedAt} />
            )}
            {!retry && !plan && stage.id === "monitor.model" && (
              <Elapsed
                task={task}
                inline
                since={
                  calls.findLast((call) => !call.backgrounded && call.endedAt !== undefined)
                    ?.endedAt
                }
              />
            )}
          </span>
        </ControlHintTooltip>
        {plan && (
          <span className="shrink-0 text-ui-sm font-semibold tabular-nums text-foreground-subtle">
            {percent}%
          </span>
        )}
      </div>
      {task.summary && (
        <p className="text-ui-sm [overflow-wrap:anywhere] text-destructive">{task.summary}</p>
      )}
      {plan && (
        <>
          <div
            role="progressbar"
            aria-label={title}
            aria-valuenow={plan.completedCount}
            aria-valuemax={plan.totalCount}
            className="relative h-[13px] overflow-hidden rounded-md border border-border bg-foreground/[0.035]"
          >
            <div
              className={cn(
                "h-full bg-foreground/[0.13] motion-safe:transition-[width]",
                task.status === "waiting" && "bg-warning/20",
                task.status === "failed" && "bg-destructive/20",
              )}
              style={{ width: percent + "%" }}
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 grid grid-cols-[repeat(20,1fr)] place-items-center"
            >
              {Array.from({ length: 20 }, (_, i) => {
                const filled = (i + 0.5) * 5 <= percent;
                return (
                  <span
                    key={i}
                    data-filled={filled}
                    className={cn(
                      "size-[2.5px] rounded-full bg-foreground/[0.22]",
                      filled && "bg-foreground/[0.58]",
                      filled && task.status === "waiting" && "bg-warning",
                      filled && task.status === "failed" && "bg-destructive",
                    )}
                  />
                );
              })}
            </div>
            {percent > 0 && percent < 100 && (
              <div
                className="absolute inset-y-0.5 w-0.5 rounded-full bg-foreground-subtle motion-safe:transition-[left]"
                style={{ left: percent + "%" }}
              />
            )}
          </div>
          <ol className="max-h-[184px] space-y-px overflow-auto">
            {plan.items.map((item) => {
              const current = item.status === "inProgress" && isActive(task);
              return (
                <ControlHintTooltip key={item.id} title={item.content} side="left" sideOffset={8}>
                  <li
                    data-plan-status={item.status}
                    aria-current={current ? "step" : undefined}
                    className={cn(
                      "flex items-center gap-[7px] rounded-md px-1.5 py-[3.5px] text-ui-sm leading-[17px]",
                      current && "bg-hover font-semibold",
                      item.status === "completed" && "text-foreground-subtle",
                    )}
                  >
                    <span aria-hidden="true" className="grid size-3.5 shrink-0 place-items-center">
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 14 14"
                        fill="none"
                        stroke="currentColor"
                        strokeLinecap="round"
                        className={cn(
                          current ? "motion-safe:animate-spin" : "text-foreground-subtle",
                        )}
                      >
                        <circle
                          cx="7"
                          cy="7"
                          r="5"
                          strokeWidth={current ? 1.15 : 0.85}
                          strokeDasharray={current ? "23 9" : undefined}
                          opacity={current || item.status === "completed" ? 1 : 0.65}
                        />
                        {item.status === "completed" && <path d="m4.5 7 1.7 1.7L9.7 5" />}
                      </svg>
                    </span>
                    <span className="truncate">{item.content}</span>
                  </li>
                </ControlHintTooltip>
              );
            })}
          </ol>
        </>
      )}
      <ToolHistory calls={calls} task={task} onJump={onJump} />
    </section>
  );
}
