/**
 * @author: @kokonutui
 * @description: AI Todo
 * @version: 1.0.0
 * @date: 2026-12-07
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import type { ComponentProps } from "react";
import { CheckCircle2, Circle } from "lucide-react";
import Loader from "./loader.js";
import { cn } from "@/components/lib/utils.js";
export default function AITodoProgress({ done, total }: { done: number; total: number }) {
  const r = 7;
  const c = 2 * Math.PI * r;
  return (
    <svg
      data-todo-progress=""
      aria-hidden="true"
      className="size-[18px] shrink-0 -rotate-90"
      viewBox="0 0 18 18"
    >
      <circle className="stroke-foreground/10" cx="9" cy="9" fill="none" r={r} strokeWidth="2" />
      <circle
        className="motion-safe:transition-[stroke-dashoffset] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
        cx="9"
        cy="9"
        fill="none"
        r={r}
        stroke="currentColor"
        strokeDasharray={c}
        strokeDashoffset={total === 0 ? c : c * (1 - done / total)}
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  );
}

export type TodoState = "pending" | "in_progress" | "completed";
export function TodoIndicator({
  status,
  completed = false,
  className,
  ...props
}: ComponentProps<"span"> & { status?: TodoState; completed?: boolean }) {
  const state = status ?? (completed ? "completed" : "pending");
  const Icon = state === "in_progress" ? Loader : state === "completed" ? CheckCircle2 : Circle;
  return (
    <span
      data-todo-state={state}
      className={cn(
        "mt-0.5 inline-flex size-4 shrink-0 items-center justify-center",
        state === "completed"
          ? "text-success"
          : state === "pending"
            ? "text-foreground-subtlest"
            : "text-foreground",
        className,
      )}
      {...props}
    >
      <Icon className="size-4" aria-hidden="true" />
    </span>
  );
}
