/**
 * @author: @dorianbaffier
 * @description: Metric Card
 * @version: 2.0.0
 * @date: 2026-10-17
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import {
  W,
  H,
  MORPH_MS,
  DIGIT,
  SNAP_PX,
  DIGITS,
  SWATCHES,
  type MetricEvent,
  type MetricCardProps,
  type Span,
  clamp,
  sum,
  formatDay,
  formatShort,
  yOf,
  toPath,
  toArea,
  type Shape,
  type Paths,
  buildPeriod,
  total,
  breakdown,
  easeInOut,
} from "./metric-series.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ElementType,
} from "react";
import { cn } from "@/components/lib/utils.js";

export type { MetricPoint, MetricEvent, MetricCardProps } from "./metric-series.js";

// The chart's drawing box; it stretches to the card's width.
function RollingNumber({ value }: { value: string }) {
  const chars = value.split("");
  return (
    <span aria-hidden className="inline-flex tabular-nums">
      {chars.map((char, i) => {
        // Keyed from the right, so units stay put when the length changes.
        const key = chars.length - i;
        if (!DIGIT.test(char)) {
          return <span key={`s${key}`}>{char}</span>;
        }
        return (
          <span
            className="relative inline-block h-[1em] overflow-hidden leading-none"
            key={`d${key}`}
          >
            <span className="invisible">0</span>
            <span
              className="absolute inset-x-0 top-0 flex flex-col transition-transform duration-[380ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
              style={{ transform: `translateY(-${Number(char) * 10}%)` }}
            >
              {DIGITS.map((d) => (
                <span className="block h-[1em] leading-none" key={d}>
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

type Period = ReturnType<typeof buildPeriod>;

/** A range once the drag covers two days or more, else the cursor's day. */
function spanOf(
  range: { a: number; b: number } | null,
  cursor: number | null,
  last: number,
): { span: Span | null; ranged: boolean } {
  if (range && range.a <= last && range.b <= last && range.a !== range.b) {
    return {
      span: { lo: Math.min(range.a, range.b), hi: Math.max(range.a, range.b) },
      ranged: true,
    };
  }
  if (cursor !== null && cursor <= last) {
    return { span: { lo: cursor, hi: cursor }, ranged: false };
  }
  return { span: null, ranged: false };
}

/** What the card reads: a range, one day, or the whole period. */
function readOf(
  info: Period,
  span: Span | null,
  ranged: boolean,
  period: number,
  events: MetricEvent[],
) {
  const day = span && !ranged ? info.current[span.lo]! : undefined;
  const twin = span && !ranged ? info.previous[span.lo] : undefined;
  const value = total(info.now, span);
  const compare = total(info.before, span);
  const event = day ? events.find((e) => e.date === day.date) : undefined;
  let caption = `vs previous ${period} days`;
  if (ranged && span) {
    const days = span.hi - span.lo + 1;
    caption = `${formatShort(info.current[span.lo]!.date)} – ${formatShort(info.current[span.hi]!.date)} vs prior ${days} days`;
  } else if (day) {
    caption = `${formatDay(day.date)} vs ${formatShort(twin?.date ?? day.date)}`;
  }
  return {
    day,
    twin,
    value,
    delta: compare ? (value - compare) / compare : 0,
    event,
    caption,
  };
}

/** Each segment's share of what the card reads. Pick one to chart it alone. */
function Breakdown({
  segments,
  parts,
  focus,
  label,
  format,
  onChoose,
}: {
  segments: string[];
  parts: number[];
  focus: number | null;
  label: string;
  format: (value: number) => string;
  onChoose: (index: number) => void;
}) {
  const partsTotal = sum(parts);
  // The charted segment takes the ink, so its swatch matches the line.
  const swatch = (i: number) => SWATCHES[focus === i ? 0 : i % SWATCHES.length];
  return (
    <div className="mt-4 border-zinc-100 border-t pt-4 in-[.dark]:border-zinc-900">
      <div aria-hidden className="flex h-1.5 gap-0.5">
        {segments.map((name, i) => (
          <span
            className={cn(
              "min-w-0 rounded-full transition-[flex-grow,opacity] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
              swatch(i),
              focus !== null && focus !== i && "opacity-25",
            )}
            key={name}
            style={{ flexGrow: parts[i] ?? 0 }}
          />
        ))}
      </div>
      <ul className="-mx-2 mt-2.5">
        {segments.map((name, i) => {
          const share = partsTotal ? ((parts[i] ?? 0) / partsTotal) * 100 : 0;
          return (
            <li key={name}>
              <button
                aria-label={focus === i ? `Show all of ${label}` : `Show only ${name}`}
                aria-pressed={focus === i}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-ui-sm outline-none transition-[background-color,opacity] duration-150 ease-out hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-400 in-[.dark]:hover:bg-zinc-900",
                  focus === i && "bg-zinc-100 hover:bg-zinc-100 in-[.dark]:bg-zinc-900",
                  focus !== null && focus !== i && "opacity-50",
                )}
                onClick={() => onChoose(i)}
                type="button"
              >
                <span className={cn("size-2 shrink-0 rounded-full", swatch(i))} />
                <span className="flex-1 truncate text-zinc-600 in-[.dark]:text-zinc-300">
                  {name}
                </span>
                <span className="font-medium tabular-nums">{format(parts[i] ?? 0)}</span>
                <span className="w-10 text-right text-zinc-400 tabular-nums in-[.dark]:text-zinc-500">
                  {share.toFixed(0)}%
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Arrow keys walk the days; with Shift they stretch a range from the cursor. */
function keyStep(key: string, last: number) {
  const moves: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    Home: -last,
    End: last,
  };
  return moves[key];
}

export function MetricTrend({
  label,
  segments,
  data,
  events = [],
  periods = [7, 30, 90],
  defaultPeriod = 30,
  format = "number",
  currency = "USD",
  className,
}: MetricCardProps) {
  const clipId = `${useId().replace(/:/g, "")}-lit`;
  const [period, setPeriod] = useState(defaultPeriod);
  const [focus, setFocus] = useState<number | null>(null);
  // The day under the pointer or keyboard cursor.
  const [cursor, setCursor] = useState<number | null>(null);
  // A pinned range: where the drag began and where it is now.
  const [range, setRange] = useState<{ a: number; b: number } | null>(null);
  const drag = useRef<number | null>(null);
  const info = useMemo(() => buildPeriod(data, period, focus), [data, period, focus]);

  const currentRef = useRef<SVGPathElement>(null);
  const currentDimRef = useRef<SVGPathElement>(null);
  const areaRef = useRef<SVGPathElement>(null);
  const previousRef = useRef<SVGPathElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const shown = useRef<Shape>(info.shape);
  const morph = useRef({ raf: 0 });

  const money = useMemo(
    () =>
      new Intl.NumberFormat(undefined, {
        style: format === "currency" ? "currency" : "decimal",
        currency,
        maximumFractionDigits: 0,
      }),
    [format, currency],
  );

  // A new period or segment morphs the lines from where they are now.
  useEffect(() => {
    const from = shown.current;
    const to = info.shape;
    const m = morph.current;
    cancelAnimationFrame(m.raf);
    const paint = (paths: Paths) => {
      currentRef.current?.setAttribute("d", paths.current);
      currentDimRef.current?.setAttribute("d", paths.current);
      areaRef.current?.setAttribute("d", toArea(paths.current));
      previousRef.current?.setAttribute("d", paths.previous);
    };
    const land = () => {
      shown.current = to;
      paint(info.paths);
    };
    if (from === to || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      land();
      return;
    }
    const start = performance.now();
    const frame = (now: number) => {
      const t = easeInOut(Math.min(1, (now - start) / MORPH_MS));
      const mix = (a: number[], b: number[]) => a.map((v, i) => v + ((b[i] ?? v) - v) * t);
      shown.current = {
        current: mix(from.current, to.current),
        previous: mix(from.previous, to.previous),
      };
      if (t < 1) {
        paint({
          current: toPath(shown.current.current),
          previous: toPath(shown.current.previous),
        });
        m.raf = requestAnimationFrame(frame);
      } else {
        land();
      }
    };
    m.raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(m.raf);
  }, [info.shape, info.paths]);

  const last = info.current.length - 1;

  const pinned = useMemo(
    () =>
      events
        .map((e) => ({
          ...e,
          at: info.current.findIndex((p) => p.date === e.date),
        }))
        .filter((e) => e.at >= 0),
    [events, info.current],
  );

  const indexAt = useCallback(
    (clientX: number) => {
      const rect = chartRef.current?.getBoundingClientRect();
      if (!rect) {
        return 0;
      }
      const t = clamp((clientX - rect.left) / rect.width, 0, 1);
      // Pinned days pull the cursor in, so their notes are easy to land on.
      const near = pinned.find((e) => Math.abs((e.at / (last || 1) - t) * rect.width) < SNAP_PX);
      return near ? near.at : Math.round(t * last);
    },
    [last, pinned],
  );

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    const at = indexAt(event.clientX);
    drag.current = at;
    setRange(null);
    setCursor(at);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const at = indexAt(event.clientX);
    if (drag.current !== null) {
      // Dragging past the first day turns the read into a range.
      const anchor = drag.current;
      setRange((r) => (r || at !== anchor ? { a: anchor, b: at } : null));
      setCursor(at);
    } else if (event.pointerType === "mouse" && !range) {
      // Mouse reads on hover; touch only while pressed.
      setCursor(at);
    }
  };

  const release = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = null;
    if (event.pointerType !== "mouse") {
      setCursor(null);
    }
  };

  const clearRead = () => {
    setRange(null);
    setCursor(null);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      clearRead();
      return;
    }
    const move = keyStep(event.key, last);
    if (move === undefined) {
      return;
    }
    event.preventDefault();
    const from = range ? range.b : (cursor ?? last);
    const to = clamp(from + move, 0, last);
    if (event.shiftKey) {
      setRange({ a: range ? range.a : from, b: to });
    } else {
      setRange(null);
    }
    setCursor(to);
  };

  const choosePeriod = (days: number) => {
    clearRead();
    setPeriod(days);
  };

  const chooseSegment = (index: number) => {
    setFocus((f) => (f === index ? null : index));
  };

  const { span, ranged } = spanOf(range, cursor, last);
  const { day, twin, value, delta, event, caption } = readOf(info, span, ranged, period, events);
  const { locale } = useLingIntl();
  const zh = locale.startsWith("zh");
  const comparable = info.previous.length === period && total(info.before, span) > 0;
  const displayCaption = comparable
    ? zh
      ? day && twin
        ? formatShort(day.date) + " 对比 " + formatShort(twin.date)
        : "对比此前 " + (span ? span.hi - span.lo + 1 : period) + " 天"
      : caption
    : day
      ? formatDay(day.date, locale)
      : formatShort(info.current[span?.lo ?? 0]!.date, locale) +
        " – " +
        formatShort(info.current[span?.hi ?? last]!.date, locale);
  const up = delta >= 0;
  const parts = breakdown(info.current, span, segments.length);
  const formatted = money.format(value);
  let valueText = `${formatted} in total`;
  if (ranged) {
    valueText = `${displayCaption}: ${formatted}`;
  } else if (day) {
    valueText = `${formatDay(day.date, locale)}: ${formatted}${event ? `, ${event.label}` : ""}`;
  }

  const xOf = (i: number) => (last ? (i / last) * W : W);
  const pct = (i: number) => (xOf(i) / W) * 100;
  // The lit part of the line: up to the read day, across the range, or all.
  const litFrom = ranged && span ? xOf(span.lo) : 0;
  const litTo = span ? xOf(span.hi) : W;
  const endY = info.now.length ? yOf(info.norm(info.now[last]!)) : 0;
  const firstDay = info.current[0];
  const lastDay = info.current.at(-1);
  const periodIndex = Math.max(0, periods.indexOf(period));

  return (
    <div
      className={cn(
        "w-full max-w-md select-none rounded-3xl border border-zinc-200 bg-white p-5 text-zinc-900 in-[.dark]:border-zinc-800 in-[.dark]:bg-zinc-950 in-[.dark]:text-zinc-100",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-4">
        <p className="truncate text-ui-sm text-foreground-subtle">
          {label}
          {focus !== null && <span className="text-foreground"> · {segments[focus]}</span>}
        </p>
        {periods.length > 1 && (
          <div className="relative flex shrink-0 rounded-full bg-zinc-100 p-0.5 text-ui-xs in-[.dark]:bg-zinc-900">
            {/* One pill slides between the periods. */}
            <span
              aria-hidden
              className="absolute top-0.5 bottom-0.5 left-0.5 w-10 rounded-full bg-white shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none in-[.dark]:bg-zinc-700"
              style={{ transform: `translateX(${periodIndex * 100}%)` }}
            />
            {periods.map((days) => (
              <button
                aria-pressed={days === period}
                className={cn(
                  "relative w-10 rounded-full py-1 font-medium tabular-nums outline-none transition-colors duration-200 ease-out focus-visible:ring-2 focus-visible:ring-zinc-400",
                  days === period
                    ? "text-zinc-900 in-[.dark]:text-zinc-50"
                    : "text-zinc-500 hover:text-zinc-900 in-[.dark]:text-zinc-400 in-[.dark]:hover:text-zinc-100",
                )}
                key={days}
                onClick={() => choosePeriod(days)}
                type="button"
              >
                {days}
                {zh ? "天" : "D"}
              </button>
            ))}
          </div>
        )}
      </div>

      <p className="mt-3 font-semibold text-ui-xl tracking-tight">
        <span className="sr-only">{formatted}</span>
        <RollingNumber value={formatted} />
      </p>
      <div className="mt-1.5 flex min-h-5 items-center gap-2 text-ui-sm tabular-nums">
        {comparable && (
          <span
            className={cn(
              "shrink-0 font-medium",
              up
                ? "text-emerald-600 in-[.dark]:text-emerald-400"
                : "text-rose-600 in-[.dark]:text-rose-400",
            )}
          >
            {up ? "▲" : "▼"} {Math.abs(delta * 100).toFixed(1)}%
          </span>
        )}
        <span aria-live="polite" className="truncate text-foreground-subtle">
          {displayCaption}
          {event && (
            <span className="text-orange-600 in-[.dark]:text-orange-400"> · {event.label}</span>
          )}
        </span>
        {ranged && (
          <button
            className="ml-auto shrink-0 rounded-full px-2 py-0.5 text-ui-xs text-zinc-500 outline-none transition-colors duration-150 ease-out hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 in-[.dark]:text-zinc-400 in-[.dark]:hover:bg-zinc-900 in-[.dark]:hover:text-zinc-100"
            onClick={clearRead}
            type="button"
          >
            {zh ? "清除选择" : "Clear"}
          </button>
        )}
      </div>

      <div
        aria-label={
          zh
            ? `${label}，最近 ${period} 天。方向键查看每天的用量，按住 Shift 选择范围。`
            : `${label} over the last ${period} days. Arrow keys read each day; hold Shift to select a range.`
        }
        aria-valuemax={info.current.length}
        aria-valuemin={1}
        aria-valuenow={span ? span.hi + 1 : info.current.length}
        aria-valuetext={valueText}
        className="relative mt-5 h-32 cursor-crosshair touch-pan-y rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:ring-offset-4 in-[.dark]:focus-visible:ring-offset-zinc-950"
        onBlur={() => setCursor(null)}
        onKeyDown={handleKeyDown}
        onLostPointerCapture={release}
        onPointerCancel={release}
        onPointerDown={handlePointerDown}
        onPointerLeave={() => {
          if (drag.current === null && !range) {
            setCursor(null);
          }
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={release}
        ref={chartRef}
        role="slider"
        tabIndex={0}
      >
        <svg
          aria-hidden="true"
          className="absolute inset-0 h-full w-full overflow-visible"
          preserveAspectRatio="none"
          viewBox={`0 0 ${W} ${H}`}
        >
          <defs>
            <clipPath id={clipId}>
              <rect height={H + 20} width={Math.max(0, litTo - litFrom)} x={litFrom} y={-10} />
            </clipPath>
          </defs>
          <line
            className="stroke-zinc-200 in-[.dark]:stroke-zinc-800"
            vectorEffect="non-scaling-stroke"
            x1={0}
            x2={W}
            y1={H - 0.5}
            y2={H - 0.5}
          />
          <path
            className="fill-none stroke-zinc-300 in-[.dark]:stroke-zinc-700"
            visibility={info.previous.length ? "visible" : "hidden"}
            d={info.paths.previous}
            ref={previousRef}
            strokeDasharray="3 4"
            strokeWidth={1.25}
            vectorEffect="non-scaling-stroke"
          />
          {/* The area only fills the part being read. */}
          <path
            className="fill-zinc-900/[0.05] in-[.dark]:fill-zinc-100/[0.06]"
            clipPath={`url(#${clipId})`}
            d={toArea(info.paths.current)}
            ref={areaRef}
          />
          <path
            className="fill-none stroke-zinc-900/25 in-[.dark]:stroke-zinc-100/25"
            d={info.paths.current}
            ref={currentDimRef}
            strokeLinecap="round"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
          <path
            className="fill-none stroke-zinc-900 in-[.dark]:stroke-zinc-100"
            clipPath={`url(#${clipId})`}
            d={info.paths.current}
            ref={currentRef}
            strokeLinecap="round"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {pinned.map((e) => (
          <div
            aria-hidden
            className="pointer-events-none absolute top-0 bottom-0 w-px -translate-x-1/2"
            key={e.date}
            style={{ left: `${pct(e.at)}%` }}
          >
            <div className="absolute inset-y-0 left-0 border-orange-500/30 border-l border-dashed in-[.dark]:border-orange-400/30" />
            <div className="absolute bottom-0 left-1/2 size-1.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-orange-500 ring-2 ring-white in-[.dark]:bg-orange-400 in-[.dark]:ring-zinc-950" />
          </div>
        ))}

        {ranged &&
          span &&
          [span.lo, span.hi].map((i) => (
            <div
              aria-hidden
              className="pointer-events-none absolute top-0 bottom-0 w-px bg-zinc-300 in-[.dark]:bg-zinc-700"
              key={i}
              style={{ left: `${pct(i)}%` }}
            />
          ))}

        {day && span && (
          <>
            <div
              aria-hidden
              className="pointer-events-none absolute top-0 bottom-0 w-px bg-zinc-200 in-[.dark]:bg-zinc-800"
              style={{ left: `${pct(span.lo)}%` }}
            />
            {twin && (
              <div
                aria-hidden
                className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-zinc-300 bg-white in-[.dark]:border-zinc-600 in-[.dark]:bg-zinc-950"
                style={{
                  left: `${pct(span.lo)}%`,
                  top: `${(yOf(info.norm(info.before[span.lo]!)) / H) * 100}%`,
                }}
              />
            )}
            <div
              aria-hidden
              className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-900 ring-4 ring-white in-[.dark]:bg-zinc-100 in-[.dark]:ring-zinc-950"
              style={{
                left: `${pct(span.lo)}%`,
                top: `${(yOf(info.norm(info.now[span.lo]!)) / H) * 100}%`,
              }}
            />
          </>
        )}

        {/* Today, at rest. It rides the morph to the new end. */}
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute right-0 size-2 translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-900 ring-4 ring-white transition-[top,opacity] duration-[420ms] ease-[cubic-bezier(0.65,0,0.35,1)] motion-reduce:transition-none in-[.dark]:bg-zinc-100 in-[.dark]:ring-zinc-950",
            span ? "opacity-0" : "opacity-100",
          )}
          style={{ top: `${(endY / H) * 100}%` }}
        />
      </div>

      <div className="mt-2 flex justify-between text-ui-xs text-zinc-400 tabular-nums in-[.dark]:text-zinc-500">
        <span>{firstDay ? formatShort(firstDay.date, locale) : ""}</span>
        {info.previous.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="h-px w-3 border-zinc-300 border-t border-dashed in-[.dark]:border-zinc-700" />
            {zh ? "上一周期" : "Previous period"}
          </span>
        )}
        <span>{lastDay ? formatShort(lastDay.date, locale) : ""}</span>
      </div>

      <Breakdown
        focus={focus}
        format={(v) => money.format(v)}
        label={label}
        onChoose={chooseSegment}
        parts={parts}
        segments={segments}
      />
    </div>
  );
}

export default function MetricCard({
  icon: Icon,
  label,
  value,
  helper,
  helperPlacement = "below",
  valueSize = "xl",
}: {
  icon: ElementType;
  label: string;
  value: string;
  helper?: string;
  helperPlacement?: "below" | "inline";
  valueSize?: "sm" | "base" | "lg" | "xl";
}) {
  const valueNode = (
    <div
      className={cn(
        "truncate font-semibold tabular-nums tracking-tight text-foreground",
        valueSize === "sm"
          ? "text-ui-base"
          : valueSize === "base"
            ? "text-ui-lg"
            : valueSize === "lg"
              ? "text-ui-xl"
              : "text-ui-xl leading-tight",
      )}
    >
      {value}
    </div>
  );

  return (
    <div className="min-w-0 rounded-2xl border border-card-border bg-card px-3.5 py-3 shadow-xs">
      <div className="flex min-w-0 items-center gap-2 text-ui-base text-foreground-subtle">
        <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-foreground/5">
          <Icon className="size-3.5 text-foreground-subtle" aria-hidden="true" />
        </span>
        <span className="truncate">{label}</span>
      </div>
      {helperPlacement === "inline" && helper ? (
        <div className="mt-2 flex min-w-0 items-baseline gap-2">
          {valueNode}
          <div className="min-w-0 truncate text-ui-base text-foreground-subtle">{helper}</div>
        </div>
      ) : (
        <div className="mt-2">{valueNode}</div>
      )}
      {helper && helperPlacement === "below" ? (
        <div className="mt-0.5 truncate text-ui-base text-foreground-subtle">{helper}</div>
      ) : null}
    </div>
  );
}
