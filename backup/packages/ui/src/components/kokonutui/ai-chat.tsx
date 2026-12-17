"use client";

/**
 * @author: @kokonutui
 * @description: AI Chat
 * @version: 1.1.0
 * @date: 2026-12-07
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { useState, type ComponentProps, type ReactNode, type Ref } from "react";
import { cn } from "@/components/lib/utils.js";
import { motion, useReducedMotion } from "motion/react";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

// 虚拟列表掌管滚动和行复用。重新进入视口的历史消息无需播放新消息动画。
export default function AIChat({ children }: { children: ReactNode }) {
  return (
    <div
      data-v4-user-input-bubble="true"
      className="flex max-w-full flex-col gap-2 rounded-2xl rounded-br-md bg-user-message-bubble px-4 py-2.5 text-ui-base font-normal leading-normal tracking-normal text-foreground @min-[624px]/conversation:max-w-xl"
    >
      {children}
    </div>
  );
}

// 只在新回复首次流入时淡入。旧消息滚回视口时不重播，也不拆开 Markdown 或插件节点，不改变虚拟行高。
export function Reply({
  children,
  streaming,
  ref,
}: {
  children: ReactNode;
  streaming: boolean;
  ref?: Ref<HTMLDivElement>;
}) {
  const [arrivedLive] = useState(streaming);
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      ref={ref}
      data-conversation-selectable="true"
      data-kokonut-reply={streaming ? "streaming" : "complete"}
      initial={arrivedLive && !reduceMotion ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={{ duration: reduceMotion ? 0 : 0.22, ease: EASE_OUT }}
      className="w-full min-w-0 text-ui-base font-normal leading-normal text-foreground"
    >
      {children}
      {streaming && (
        <span
          aria-hidden="true"
          data-reply-cursor=""
          className="mt-1.5 inline-flex items-center gap-1"
        >
          <span className="size-2 rounded-full bg-foreground-subtle motion-safe:animate-pulse" />
        </span>
      )}
    </motion.div>
  );
}

// AI Chat 的输入区直接承载 Lexical，草稿、组合输入和提交都由现有编辑器处理。
export function Composer({
  layout,
  className,
  ...props
}: ComponentProps<"div"> & { layout: "stacked" | "inline" }) {
  return (
    <div
      data-kokonut-composer=""
      data-ai-chat-composer={layout}
      data-composer-layout={layout}
      className={cn(
        "relative flex min-w-0 overflow-hidden border bg-input",
        "transition-[border-color,box-shadow] duration-150 hover:border-input-border-hover motion-reduce:transition-none",
        layout === "inline"
          ? [
              "flex-row flex-wrap items-end gap-2 rounded-2xl border-input-border/80 p-2 focus-within:border-input-border-focused",
              "shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-16px_rgb(0_0_0/0.18)] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_12px_32px_-16px_rgb(0_0_0/0.7)]",
            ]
          : [
              "min-h-[82px] flex-col gap-0.5 rounded-[20px] border-input-border px-1.5 pt-3.5 pb-1 focus-within:border-input-border-focused/50",
              "shadow-[0_1px_2px_rgb(0_0_0/0.03),0_8px_18px_-6px_rgb(0_0_0/0.08)] dark:shadow-[0_8px_18px_-6px_rgb(0_0_0/0.35)]",
            ],
        className,
      )}
      {...props}
    />
  );
}
