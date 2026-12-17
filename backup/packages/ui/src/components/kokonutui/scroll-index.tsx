/**
 * @author: @dorianbaffier
 * @description: Scroll Index
 * @version: 1.0.0
 * @date: 2026-10-15
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import type { ComponentProps } from "react";
import { cn } from "@/components/lib/utils.js";

import { ActionButton } from "./command-button.js";

// 位置、邻近刻度和跳转都由会话虚拟列表计算，避免另建滚动监听或测量隐藏的轮次。
export default function ScrollIndexTick({
  active,
  muted,
  intensity,
  scale,
  className,
  ...props
}: ComponentProps<"button"> & {
  active: boolean;
  muted: boolean;
  intensity: number;
  scale: number;
}) {
  return (
    <ActionButton
      data-kokonut-tick=""
      className={cn(
        "flex h-2.5 w-6 items-center justify-start rounded-sm focus-visible:ring-2 focus-visible:ring-input-border-focused focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
      {...props}
    >
      <span className="ling-turn-navigator-enter block" aria-hidden="true">
        <span
          className={cn(
            "block h-0.5 w-3 origin-left rounded-full transition-[opacity,transform,background-color] duration-150 ease-out motion-reduce:transition-none",
            muted && !active ? "bg-foreground-subtlest" : "bg-foreground",
          )}
          style={{
            opacity: intensity,
            transform: `scaleX(${Math.min(scale, 2)})`,
          }}
        />
      </span>
    </ActionButton>
  );
}
