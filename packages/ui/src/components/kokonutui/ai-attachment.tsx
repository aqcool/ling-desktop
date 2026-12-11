/**
 * @author: @kokonutui
 * @description: AI Attachment
 * @version: 1.1.0
 * @date: 2026-11-05
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { type ComponentProps, useState } from "react";
import { cn } from "../lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { motion, useReducedMotion } from "motion/react";

export default function AIAttachment({
  variant,
  className,
  ...props
}: ComponentProps<"div"> & { variant: "grid" | "inline" | "list" }) {
  return (
    <div
      className={cn(
        "group relative min-w-0 rounded-xl bg-card text-foreground shadow-xs ring-1 ring-inset ring-border transition-colors",
        variant === "grid" && "size-24 overflow-hidden",
        variant === "inline" &&
          "flex h-8 max-w-full select-none items-center gap-1.5 overflow-hidden p-1 pr-2.5 text-ui-base font-medium [--attachment-bg:var(--color-card)]",
        variant === "list" && "flex w-full items-center gap-2.5 rounded-2xl p-2 pr-3",
        props.role === "button" &&
          "cursor-pointer hover:bg-surface hover:ring-border-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-input-border-focused",
        className,
      )}
      {...props}
    />
  );
}

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const LINES = [92, 100, 84, 96, 70, 100, 88, 60];
const CITED_LINE = 3;
type PageState = "waiting" | "reading" | "read";
function Page({
  index,
  state,
  lit,
  pageMs,
  reduce,
}: {
  index: number;
  state: PageState;
  lit: boolean;
  pageMs: number;
  reduce: boolean;
}) {
  const lines = index === 0 ? 5 : 7;
  return (
    <motion.div
      animate={{
        y: lit && !reduce ? -3 : 0,
        opacity: state === "waiting" ? 0.45 : 1,
      }}
      className={cn(
        "relative flex aspect-[3/4] min-w-0 flex-col gap-[2px] overflow-hidden rounded-[3px] bg-white p-[3px] ring-1 transition-[box-shadow] duration-200 in-[.dark]:bg-zinc-800",
        state === "reading" && "ring-blue-500/60 in-[.dark]:ring-blue-400/60",
        state !== "reading" &&
          (lit
            ? "ring-orange-500 in-[.dark]:ring-orange-400"
            : "ring-black/[0.1] in-[.dark]:ring-white/10"),
      )}
      initial={false}
      transition={{ duration: 0.25, ease: EASE_OUT }}
    >
      {index === 0 && (
        <span className="mb-[2px] h-[3px] w-3/5 rounded-full bg-zinc-400 in-[.dark]:bg-zinc-500" />
      )}
      {Array.from({ length: lines }, (_, l) => (
        <span
          className={cn(
            "h-[1.5px] rounded-full transition-colors duration-300",
            state === "waiting"
              ? "bg-zinc-200 in-[.dark]:bg-zinc-700"
              : "bg-zinc-300 in-[.dark]:bg-zinc-600",
            lit && l === CITED_LINE && "bg-orange-500 in-[.dark]:bg-orange-400",
          )}
          // biome-ignore lint/suspicious/noArrayIndexKey: lines are decoration
          key={l}
          style={{ width: `${LINES[(l + index) % LINES.length]}%` }}
        />
      ))}
      {state === "reading" && (
        <motion.span
          animate={{ y: "0%" }}
          className="absolute inset-0 border-blue-500 border-b bg-blue-500/[0.08] in-[.dark]:border-blue-400 in-[.dark]:bg-blue-400/10"
          initial={{ y: "-100%" }}
          transition={{ duration: pageMs / 1000, ease: "linear" }}
        />
      )}
    </motion.div>
  );
}

/** A page citation. Hover or focus it to light the page it points at. */
function Cite({
  onPick,
  page,
  active,
  onLight,
}: {
  onPick: (page: number) => void;
  page: number;
  active: boolean;
  onLight: (page: number | null) => void;
}) {
  return (
    <button
      aria-label={`Page ${page}`}
      className={cn(
        "mx-0.5 inline-flex h-5 translate-y-[-1px] items-center rounded-full px-1.5 align-middle font-medium text-ui-sm tabular-nums outline-hidden transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-orange-500/40",
        active
          ? "bg-orange-100 text-orange-900 in-[.dark]:bg-orange-400/20 in-[.dark]:text-orange-200"
          : "bg-zinc-100 text-zinc-600 in-[.dark]:bg-white/[0.08] in-[.dark]:text-zinc-300",
      )}
      onClick={() => onPick(page)}
      onBlur={() => onLight(null)}
      onFocus={() => onLight(page)}
      onPointerEnter={(e) => e.pointerType === "mouse" && onLight(page)}
      onPointerLeave={(e) => e.pointerType === "mouse" && onLight(null)}
      type="button"
    >
      p.{page}
    </button>
  );
}

export function PageReferences({
  current,
  total,
  onPick,
}: {
  current: number;
  total: number;
  onPick: (page: number) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const reduce = useReducedMotion();
  const zh = useZCodeIntl().locale.startsWith("zh");
  const start = Math.max(1, Math.min(current - 3, total - 6));
  return (
    <nav
      aria-label={zh ? "文档页码" : "Document pages"}
      className="flex min-w-0 items-center gap-1.5 overflow-x-auto px-2 py-1.5"
    >
      {Array.from({ length: Math.min(7, total) }, (_, i) => i + start).map((p) => (
        <div className="flex shrink-0 items-center" key={p}>
          <button
            type="button"
            className="w-5"
            aria-current={p === current ? "page" : undefined}
            onPointerEnter={() => setHover(p)}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(p)}
            onBlur={() => setHover(null)}
            aria-label={(zh ? "前往第 " : "Go to page ") + p + (zh ? " 页" : "")}
            onClick={() => onPick(p)}
          >
            <Page
              index={p - 1}
              state={p === current ? "read" : "waiting"}
              lit={p === (hover ?? current)}
              reduce={!!reduce}
              pageMs={300}
            />
          </button>
          <Cite page={p} active={p === (hover ?? current)} onLight={setHover} onPick={onPick} />
        </div>
      ))}
    </nav>
  );
}
export function AttachmentProgress({ progress, done }: { progress: number; done: boolean }) {
  const percent = done ? 100 : Math.min(100, Math.max(0, progress));
  return (
    <div
      className="relative h-1 overflow-hidden rounded-full bg-foreground/10"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <motion.div
        className={cn(
          "absolute inset-0 origin-left rounded-full",
          done ? "bg-emerald-500" : "bg-blue-500",
        )}
        initial={false}
        animate={{ scaleX: percent / 100 }}
        transition={{ duration: 0.28, ease: EASE_OUT }}
      />
    </div>
  );
}
