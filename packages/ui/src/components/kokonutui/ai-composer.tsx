"use client";

/**
 * @author: @kokonutui
 * @description: AI Composer
 * @version: 1.1.0
 * @date: 2026-12-06
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import type { ComponentProps } from "react";
import { ArrowUpIcon, SquareIcon } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button.js";
import { Spinner } from "@/components/ui/spinner.js";
import { cn } from "@/components/lib/utils.js";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

// 保留上游的外框、输入面和按钮层次。由宿主插入 Lexical、附件和扩展工具栏。
export default function AIComposer({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-kokonut-composer=""
      className={cn(
        "relative flex flex-col gap-3 overflow-hidden rounded-2xl border border-input-border bg-linear-to-b from-input to-surface/65 p-3",
        "shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_2px_10px_rgb(0_0_0/0.05)] ring-4 ring-surface/80",
        "transition-[background-color,border-color,box-shadow] duration-200 hover:border-input-border-hover",
        "focus-within:border-input-border-focused focus-within:from-input-focused focus-within:to-input focus-within:ring-brand/10 focus-within:shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_4px_18px_rgb(0_0_0/0.08)]",
        "motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

// 三种状态共用同一个按钮尺寸，图标切换时工具栏无需重新分配宽度。
export function AIComposerAction({
  face,
  className,
  ...props
}: ComponentProps<typeof Button> & { face: "send" | "pending" | "stop" }) {
  const reduceMotion = useReducedMotion();
  return (
    <Button
      type={face === "stop" ? "button" : "submit"}
      size="icon-md"
      aria-busy={face === "pending"}
      className={cn(
        "relative cursor-pointer overflow-hidden rounded-full bg-brand text-foreground-inverse hover:bg-brand/85",
        "shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_2px_6px_rgb(0_0_0/0.18)]",
        "motion-safe:transition-[transform,background-color,box-shadow] motion-safe:duration-150 motion-safe:active:scale-95",
        "disabled:bg-selected disabled:text-foreground-subtle disabled:opacity-100 disabled:shadow-none",
        className,
      )}
      {...props}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={face}
          aria-hidden="true"
          className="grid place-items-center"
          initial={reduceMotion ? false : { opacity: 0, scale: 0.72, y: 2 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={reduceMotion ? undefined : { opacity: 0, scale: 0.72, y: -2 }}
          transition={{ duration: reduceMotion ? 0 : 0.14, ease: EASE_OUT }}
        >
          {face === "stop" ? (
            <SquareIcon className="size-3.5 fill-current" />
          ) : face === "pending" ? (
            <Spinner className="size-4" />
          ) : (
            <ArrowUpIcon className="size-4" />
          )}
        </motion.span>
      </AnimatePresence>
      <span className="sr-only">{props["aria-label"]}</span>
    </Button>
  );
}
