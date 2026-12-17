/**
 * @author: @dorianbaffier
 * @description: Metric Card
 * @version: 2.0.0
 * @date: 2026-10-17
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

export const W = 400;
export const H = 120;
const PAD_Y = 10;
// Every period is resampled to this many points, so one shape can morph
// into another.
const SAMPLES = 90;
export const MORPH_MS = 420;
export const DIGIT = /\d/;
export const SNAP_PX = 6;
export const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

// Swatches for the breakdown, darkest first.
export const SWATCHES = [
  "bg-zinc-900 in-[.dark]:bg-zinc-100",
  "bg-zinc-400 in-[.dark]:bg-zinc-500",
  "bg-zinc-200 in-[.dark]:bg-zinc-700",
  "bg-zinc-300 in-[.dark]:bg-zinc-600",
];

export interface MetricPoint {
  /** YYYY-MM-DD */
  date: string;
  /** One value per segment, in the order of `segments`. */
  parts: number[];
}

export interface MetricEvent {
  /** YYYY-MM-DD */
  date: string;
  label: string;
}

export interface MetricCardProps {
  label: string;
  /** Names of the parts that add up to the metric. */
  segments: string[];
  /** Daily values, oldest first. Needs twice the longest period, so each period has one to compare with. */
  data: MetricPoint[];
  /** Days worth a note, such as a launch or a price change. Pinned on the chart. */
  events?: MetricEvent[];
  periods?: number[];
  defaultPeriod?: number;
  format?: "currency" | "number";
  currency?: string;
  className?: string;
}

export interface Span {
  lo: number;
  hi: number;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const sum = (values: number[]) => values.reduce((s, v) => s + v, 0);

// Seeded, so server and browser draw the same chart.
export const formatDay = (date: string, locale?: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(locale, {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

export const formatShort = (date: string, locale?: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

/** Linear resample of `values` to `count` evenly spaced points. */
function resample(values: number[], count: number) {
  // Too little history (no previous period yet): a flat line on the floor.
  if (values.length === 0) {
    return Array.from({ length: count }, () => 0);
  }
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const at = (i / (count - 1)) * (values.length - 1);
    const lo = Math.floor(at);
    const hi = Math.min(values.length - 1, lo + 1);
    out[i] = values[lo]! + (values[hi]! - values[lo]!) * (at - lo);
  }
  return out;
}

export const yOf = (height: number) => PAD_Y + (1 - height) * (H - PAD_Y * 2);

/** Heights 0..1 to an SVG path, smoothed with a Catmull-Rom spline. */
export function toPath(heights: number[]) {
  if (heights.length === 0) {
    return "";
  }
  const pts = heights.map<[number, number]>((h, i) => [
    (i / Math.max(1, heights.length - 1)) * W,
    yOf(h),
  ]);
  let d = `M${pts[0]![0].toFixed(2)} ${pts[0]![1].toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    // 相邻零值后突增时，样条会下探到零线以下。控制点限制在两端之间，保留真实峰谷。
    const low = Math.min(p1[1], p2[1]);
    const high = Math.max(p1[1], p2[1]);
    const c1y = clamp(p1[1] + (p2[1] - p0[1]) / 6, low, high);
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = clamp(p2[1] - (p3[1] - p1[1]) / 6, low, high);
    d += `C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
  }
  return d;
}

/** The line closed down to the baseline. */
export const toArea = (line: string) => `${line}L${W} ${H}L0 ${H}Z`;

export interface Shape {
  current: number[];
  previous: number[];
}

export interface Paths {
  current: string;
  previous: string;
}

/** One period's numbers and its shape, for the whole metric or one segment. */
export function buildPeriod(data: MetricPoint[], days: number, focus: number | null) {
  const current = data.slice(-days);
  // 没有完整的上一周期时，不能将缺失日期当零值比较。
  const previous = data.length >= days * 2 ? data.slice(-days * 2, -days) : [];
  const pick = (p: MetricPoint) => (focus === null ? sum(p.parts) : (p.parts[focus] ?? 0));
  const now = current.map(pick);
  const before = previous.map(pick);
  const all = [...now, ...before];
  const lo = Math.min(...all) * 0.85;
  const hi = Math.max(...all) * 1.04;
  const norm = (v: number) => (v - lo) / (hi - lo || 1);
  return {
    current,
    previous,
    now,
    before,
    // Resampled to a common length for morphing between views.
    shape: {
      current: resample(now.map(norm), SAMPLES),
      previous: resample(before.map(norm), SAMPLES),
    } as Shape,
    // Drawn through the real days once it lands, so the dots sit on it.
    paths: {
      current: toPath(now.map(norm)),
      previous: toPath(before.map(norm)),
    } as Paths,
    norm,
  };
}

/** Sum of `values` over a span of days, or all of them. */
export const total = (values: number[], span: Span | null) =>
  sum(span ? values.slice(span.lo, span.hi + 1) : values);

/** Each segment's share of the span. */
export function breakdown(points: MetricPoint[], span: Span | null, count: number) {
  const parts = Array.from({ length: count }, () => 0);
  const days = span ? points.slice(span.lo, span.hi + 1) : points;
  for (const point of days) {
    for (let i = 0; i < count; i++) {
      parts[i] = (parts[i] ?? 0) + (point.parts[i] ?? 0);
    }
  }
  return parts;
}

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Each digit rolls on its own wheel; separators sit still. */
