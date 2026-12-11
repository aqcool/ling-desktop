/**
 * @author: @kokonutui
 * @description: AI Terminal
 * @version: 1.1.0
 * @date: 2026-12-07
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import type { ComponentProps, ReactNode } from "react";
import { cn } from "../lib/utils.js";

export default function AITerminal({
  command,
  running,
  failed,
  children,
  className,
  ...props
}: Omit<ComponentProps<"div">, "command"> & {
  command: ReactNode;
  running: boolean;
  failed: boolean;
}) {
  return (
    <div
      data-kokonut-terminal=""
      data-terminal-state={running ? "running" : failed ? "failed" : "done"}
      className={cn(
        "min-w-0 overflow-hidden rounded-2xl border border-border/85 bg-card text-ui-base",
        "shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_2px_10px_rgb(0_0_0/0.05)]",
        "transition-[border-color,box-shadow] duration-200 motion-reduce:transition-none",
        running && "border-brand/35 shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_2px_14px_rgb(0_0_0/0.07)]",
        failed && "border-destructive/35 bg-destructive/[0.02]",
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          "flex items-start gap-2.5 bg-linear-to-b from-surface/90 to-surface/45 px-3.5 py-2.5 text-foreground",
          failed && "from-destructive/[0.08] to-destructive/[0.03]",
        )}
      >
        {running ? (
          <span
            aria-hidden="true"
            className="relative mt-1.5 flex size-2 shrink-0 items-center justify-center"
          >
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand/60 motion-reduce:hidden" />
            <span className="relative inline-flex size-1.5 rounded-full bg-brand" />
          </span>
        ) : null}
        <div className="min-w-0 flex-1">{command}</div>
      </div>
      <div className="min-w-0 border-t border-border/70 bg-background/40 px-3.5 py-3 empty:hidden">
        {children}
      </div>
    </div>
  );
}
