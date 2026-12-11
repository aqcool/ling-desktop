/**
 * @author: @kokonutui
 * @description: AI Tool Approval
 * @version: 1.0.0
 * @date: 2026-10-15
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { type ComponentProps, useEffect, useState, useRef, useId } from "react";
import { cn } from "../lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { motion, AnimatePresence } from "motion/react";
import { ChevronRight } from "lucide-react";

export function ApprovalSurface({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "w-full rounded-[20px] bg-foreground/[0.045] p-1.5 ring-1 ring-inset ring-border",
        className,
      )}
      {...props}
    />
  );
}

export default function AIToolApproval({
  bounded,
  children,
  className,
  ...props
}: ComponentProps<"div"> & { bounded: boolean }) {
  return (
    <ApprovalSurface className={className} {...props}>
      <div
        className={cn(
          "rounded-2xl bg-popover shadow-xs ring-1 ring-border",
          bounded
            ? "max-h-[min(72dvh,42rem)] overflow-y-auto overscroll-contain [@media(min-height:36rem)]:flex [@media(min-height:36rem)]:flex-col [@media(min-height:36rem)]:overflow-hidden"
            : "overflow-hidden",
        )}
        data-permission-dialog-bounded={bounded ? "true" : undefined}
      >
        {children}
      </div>
    </ApprovalSurface>
  );
}

const HOLD_MS = 900;
export function HoldToAllow({ onConfirm }: { onConfirm: () => void }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const start = () => {
    // A key and a pointer can both start a hold; keep only one timer.
    if (timer.current) {
      clearTimeout(timer.current);
    }
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setHolding(false);
      onConfirm();
    }, HOLD_MS);
  };
  const stop = () => {
    setHolding(false);
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };
  useEffect(() => {
    const cancel = () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
        setHolding(false);
      }
    };
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", cancel);
    return () => {
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", cancel);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);
  const label = useZCodeIntl().locale.startsWith("zh") ? "按住以允许" : "Hold to allow";
  return (
    <button
      aria-label={label}
      data-hold-approval=""
      className="relative h-8 select-none overflow-hidden rounded-full bg-red-50 px-3.5 font-medium text-red-700 text-ui-sm outline-hidden ring-1 ring-red-600/15 focus-visible:ring-2 focus-visible:ring-red-500 in-[.dark]:bg-red-500/10 in-[.dark]:text-red-300 in-[.dark]:ring-red-400/20"
      onBlur={stop}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === "Escape") stop();
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          event.stopPropagation();
          if (!event.repeat) start();
        }
      }}
      onKeyUp={(event) => {
        if (event.key === " " || event.key === "Enter") {
          stop();
        }
      }}
      onLostPointerCapture={stop}
      onPointerCancel={stop}
      onPointerDown={(event) => {
        // A right click or a pen's barrel button is not a hold.
        if (event.button === 0) {
          start();
        }
      }}
      onPointerLeave={stop}
      onPointerUp={stop}
      type="button"
    >
      {label}
      <span
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center bg-red-600 text-white"
        style={{
          clipPath: holding ? "inset(0 0 0 0)" : "inset(0 100% 0 0)",
          transition: holding
            ? `clip-path ${HOLD_MS}ms linear`
            : "clip-path 200ms cubic-bezier(0.23, 1, 0.32, 1)",
        }}
      >
        {label}
      </span>
    </button>
  );
}

export function ToolTrace({ active, lines }: { active: boolean; lines: string[] }) {
  const zh = useZCodeIntl().locale.startsWith("zh");
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  return (
    <div className="mt-1">
      {!active && (
        <button
          type="button"
          className="flex items-center gap-1 text-ui-sm text-foreground-subtle"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded(!expanded)}
        >
          <ChevronRight className={cn("size-3.5 transition-transform", expanded && "rotate-90")} />
          {zh ? "查看输出" : "View output"}
        </button>
      )}
      <AnimatePresence initial={false}>
        {(active || expanded) && (
          <motion.div
            id={id}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-md bg-foreground/5 p-2 text-ui-sm">
              {lines.join("\n")}
            </pre>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
