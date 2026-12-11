/**
 * @author: @kokonutui
 * @description: AI Plan
 * @version: 1.0.0
 * @date: 2026-12-07
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import type { ComponentProps } from "react";
import { cn } from "@/components/lib/utils.js";

import { Card } from "../ui/card.js";

export default function AIPlan({
  className,
  streaming,
  ...props
}: ComponentProps<typeof Card> & { streaming?: boolean }) {
  return (
    <Card
      data-kokonut-plan=""
      data-streaming={streaming || undefined}
      className={cn("relative min-w-0 gap-2 rounded-2xl bg-card py-0 shadow-xs", className)}
      {...props}
    />
  );
}

// Markdown 列表里的每个步骤沿同一条线排布，保留原本的序号和勾选状态。
export const planSteps =
  "[&_ol>li]:relative [&_ol>li]:border-l [&_ol>li]:border-border [&_ol>li]:pl-3 [&_ol>li]:marker:font-medium [&_ol>li]:marker:text-foreground-subtle [&_ol>li:last-child]:border-transparent";

// 段数与顺序来自现有计划，完成项即便从正文隐藏，也在进度条中保留位置。
export function PlanSegments({
  steps,
  label,
}: {
  steps: readonly { id: string; status: "pending" | "completed" | "inProgress" }[];
  label: string;
}) {
  const done = steps.filter((s) => s.status === "completed").length;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={done}
      aria-valuemin={0}
      aria-valuemax={steps.length}
      data-plan-segments=""
      className="mx-3 mt-1 mb-2 flex h-1 gap-0.5 overflow-hidden rounded-full"
    >
      {steps.map((step) => (
        <span
          key={step.id}
          className={cn(
            "relative min-w-0 flex-1 overflow-hidden rounded-full bg-foreground/10 motion-safe:transition-colors",
            step.status === "completed" && "bg-foreground",
            step.status === "inProgress" && "bg-foreground/40",
          )}
        >
          {step.status === "inProgress" && (
            <span className="absolute inset-0 bg-linear-to-r from-transparent via-foreground to-transparent bg-size-[250%_100%] motion-safe:animate-[kokonut-reasoning-sweep_1.6s_linear_infinite]" />
          )}
        </span>
      ))}
    </div>
  );
}
