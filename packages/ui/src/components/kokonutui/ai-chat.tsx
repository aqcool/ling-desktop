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

import { useState, type ReactNode, type Ref } from "react";
import { motion, useReducedMotion } from "motion/react";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

// 虚拟列表掌管滚动和行复用。重新进入视口的历史消息无需播放新消息动画。
export default function AIChat({ children }: { children: ReactNode }) {
  return (
    <div
      data-v4-user-input-bubble="true"
      className="flex max-w-full flex-col gap-2 rounded-2xl rounded-br-md bg-linear-to-b from-surface to-user-message-bubble px-4 py-2.5 text-ui-base text-foreground shadow-[inset_0_1px_0_var(--color-input),0_2px_6px_rgb(0_0_0/0.05)] ring-1 ring-inset ring-border/90 @min-[624px]/conversation:max-w-xl"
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
      className="w-full min-w-0 text-ui-base"
    >
      {children}
      {streaming && (
        <span
          aria-hidden="true"
          data-reply-cursor=""
          className="mt-1.5 inline-flex items-center gap-1"
        >
          <span className="size-2 rounded-full bg-linear-to-br from-indigo-400 via-violet-500 to-fuchsia-500 shadow-[0_0_10px_rgb(139_92_246/0.55)] motion-safe:animate-pulse" />
        </span>
      )}
    </motion.div>
  );
}
