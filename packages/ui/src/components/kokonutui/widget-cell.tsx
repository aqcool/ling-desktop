"use client";

/**
 * @author: @dorianbaffier
 * @description: Widget Grid
 * @version: 3.0.0
 * @date: 2026-10-14
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { GripVertical } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useLayoutEffect,
  useState,
} from "react";
import { cn } from "@/components/lib/utils.js";
import {
  type WidgetGridItem,
  COLUMNS,
  NARROW_COLUMNS,
  GAP,
  SIZE_LABEL,
  sizeForSpan,
  narrowSpan,
} from "./widget-grid-engine.js";
interface CellProps {
  item: WidgetGridItem;
  span: number;
  narrow: boolean;
  lifted: boolean;
  dimmed: boolean;
  instructionsId: string;
  cellRef: (el: HTMLDivElement | null) => void;
  gripRef: (el: HTMLButtonElement | null) => void;
  onPressStart: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onGripPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  onGripKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
  onGripBlur: () => void;
  onResizePointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  onResizeKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
  onHover: (on: boolean) => void;
  onFocusChange: (on: boolean) => void;
}

export function WidgetCell({
  item,
  span,
  narrow,
  lifted,
  dimmed,
  instructionsId,
  cellRef,
  gripRef,
  onPressStart,
  onGripPointerDown,
  onGripKeyDown,
  onGripBlur,
  onResizePointerDown,
  onResizeKeyDown,
  onHover,
  onFocusChange,
}: CellProps) {
  const size = sizeForSpan(span, narrow);
  const columns = narrow ? NARROW_COLUMNS : COLUMNS;
  const shownSpan = narrow ? narrowSpan(span) : span;

  const handleFocus = (e: FocusEvent<HTMLDivElement>) => {
    if (e.target.matches(":focus-visible")) {
      onFocusChange(true);
    }
  };
  const handleBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      onFocusChange(false);
    }
  };
  // Long-pressing with a finger would otherwise open the system menu.
  const handleContextMenu = (e: MouseEvent<HTMLDivElement>) => {
    const native = e.nativeEvent as globalThis.PointerEvent;
    if (lifted || native.pointerType === "touch") {
      e.preventDefault();
    }
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: long press is a pointer shortcut; the grip button is the accessible control.
    // biome-ignore lint/a11y/noNoninteractiveElementInteractions: long press is a pointer shortcut; the grip button is the accessible control.
    <div
      className={cn(
        "group/cell relative @xl/wg:col-span-(--span) col-span-(--span-n) select-none [-webkit-touch-callout:none]",
        "transition-opacity duration-200 ease-out",
        dimmed && "opacity-45",
        lifted && "z-20",
      )}
      data-lifted={lifted || undefined}
      onBlur={handleBlur}
      onContextMenu={handleContextMenu}
      onFocus={handleFocus}
      onPointerDown={onPressStart}
      onPointerEnter={(e) => e.pointerType === "mouse" && onHover(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && onHover(false)}
      ref={cellRef}
      style={{ "--span": span, "--span-n": narrowSpan(span) } as CSSProperties}
    >
      {/* Surface: scaled by the engine while a resize settles. */}
      <div className="pointer-events-none absolute inset-0 origin-top-left rounded-2xl border border-zinc-200 bg-white transition-colors duration-200 group-data-lifted/cell:border-zinc-300 in-[.dark]:border-zinc-800 in-[.dark]:bg-zinc-900 in-[.dark]:group-data-lifted/cell:border-zinc-700">
        {/* Lift shadow, faded in by the engine. */}
        <div className="absolute inset-0 rounded-2xl opacity-0 shadow-[0_24px_48px_-16px_rgb(0_0_0/0.22),0_8px_16px_-8px_rgb(0_0_0/0.12)] in-[.dark]:shadow-[0_24px_48px_-12px_rgb(0_0_0/0.7),0_8px_16px_-8px_rgb(0_0_0/0.5)]" />
      </div>

      <div className="relative flex h-full flex-col p-2 pt-1">
        <div className="absolute right-3 top-2 z-10 flex h-6 shrink-0 items-center gap-2">
          <span aria-hidden className="text-zinc-400 in-[.dark]:text-zinc-500">
            {item.icon}
          </span>
          <span className="sr-only">{item.title}</span>
          <button
            aria-describedby={instructionsId}
            aria-label={`Move ${item.title} (${SIZE_LABEL[size]})`}
            aria-pressed={lifted}
            className={cn(
              "-mr-2 ml-auto flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-zinc-400 outline-none",
              "transition-colors duration-150 hover:bg-zinc-100 hover:text-zinc-700 in-[.dark]:text-zinc-500 in-[.dark]:hover:bg-zinc-800 in-[.dark]:hover:text-zinc-200",
              "focus-visible:ring-(--wg-accent) focus-visible:ring-2",
              lifted &&
                "cursor-grabbing bg-zinc-100 text-zinc-700 in-[.dark]:bg-zinc-800 in-[.dark]:text-zinc-200",
            )}
            data-no-press
            onBlur={onGripBlur}
            onKeyDown={onGripKeyDown}
            onPointerDown={onGripPointerDown}
            ref={gripRef}
            type="button"
          >
            <GripVertical aria-hidden className="size-4" />
          </button>
        </div>

        <div className="relative min-h-0 flex-1">
          <AnimatePresence initial={false}>
            <motion.div
              animate={{ opacity: 1 }}
              className="absolute inset-0 overflow-auto pr-5"
              exit={{ opacity: 0 }}
              initial={{ opacity: 0 }}
              key={size}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            >
              {item.render(size)}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <button
        aria-label={`Resize ${item.title}, ${shownSpan} of ${columns} columns`}
        className={cn(
          "absolute right-0 bottom-0 flex size-7 cursor-ew-resize touch-none items-end justify-end rounded-br-2xl p-1.5 text-zinc-400 outline-none in-[.dark]:text-zinc-500",
          "opacity-0 transition-opacity duration-150 focus-visible:opacity-100 group-hover/cell:opacity-100 [@media(hover:none)]:opacity-70",
          "hover:text-zinc-700 focus-visible:text-(--wg-accent) in-[.dark]:hover:text-zinc-200",
        )}
        data-no-press
        onKeyDown={onResizeKeyDown}
        onPointerDown={onResizePointerDown}
        type="button"
      >
        <svg aria-hidden="true" className="size-2.5" fill="none" viewBox="0 0 10 10">
          <circle cx="8.5" cy="3.5" fill="currentColor" r="1.1" />
          <circle cx="6" cy="6" fill="currentColor" r="1.1" />
          <circle cx="3.5" cy="8.5" fill="currentColor" r="1.1" />
        </svg>
      </button>
    </div>
  );
}

export function SlotGrid({
  gridRef,
  columnCount,
  rowHeight,
}: {
  gridRef: React.RefObject<HTMLDivElement | null>;
  columnCount: number;
  rowHeight: number;
}) {
  const [slotRows, setSlotRows] = useState(0);
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const update = () =>
      setSlotRows(Math.max(1, Math.round((grid.offsetHeight + GAP) / (rowHeight + GAP))));
    const observer = new ResizeObserver(update);
    observer.observe(grid);
    update();
    return () => observer.disconnect();
  }, [gridRef, rowHeight]);
  const slotDots: ReactNode[] = [];
  if (slotRows > 0) {
    for (let col = 0; col <= columnCount; col++) {
      for (let row = 0; row <= slotRows; row++) {
        slotDots.push(
          <circle
            cx={`${(col / columnCount) * 100}%`}
            cy={`${(row / slotRows) * 100}%`}
            fill="currentColor"
            key={`${col}:${row}`}
            r={1.5}
          />,
        );
      }
    }
  }

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute overflow-visible text-zinc-400 in-[.dark]:text-zinc-600"
      style={{
        top: -GAP / 2,
        left: -GAP / 2,
        width: `calc(100% + ${GAP}px)`,
        height: `calc(100% + ${GAP}px)`,
      }}
    >
      {slotDots}
    </svg>
  );
}

export const tileSurface =
  "rounded-2xl border border-card-border bg-card shadow-[0_1px_2px_rgb(0_0_0/0.035)]";
export function tileClass(interactive: boolean) {
  return cn(
    tileSurface,
    "flex w-full min-w-0 items-center gap-3 p-3 text-left",
    interactive &&
      "transition-[border-color,box-shadow] duration-200 hover:border-border-hover hover:shadow-[0_8px_18px_-10px_rgb(0_0_0/0.16)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-input-border-focused motion-reduce:transition-none",
  );
}
