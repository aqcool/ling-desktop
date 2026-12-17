/**
 * @author: @dorianbaffier
 * @description: Morph Popover
 * @version: 1.0.0
 * @date: 2026-10-15
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import type * as React from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { cn } from "../lib/utils.js";

// 动画放在实际 Content 节点，Radix 才能等退出动画结束后释放焦点并卸载门户。
export const overlaySurface =
  "rounded-xl border border-popover-border bg-popover shadow-[0_2px_5px_rgb(0_0_0/0.035),0_16px_40px_-16px_rgb(0_0_0/0.22)] dark:shadow-[0_2px_6px_rgb(0_0_0/0.15),0_18px_48px_-14px_rgb(0_0_0/0.65)] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:animate-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-[0.97] data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-[0.98]";
export const menuSurface = cn(overlaySurface, "bg-menu p-1 text-foreground");
export const modalSurface = cn(
  overlaySurface,
  "rounded-2xl shadow-[0_8px_24px_-12px_rgb(0_0_0/0.12),0_30px_80px_-24px_rgb(0_0_0/0.28)]",
);
// Radix 负责定位和退出时机。读取未缩放的定位外壳，防止首帧入场动画影响几何计算。
export function measureMorph(panel: HTMLElement, source: HTMLElement, container: DOMRect) {
  const a = source.getBoundingClientRect(),
    b = container;
  if (!a.width || !a.height || !b.width || !b.height) return;
  panel.style.setProperty("--morph-x", a.x + a.width / 2 - b.x - b.width / 2 + "px");
  panel.style.setProperty("--morph-y", a.y + a.height / 2 - b.y - b.height / 2 + "px");
  panel.style.setProperty("--morph-sx", String(a.width / b.width));
  panel.style.setProperty("--morph-sy", String(a.height / b.height));
  panel.style.setProperty("--morph-radius", getComputedStyle(source).borderRadius);
  panel.dataset.kokonutMorph = "true";
}
export default function MorphPopover({
  className,
  align = "center",
  sideOffset = 4,
  onAnimationStart,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        onAnimationStart={(e) => {
          onAnimationStart?.(e);
          const panel = e.currentTarget;
          if (
            e.target !== panel ||
            panel.dataset.state !== "open" ||
            !panel.id ||
            panel.dataset.kokonutMorph
          )
            return;
          const source = panel.ownerDocument.querySelector<HTMLElement>(
            '[aria-controls="' + CSS.escape(panel.id) + '"]',
          );
          const rect = panel.parentElement?.getBoundingClientRect();
          if (source && rect) measureMorph(panel, source, rect);
        }}
        align={align}
        sideOffset={sideOffset}
        className={cn(
          // Popover 与 tooltip 同为 z-50 时，后挂载的辅助提示会覆盖正在操作的浮层。
          overlaySurface,
          "z-[60] flex w-72 origin-(--radix-popover-content-transform-origin) flex-col gap-4 p-2.5 text-ui-base text-popover-foreground overflow-hidden outline-hidden data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}
