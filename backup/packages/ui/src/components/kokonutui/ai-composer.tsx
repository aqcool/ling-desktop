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
        "relative size-8 cursor-pointer overflow-hidden rounded-full bg-brand text-foreground-inverse hover:bg-brand/85",
        "shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_2px_6px_rgb(0_0_0/0.18)]",
        "motion-safe:transition-[transform,background-color,box-shadow] motion-safe:duration-150 motion-safe:active:scale-95",
        "disabled:bg-foreground/[0.06] disabled:text-foreground-subtle disabled:opacity-100 disabled:shadow-none",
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
