"use client";

/**
 * @author: @kokonutui
 * @description: AI Model Selector
 * @version: 1.0.0
 * @date: 2026-10-15
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "@/components/lib/utils.js";
import type { ModelEffortProps } from "./contract.js";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

export function EffortGlyph({ count, progress, label, highspeed }: ModelEffortProps) {
  const level = Math.round((progress / 100) * count) - 1;
  return (
    <>
      <span
        aria-hidden="true"
        data-testid="composer-thought-meter"
        data-progress={progress}
        data-highspeed={highspeed}
        className="flex h-3 shrink-0 items-end gap-[2px]"
      >
        {Array.from({ length: count }, (_, i) => (
          <span
            className={cn(
              "w-[3px] rounded-[1px] transition-colors duration-200 motion-reduce:transition-none",
              i <= level ? "bg-orange-500 in-[.dark]:bg-orange-400" : "bg-foreground/20",
            )}
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed bars, never reordered
            key={i}
            style={{
              height: `${((i + 1) / count) * 100}%`,
              // Bars fill bottom up and empty top down.
              transitionDelay: `${(i <= level ? i : count - 1 - i) * 30}ms`,
            }}
          />
        ))}
      </span>
      <span
        className="shrink-0 text-foreground-subtle group-data-[composer-compact=true]/combined:hidden"
        data-composer-thought-label
      >
        {label}
      </span>
    </>
  );
}

interface EffortProps {
  levels: readonly { value: string; label: string }[];
  value: number;
  label: string;
  disabled: boolean;
  onChange: (index: number) => void;
  heading: ReactNode;
  hint: string;
}

export function EffortTrack({
  levels,
  value,
  label,
  disabled,
  onChange,
  heading,
  hint,
}: EffortProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const reduce = useReducedMotion();
  const count = levels.length;
  const choose = (next: number) => {
    if (!disabled && next !== value && next >= 0 && next < count) onChange(next);
  };
  // 等宽档位的命中范围与原生 range 的端点间距不同，按格子取整，避免点击文字却选中邻档。
  const chooseAt = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect?.width) return;
    choose(
      Math.max(0, Math.min(count - 1, Math.floor(((clientX - rect.left) / rect.width) * count))),
    );
  };
  return (
    <div className="mx-1.5 mt-1 shrink-0 border-t border-border/55 pt-3 pb-2">
      {heading}
      {count > 1 && (
        <>
          <div
            className="relative h-8 select-none rounded-full bg-foreground/5 p-0.5 has-focus-visible:ring-2 has-focus-visible:ring-ring"
            data-testid="composer-thought-track"
          >
            <div className="relative flex h-full" ref={trackRef}>
              {/* The thumb glides between stops, and resizes when a model has more
          or fewer levels. */}
              {value >= 0 && (
                <span
                  data-composer-thought-thumb=""
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-y-0 left-0 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.08)] ring-1 ring-black/5 transition-[translate,width] duration-250 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none in-[.dark]:bg-zinc-700 in-[.dark]:ring-white/10",
                    dragging && "duration-150",
                  )}
                  // Moved with translate, which skips layout, rather than left.
                  style={{
                    translate: `${value * 100}% 0`,
                    width: `${100 / count}%`,
                  }}
                />
              )}
              {levels.map((level, index) => (
                <span
                  aria-hidden="true"
                  className={cn(
                    "relative flex min-w-0 flex-1 items-center justify-center text-ui-sm transition-colors duration-150",
                    index === value ? "font-medium text-foreground" : "text-foreground-subtle",
                  )}
                  key={level.value}
                  data-composer-thought-stop=""
                  title={level.label}
                  data-testid={index === value ? "composer-thought-value" : undefined}
                >
                  <span className="truncate px-1">{level.label}</span>
                </span>
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={count - 1}
              step={1}
              value={Math.max(value, 0)}
              data-testid="composer-thought-slider"
              data-levels={JSON.stringify(levels.map((level) => level.value))}
              aria-disabled={disabled}
              aria-label={label}
              aria-valuetext={levels[value]?.label ?? "—"}
              className="absolute inset-0 m-0 size-full cursor-pointer touch-none opacity-0 aria-disabled:cursor-default"
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.preventDefault();
                if (disabled) return;
                event.currentTarget.focus({ preventScroll: true });
                event.currentTarget.setPointerCapture(event.pointerId);
                setDragging(true);
                chooseAt(event.clientX);
              }}
              onPointerMove={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) chooseAt(event.clientX);
              }}
              onLostPointerCapture={() => setDragging(false)}
              onKeyDown={(event) => {
                const moves: Record<string, number> = {
                  ArrowLeft: value - 1,
                  ArrowRight: value + 1,
                  ArrowUp: value + 1,
                  ArrowDown: value - 1,
                  Home: 0,
                  End: count - 1,
                  PageUp: count - 1,
                  PageDown: 0,
                };
                if (!Object.hasOwn(moves, event.key)) return;
                event.preventDefault();
                choose(Math.max(0, Math.min(count - 1, moves[event.key]!)));
              }}
              onChange={(event) => choose(Number(event.currentTarget.value))}
            />
          </div>
          {hint && (
            <div className="relative mt-2 grid min-h-8" data-testid="composer-effort-hint">
              <AnimatePresence initial={false} mode="popLayout">
                <motion.p
                  className="col-start-1 row-start-1 text-ui-sm leading-4 text-foreground-subtle"
                  initial={{ opacity: 0, filter: "blur(2px)" }}
                  animate={{ opacity: 1, filter: "blur(0px)" }}
                  exit={{ opacity: 0, filter: "blur(2px)" }}
                  key={levels[value]?.value}
                  transition={{ duration: reduce ? 0 : 0.15, ease: EASE_OUT }}
                >
                  {hint}
                </motion.p>
              </AnimatePresence>
            </div>
          )}
        </>
      )}
    </div>
  );
}
