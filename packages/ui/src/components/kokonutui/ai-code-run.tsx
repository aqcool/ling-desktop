/**
 * @author: @kokonutui
 * @description: AI Code Run
 * @version: 1.1.0
 * @date: 2026-11-05
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { type ComponentProps, useState, useMemo, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { motion, MotionConfig } from "motion/react";

export default function AICodeRun({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-kokonut-code=""
      className={cn(
        "group relative w-full overflow-hidden rounded-2xl bg-background text-foreground ring-1 ring-inset ring-border/80 shadow-[inset_0_1px_0_rgb(255_255_255/0.05),0_2px_8px_rgb(0_0_0/0.04)]",
        className,
      )}
      {...props}
    />
  );
}
export function CodeRunHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-center justify-between gap-3 border-b border-border/65 bg-linear-to-b from-surface/80 to-surface/40 px-3 py-2 text-ui-base text-foreground-subtle",
        className,
      )}
      {...props}
    />
  );
}

export interface CodeRunBar {
  label: string;
  value: number;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** An inline SVG of 1-bit pixels, used as a mask so any background color shows through. */
function pixelMask(
  columns: number,
  rows: number,
  densityAt: (row: number) => number,
  cell: number,
): CSSProperties {
  let rects = "";
  for (let y = 0; y < rows; y++) {
    const on = Math.round(densityAt(y) * 16);
    for (let x = 0; x < columns; x++) {
      if (BAYER[(y % 4) * 4 + (x % 4)]! < on) {
        rects += `<rect x='${x}' y='${y}' width='1' height='1'/>`;
      }
    }
  }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${columns}' height='${rows}' shape-rendering='crispEdges'>${rects}</svg>`;
  const image = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  const size = `${columns * cell}px ${rows * cell}px`;
  return {
    maskImage: image,
    WebkitMaskImage: image,
    maskSize: size,
    WebkitMaskSize: size,
    maskPosition: "left bottom",
    WebkitMaskPosition: "left bottom",
  };
}

const BAR_CELL = 2;
/** The chart's plot height in px (h-28), so a bar's ramp can match its height. */
const PLOT_HEIGHT = 112;
const barMasks = new Map<number, CSSProperties>();
/** Sparse at the top, solid at the base, sized to the bar. */
const barRows = (share: number) => Math.max(4, Math.round((share * PLOT_HEIGHT) / BAR_CELL));

/**
 * An ease-out that lands on whole dither bands, so a bar builds up in
 * pixel steps instead of sliding.
 */
const pixelEase = (rows: number) => {
  // One step per 4x4 dither tile, so each step adds a whole band.
  const steps = Math.max(3, Math.round(rows / 4));
  return (t: number) => Math.round((1 - (1 - t) ** 3) * steps) / steps;
};

function barDither(share: number) {
  const rows = barRows(share);
  let mask = barMasks.get(rows);
  if (!mask) {
    mask = pixelMask(4, rows, (row) => 0.12 + (row / (rows - 1)) * 0.88, BAR_CELL);
    barMasks.set(rows, mask);
  }
  return mask;
}

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
function Chart({ bars, max }: { bars: CodeRunBar[]; max: number }) {
  const last = bars.length - 1;
  return (
    <figure data-code-chart="" className="px-3.5 pt-3 pb-3.5">
      <div className="relative flex h-28 items-end gap-1.5 sm:gap-2">
        <span className="pointer-events-none absolute inset-x-0 top-0 border-black/[0.06] border-t border-dashed in-[.dark]:border-white/[0.08]" />
        <span className="pointer-events-none absolute inset-x-0 top-1/2 border-black/[0.06] border-t border-dashed in-[.dark]:border-white/[0.08]" />
        {bars.map((bar, i) => (
          <div
            className="relative flex h-full min-w-0 flex-1 flex-col justify-end"
            key={i + bar.label}
          >
            {i === last && (
              <motion.span
                animate={{ opacity: 1, y: 0 }}
                className="mb-1 self-center font-medium text-ui-sm text-zinc-900 tabular-nums in-[.dark]:text-zinc-100"
                initial={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.3, ease: EASE_OUT, delay: 0.6 }}
              >
                {bar.value}
              </motion.span>
            )}
            <motion.div
              animate={{ clipPath: "inset(0% 0 0 0)" }}
              className={cn(
                "w-full",
                i === last
                  ? "bg-violet-600 in-[.dark]:bg-violet-400"
                  : "bg-violet-300 in-[.dark]:bg-violet-500/60",
              )}
              initial={{ clipPath: "inset(100% 0 0 0)" }}
              style={{
                height: `${(bar.value / max) * 82}%`,
                // Dithered from solid at the base to sparse at the top. The
                // latest week is the deep violet, so it reads as the answer.
                ...barDither((bar.value / max) * 0.82),
              }}
              title={`${bar.label}: ${bar.value}`}
              transition={{
                duration: 0.5,
                ease: pixelEase(barRows((bar.value / max) * 0.82)),
                delay: i * 0.05,
              }}
            />
          </div>
        ))}
      </div>
      <figcaption className="mt-1.5 flex gap-1.5 sm:gap-2">
        {bars.map((bar, i) => (
          <span
            className="min-w-0 flex-1 truncate text-center text-ui-xs text-zinc-400 tabular-nums in-[.dark]:text-zinc-500"
            key={i + bar.label}
          >
            {bar.label}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

function outputBars(text: string): CodeRunBar[] {
  if (text.length > 32000) return [];
  try {
    const json: unknown = JSON.parse(text);
    if (!json || typeof json !== "object") return [];
    const bars = Array.isArray(json)
      ? json.map((row, i) => (typeof row === "number" ? { label: String(i + 1), value: row } : row))
      : Object.entries(json).map(([label, value]) => ({ label, value }));
    return bars.length >= 2 &&
      bars.length <= 30 &&
      bars.every(
        (b) => b && typeof b.label === "string" && Number.isFinite(b.value) && b.value >= 0,
      )
      ? bars
      : [];
  } catch {
    return [];
  }
}
export function RunOutput({
  text,
  running,
  failed,
  children,
}: {
  text: string;
  running: boolean;
  failed: boolean;
  children: ReactNode;
}) {
  const zh = useZCodeIntl().locale.startsWith("zh");
  const bars = useMemo(() => (running || failed ? [] : outputBars(text)), [text, running, failed]);
  const [chart, setChart] = useState(false);
  const shown = chart && bars.length > 0;
  return (
    <MotionConfig reducedMotion="user">
      <AICodeRun>
        <CodeRunHeader>
          <span role="status" className="inline-flex items-center gap-2">
            <span
              className={cn(
                "size-2 rounded-full",
                running ? "animate-pulse bg-violet-500" : failed ? "bg-red-500" : "bg-emerald-500",
              )}
            />
            {running
              ? zh
                ? "运行中"
                : "Running"
              : failed
                ? zh
                  ? "执行失败"
                  : "Failed"
                : zh
                  ? "运行完成"
                  : "Completed"}
          </span>
          {bars.length > 0 && (
            <div className="flex gap-1">
              {[false, true].map((c) => (
                <button
                  type="button"
                  key={String(c)}
                  className="rounded-md px-2 py-1 aria-pressed:bg-foreground/10"
                  aria-pressed={c === shown}
                  onClick={() => setChart(c)}
                >
                  {c ? (zh ? "图表" : "Chart") : zh ? "输出" : "Output"}
                </button>
              ))}
            </div>
          )}
        </CodeRunHeader>
        <div hidden={shown} className="p-2">
          {children}
        </div>
        {shown && <Chart bars={bars} max={Math.max(...bars.map((b) => b.value)) || 1} />}
      </AICodeRun>
    </MotionConfig>
  );
}
