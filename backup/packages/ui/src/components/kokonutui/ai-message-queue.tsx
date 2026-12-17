/**
 * @author: @kokonutui
 * @description: AI Message Queue
 * @version: 1.2.0
 * @date: 2026-10-21
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import type { ComponentProps } from "react";
import { cn } from "../lib/utils.js";

export default function AIMessageQueue({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-kokonut-queue=""
      className={cn(
        "relative z-0 w-full overflow-hidden rounded-t-2xl border border-b-0 border-border/85 bg-linear-to-b from-surface/95 to-surface/75 p-1.5 backdrop-blur-md",
        "shadow-[inset_0_1px_0_rgb(255_255_255/0.07)]",
        className,
      )}
      {...props}
    />
  );
}

export function QueueMessage({
  dragging,
  pending,
  className,
  ...props
}: ComponentProps<"li"> & { dragging: boolean; pending: boolean }) {
  return (
    <li
      data-kokonut-queue-item=""
      data-dragging={dragging || undefined}
      data-pending={pending || undefined}
      className={cn(
        "group/row relative flex min-w-0 items-center gap-1.5 rounded-xl bg-card/90 py-1 pr-1.5 pl-1 ring-1 ring-inset ring-border/70",
        "shadow-[0_1px_2px_rgb(0_0_0/0.03)] transition-[background-color,box-shadow,ring-color,opacity] duration-150 motion-reduce:transition-none",
        "hover:bg-card hover:ring-border-hover",
        dragging && "scale-[1.01] bg-card shadow-md ring-brand/40",
        pending && "opacity-60",
        className,
      )}
      {...props}
    />
  );
}
