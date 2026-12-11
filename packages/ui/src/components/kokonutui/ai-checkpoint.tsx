/**
 * @author: @kokonutui
 * @description: AI Checkpoint
 * @version: 1.0.0
 * @date: 2026-12-07
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { type ComponentProps } from "react";
import { cn } from "@/components/lib/utils.js";
import { motion, AnimatePresence, MotionConfig } from "motion/react";
import { Check, History, LoaderCircle } from "lucide-react";

export const checkpointSurface =
  "overflow-hidden rounded-2xl border border-card-border bg-card shadow-xs";
export function CheckpointFile({
  kind,
  className,
  ...props
}: ComponentProps<"div"> & { kind: "safe" | "unsafe" | "ignored" }) {
  return (
    <div
      data-checkpoint-file={kind}
      className={cn(
        "flex min-w-0 items-center justify-between gap-3 rounded-lg border border-border bg-surface px-2.5 py-2 before:size-1.5 before:shrink-0 before:rounded-full",
        kind === "safe"
          ? "before:bg-success"
          : kind === "unsafe"
            ? "before:bg-warning"
            : "before:bg-foreground-subtlest",
        className,
      )}
      {...props}
    />
  );
}

export default function AICheckpoint({
  turnId,
  timestamp,
  reverted,
  pending,
  children,
}: {
  turnId: string;
  timestamp: number;
  reverted: boolean;
  pending: boolean;
  children: React.ReactNode;
}) {
  const phase = pending ? "pending" : reverted ? "restored" : "saved";
  const Icon = pending ? LoaderCircle : reverted ? Check : History;
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        layout="size"
        data-checkpoint-turn={turnId}
        data-state={phase}
        className="relative flex min-h-10 items-center gap-2 bg-foreground/[0.02] px-2"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={phase}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -5 }}
            className={cn(
              "inline-flex items-center gap-1 text-ui-xs tabular-nums text-foreground-subtle",
              reverted && "text-success",
            )}
          >
            <Icon className={cn("size-3.5", pending && "motion-safe:animate-spin")} />
            <time
              className="hidden @md/conversation:block"
              dateTime={new Date(timestamp).toISOString()}
            >
              {new Date(timestamp).toLocaleTimeString(undefined, {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>
          </motion.span>
        </AnimatePresence>
        {children}
        {pending && (
          <motion.span
            className="absolute inset-x-0 bottom-0 h-px origin-left bg-brand"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
          />
        )}
      </motion.div>
    </MotionConfig>
  );
}
