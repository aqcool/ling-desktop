/**
 * @author: @dorianbaffier
 * @description: Tool Dock
 * @version: 2.0.0
 * @date: 2026-10-14
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import type { ComponentProps } from "react";
import { cn } from "../lib/utils.js";

import { GripVertical, Ellipsis, Check } from "lucide-react";
import { useState, useRef } from "react";
import { motion, useMotionValue, useReducedMotion, animate } from "motion/react";
import { Popover } from "radix-ui";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
function rovingStep(key: string, vertical: boolean, i: number, n: number) {
  if (key === (vertical ? "ArrowDown" : "ArrowRight")) {
    return (i + 1) % n;
  }
  if (key === (vertical ? "ArrowUp" : "ArrowLeft")) {
    return (i - 1 + n) % n;
  }
  if (key === "Home") {
    return 0;
  }
  if (key === "End") {
    return n - 1;
  }
  return -1;
}

export default function Toolbar({
  className,
  compact,
  children,
  ...props
}: ComponentProps<"div"> & { compact?: boolean }) {
  if (!compact)
    return (
      <div className={cn("flex min-w-0 items-center gap-1", className)} {...props}>
        {children}
      </div>
    );
  return (
    <ToolDock className={className} {...props}>
      {children}
    </ToolDock>
  );
}
function ToolDock({ className, children, onKeyDown, ...props }: ComponentProps<"div">) {
  const zh = useZCodeIntl().locale.startsWith("zh");
  const reduced = useReducedMotion();
  const dock = useRef<HTMLDivElement | null>(null);
  const x = useMotionValue(0);
  const drag = useRef<{ start: number; initial: number } | null>(null);
  const [edge, setEdge] = useState<"left" | "right" | null>(null);
  const [menu, setMenu] = useState(false);
  function limits() {
    const el = dock.current;
    if (!el) return { left: 0, right: 0 };
    const frame = el.closest<HTMLElement>("[data-row-id]") ?? el.parentElement;
    if (!frame) return { left: 0, right: 0 };
    const bounds = frame.getBoundingClientRect(),
      self = el.getBoundingClientRect();
    const left = bounds.left - self.left + x.get();
    return { left, right: left + Math.max(0, bounds.width - self.width) };
  }
  function snap(side: "left" | "right" | null) {
    setEdge(side);
    const target = side ? limits()[side] : 0;
    if (reduced) x.set(target);
    else animate(x, target, { type: "spring", stiffness: 420, damping: 32 });
  }
  const choices = [
    ["left", zh ? "左侧停靠" : "Dock left"],
    ["right", zh ? "右侧停靠" : "Dock right"],
    [null, zh ? "恢复位置" : "Reset position"],
  ] as const;
  return (
    <div
      {...props}
      className={cn(
        "relative flex w-fit min-w-0 max-w-full items-center",
        menu && "opacity-100",
        className,
      )}
    >
      <motion.div
        ref={dock}
        role="toolbar"
        aria-label={zh ? "消息操作" : "Message actions"}
        style={{ x }}
        data-edge={edge ?? "auto"}
        className="flex min-w-0 max-w-full items-center gap-1 rounded-xl bg-foreground/[0.03] p-0.5 [&_button]:rounded-lg [&_button:hover]:bg-foreground/[0.075]"
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented || !e.currentTarget.contains(e.target as Node)) return;
          const buttons = [
            ...e.currentTarget.querySelectorAll<HTMLButtonElement>(
              'button:enabled:not([aria-disabled="true"])',
            ),
          ].filter((el) => el.offsetWidth);
          const next = rovingStep(
            e.key,
            false,
            buttons.indexOf(e.target as HTMLButtonElement),
            buttons.length,
          );
          if (next >= 0) {
            e.preventDefault();
            e.stopPropagation();
            buttons[next]?.focus();
          }
        }}
      >
        <button
          type="button"
          className="touch-none cursor-grab px-0.5 py-1 text-foreground-subtle active:cursor-grabbing"
          aria-label={zh ? "拖动停靠，回车切换边缘" : "Drag to dock, Enter to switch edge"}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              snap(edge === "right" ? "left" : "right");
            }
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            x.stop();
            drag.current = { start: e.clientX, initial: x.get() };
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const { left, right } = limits();
            x.set(
              Math.max(
                left,
                Math.min(right, drag.current.initial + e.clientX - drag.current.start),
              ),
            );
          }}
          onPointerUp={(e) => {
            if (!drag.current) return;
            const { left, right } = limits();
            const click = Math.abs(e.clientX - drag.current.start) < 3;
            drag.current = null;
            snap(click ? edge : x.get() < (left + right) / 2 ? "left" : "right");
          }}
          onLostPointerCapture={() => {
            if (drag.current) {
              drag.current = null;
              snap(edge);
            }
          }}
        >
          <GripVertical className="size-3.5" />
        </button>
        {children}
        <Popover.Root open={menu} onOpenChange={setMenu}>
          <Popover.Trigger aria-label={zh ? "工具坞选项" : "Dock options"} className="p-1">
            <Ellipsis className="size-4" />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              side="top"
              sideOffset={6}
              collisionPadding={8}
              className="z-60 grid min-w-32 gap-0.5 rounded-xl border border-border bg-popover p-1 text-ui-sm shadow-lg"
            >
              {choices.map(([side, label]) => (
                <Popover.Close
                  key={label}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-hover"
                  onClick={() => snap(side)}
                >
                  {label}
                  {side === edge && <Check className="size-3.5" />}
                </Popover.Close>
              ))}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </motion.div>
    </div>
  );
}
