/**
 * @author: @dorianbaffier
 * @description: Status Island
 * @version: 1.0.0
 * @date: 2026-10-15
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { type ComponentProps, useId, useRef, useLayoutEffect, useState } from "react";
import { cn } from "@/components/lib/utils.js";
import CommandButton from "./command-button.js";
import { motion, LayoutGroup, MotionConfig } from "motion/react";

export default function StatusIsland({
  className,
  ...props
}: ComponentProps<typeof CommandButton>) {
  return (
    <CommandButton
      type="button"
      variant="outline"
      size="sm"
      className={cn(
        "relative grid h-8 min-w-min max-w-64 shrink gap-1.5 overflow-clip rounded-full border-[0.5px] border-input-border bg-input/95 bg-clip-border pl-2 pr-2.5 text-ui-base shadow-(--shadow-composer-soft) backdrop-blur-md @max-[640px]:gap-1",
        "transition-[background-color,border-color,box-shadow] duration-200 data-[state=open]:border-foreground/25 data-[state=open]:bg-card data-[state=open]:shadow-xs motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

export function StatusIslandRow({
  children,
  ref,
  active,
  onActivate,
}: {
  children: React.ReactNode;
  ref: React.RefObject<HTMLDivElement | null>;
  active: string | null;
  onActivate: (value: string) => void;
}) {
  const id = useId();
  const island = useRef<HTMLDivElement>(null);
  const [highlight, setHighlight] = useState<{ width: number; x: number } | null>(null);
  useLayoutEffect(() => {
    const root = island.current;
    const target = root?.querySelector<HTMLElement>(
      '[data-status-capsule="' + CSS.escape(active ?? "") + '"]',
    );
    if (!root || !target) {
      setHighlight(null);
      return;
    }
    const measure = () => setHighlight({ width: target.offsetWidth, x: target.offsetLeft });
    const resize = new ResizeObserver(measure);
    resize.observe(root);
    resize.observe(target);
    measure();
    return () => resize.disconnect();
  }, [active]);
  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id={id}>
        <div
          ref={ref}
          data-testid="composer-status-row"
          className="flex min-w-0 max-w-full items-center justify-center gap-0 pb-4 not-has-[[data-status-capsule]]:hidden"
        >
          <div
            ref={island}
            data-status-island=""
            className="relative isolate flex w-fit min-w-0 max-w-full items-center gap-0 rounded-full border-[0.5px] border-transparent p-0.5 [&_[data-status-capsule]]:border-transparent [&_[data-status-capsule]]:bg-transparent [&_[data-status-capsule]]:shadow-none [&_[data-status-capsule]]:hover:bg-foreground/5"
            onKeyDown={(e) => {
              if (
                !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key) ||
                e.defaultPrevented ||
                !(e.target instanceof HTMLElement) ||
                !e.currentTarget.contains(e.target)
              )
                return;
              const items = [
                ...e.currentTarget.querySelectorAll<HTMLButtonElement>(
                  "button[data-status-capsule]:enabled",
                ),
              ];
              const at = items.indexOf(e.target as HTMLButtonElement);
              if (at < 0) return;
              e.preventDefault();
              e.stopPropagation();
              const next =
                items[
                  e.key === "Home"
                    ? 0
                    : e.key === "End"
                      ? items.length - 1
                      : (at + (e.key === "ArrowLeft" ? -1 : 1) + items.length) % items.length
                ];
              next?.focus();
              if (active && next?.dataset.statusCapsule) onActivate(next.dataset.statusCapsule);
            }}
          >
            {/* 只缩放岛的底板。缩放按钮会污染文字宽度测量，导致临界宽度反复折叠。 */}
            <motion.span
              aria-hidden="true"
              data-status-island-surface=""
              className="pointer-events-none absolute -inset-[0.5px] -z-20 rounded-full border-[0.5px] border-input-border bg-input shadow-(--shadow-composer-soft)"
              layout
              transition={{ type: "spring", stiffness: 420, damping: 42 }}
            />
            {highlight && (
              <motion.span
                aria-hidden="true"
                initial={false}
                animate={highlight}
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="pointer-events-none absolute inset-y-0.5 left-0 -z-10 rounded-full bg-foreground/10"
              />
            )}
            {children}
          </div>
        </div>
      </LayoutGroup>
    </MotionConfig>
  );
}
