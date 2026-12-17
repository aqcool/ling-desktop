/**
 * @author: @kokonutui
 * @description: AI Agent Lanes
 * @version: 1.1.0
 * @date: 2026-10-21
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { type ComponentProps, useState, useEffect } from "react";
import { cn } from "@/components/lib/utils.js";
import { ActionButton } from "./command-button.js";
export default function AgentLane({
  status,
  className,
  ...props
}: ComponentProps<"button"> & { status: string }) {
  return (
    <ActionButton
      data-agent-lane={status}
      className={cn(
        "relative flex w-full min-w-0 items-start gap-3 rounded-xl px-3 py-2 text-left text-ui-base hover:bg-hover focus-visible:ring-2 focus-visible:ring-input-border-focused",
        "before:absolute before:inset-y-3 before:left-0 before:w-0.5 before:rounded-full before:bg-border",
        status === "running" && "before:bg-foreground motion-safe:before:animate-pulse",
        status === "failed" && "before:bg-destructive",
        status === "success" && "before:bg-success",
        className,
      )}
      {...props}
    />
  );
}

// 所有行共享时间轴和一个时钟，未收到起止时间的子任务不填入虚构进度。
export function useLaneWindow(
  items: readonly { startedAt?: number; endedAt?: number; status: string }[],
) {
  const live = items.some(
    (item) => item.startedAt != null && ["running", "waiting", "blocked"].includes(item.status),
  );
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!live) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [live]);
  let start = Infinity,
    end = live ? now : 0;
  for (const item of items) {
    if (item.startedAt == null) continue;
    start = Math.min(start, item.startedAt);
    end = Math.max(end, item.endedAt ?? item.startedAt);
  }
  return { start, end };
}

export function LaneSpan({
  start,
  end,
  range,
  label,
  live,
}: {
  start: number;
  end: number;
  range: { start: number; end: number };
  label: string;
  live: boolean;
}) {
  const span = Math.max(1, range.end - range.start);
  const left = Math.min(100, Math.max(0, (100 * (start - range.start)) / span));
  const width = Math.max(0, Math.min(100 - left, (100 * (end - start)) / span));
  return (
    <span className="mt-1.5 flex items-center gap-2 text-ui-xs tabular-nums text-foreground-subtle">
      <span
        aria-hidden="true"
        className="relative h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-foreground/5"
      >
        <span
          data-agent-span=""
          className={cn(
            "absolute inset-y-0 min-w-1 rounded-full bg-foreground/35 motion-safe:transition-[left,width]",
            live && "bg-foreground/70 motion-safe:animate-pulse",
          )}
          style={{ left: "min(" + left + "%, calc(100% - 4px))", width: width + "%" }}
        />
      </span>
      {label}
    </span>
  );
}
