"use client";

/**
 * @author: @kokonutui
 * @description: AI Context Meter
 * @version: 1.0.0
 * @date: 2026-10-15
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Popover } from "radix-ui";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type ReactElement,
} from "react";
import { cn } from "@/components/lib/utils.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import type { ContextMeterProps } from "./contract.js";
/** A 4×4 Bayer matrix: the order in which pixels switch on as density rises. */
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

const FREE_DITHER = pixelMask(4, 4, () => 0.25, 2);
const FREE_SWATCH = pixelMask(4, 4, () => 0.5, 1);

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
/** Eases a number toward its target, so counts roll instead of jumping. */
function useTweened(target: number, duration = 450) {
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);
  const valueRef = useRef(target);

  useEffect(() => {
    if (valueRef.current === target) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      valueRef.current = target;
      setValue(target);
      return;
    }
    fromRef.current = valueRef.current;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      valueRef.current = fromRef.current + (target - fromRef.current) * eased;
      setValue(valueRef.current);
      if (t < 1) {
        frame = requestAnimationFrame(step);
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return value;
}

const formatTokens = (tokens: number) =>
  tokens >= 1000
    ? `${(tokens / 1000).toFixed(tokens >= 10_000 ? 0 : 1)}k`
    : `${Math.round(tokens)}`;

const percent = (value: number) => `${value.toFixed(1)}%`;

/** A number that counts to its new value, so compacting reads as tokens draining. */
function Tweened({ value, format }: { value: number; format: (value: number) => string }) {
  return <>{format(useTweened(value))}</>;
}

function levelColor(share: number, compactAt: number) {
  // Dark enough to read at 12px on the light bar (amber-500 was 2:1).
  if (share >= compactAt + (1 - compactAt) / 2) {
    return "text-red-600 in-[.dark]:text-red-400";
  }
  if (share >= compactAt - 0.1) {
    return "text-orange-700 in-[.dark]:text-orange-400";
  }
  return "text-foreground";
}

export function ContextMeterBar({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <span
      className={
        active
          ? "inline-flex h-11 w-full min-w-0 max-w-sm items-center justify-between gap-1 rounded-full bg-foreground/5 pr-1.5 pl-1.5 @sm/composer:gap-3 @sm/composer:pl-2"
          : "contents"
      }
    >
      {children}
    </span>
  );
}

export function Ring({ share }: { share: number }) {
  const radius = 6;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg aria-hidden="true" className="size-4 shrink-0 -rotate-90" fill="none" viewBox="0 0 16 16">
      <circle className="stroke-foreground/15" cx="8" cy="8" r={radius} strokeWidth="2" />
      <circle
        // No CSS transition: `share` is already tweened, and easing it twice
        // made the ring trail the percentage beside it.
        className="stroke-current"
        cx="8"
        cy="8"
        r={radius}
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - Math.min(1, share))}
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  );
}

interface MeterActions {
  onCompact?: () => void;
  compressionDisabled?: boolean;
  children?: ReactNode;
}

interface BreakdownProps
  extends Omit<ContextMeterProps, "autoCompactThresholdTokens">, MeterActions {
  compactAt: number | null;
}

function Breakdown({
  segments,
  used,
  limit,
  compactAt,
  onCompact,
  compressionDisabled,
  children,
}: BreakdownProps) {
  const { intl } = useLingIntl();
  const [active, setActive] = useState<string | null>(null);
  const free = Math.max(0, limit - used);
  const shownUsed = useTweened(used);
  const estimated = segments.length > 0;
  // 历史记录和刚压缩完的快照可能只有总量，不能把所有 token 归到消息。
  const rows = estimated
    ? segments
    : [
        {
          id: "used",
          label: intl.formatMessage({ id: "chat.contextUsage.used" }),
          tokens: used,
          color: "bg-sky-500 in-[.dark]:bg-sky-400",
        },
      ];
  return (
    <div data-kokonut-breakdown="">
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <p className="font-medium text-ui-base text-foreground">
          {intl.formatMessage({ id: "chat.contextUsage.title" })}
        </p>
        <p className="text-ui-sm text-foreground-subtle tabular-nums">
          {intl.formatMessage(
            { id: "chat.contextUsage.ratio" },
            { used: formatTokens(shownUsed), total: formatTokens(limit) },
          )}
        </p>
      </div>
      <div
        className="relative"
        role="meter"
        aria-label={intl.formatMessage({ id: "chat.contextUsage.title" })}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(used, limit)}
        onPointerLeave={() => setActive(null)}
      >
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 rounded-l-full bg-zinc-400 in-[.dark]:bg-zinc-500"
          style={{ ...FREE_DITHER, width: percent((compactAt ?? 1) * 100) }}
        />
        {compactAt !== null && (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 right-0 rounded-r-full bg-red-400"
            style={{ ...FREE_DITHER, width: percent((1 - compactAt) * 100) }}
          />
        )}
        <div className="relative flex h-2 overflow-hidden rounded-full">
          {rows.map((segment, index) => (
            <span
              key={segment.id}
              data-context-bar={segment.id}
              onPointerEnter={() => setActive(segment.id)}
              className={cn(
                "h-full transition-[width,opacity] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
                index > 0 && "border-l border-popover",
                segment.color,
                active && active !== segment.id && "opacity-30",
              )}
              style={{ width: (segment.tokens / Math.max(limit, used)) * 100 + "%" }}
            />
          ))}
        </div>
        {compactAt !== null && (
          <span
            data-context-threshold=""
            aria-hidden="true"
            className="absolute -top-1 -bottom-1 w-px bg-zinc-400 in-[.dark]:bg-zinc-500"
            style={{ left: compactAt * 100 + "%" }}
          />
        )}
      </div>
      {compactAt !== null && (
        <p className="mt-1.5 text-right text-ui-xs text-foreground-subtlest">
          {intl.formatMessage(
            { id: "chat.contextUsage.threshold" },
            { percent: Math.round(compactAt * 100) + "%" },
          )}
        </p>
      )}
      <ul
        className="mt-2 space-y-0.5"
        aria-label={intl.formatMessage({ id: "chat.contextUsage.breakdown" })}
      >
        {rows.map((segment) => (
          <li
            data-context-source={segment.id}
            key={segment.id}
            onPointerEnter={() => setActive(segment.id)}
            onPointerLeave={() => setActive(null)}
            className={cn(
              "flex items-center gap-2 rounded-lg px-1.5 py-1 text-ui-sm transition-colors duration-150 ease-workbench motion-reduce:transition-none",
              active === segment.id && "bg-foreground/5",
            )}
          >
            <span
              aria-hidden="true"
              className={cn("size-2 shrink-0 rounded-[3px]", segment.color)}
            />
            <span className="min-w-0 truncate text-foreground" title={segment.label}>
              {segment.label}
            </span>
            <span
              title={
                estimated ? intl.formatMessage({ id: "chat.contextUsage.estimated" }) : undefined
              }
              className="ml-auto text-foreground-subtle tabular-nums"
            >
              {estimated ? "≈" : null}
              <Tweened format={formatTokens} value={segment.tokens} />
            </span>
            <span className="w-10 shrink-0 text-right text-foreground-subtlest tabular-nums">
              <Tweened format={percent} value={(segment.tokens / limit) * 100} />
            </span>
          </li>
        ))}
        <li className="flex items-center gap-2 px-1.5 py-1 text-ui-sm text-foreground-subtle">
          <span className="size-2 bg-zinc-400 in-[.dark]:bg-zinc-500" style={FREE_SWATCH} />
          <span>{intl.formatMessage({ id: "chat.contextUsage.free" })}</span>
          <span className="ml-auto tabular-nums">
            <Tweened format={formatTokens} value={free} />
          </span>
          <span className="w-10 text-right tabular-nums text-foreground-subtlest">
            <Tweened format={percent} value={(free / limit) * 100} />
          </span>
        </li>
      </ul>
      {children}
      {onCompact && (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
          <p className="text-ui-sm text-foreground-subtle">
            {intl.formatMessage({ id: "chat.contextUsage.summarize" })}
          </p>
          <button
            type="button"
            disabled={compressionDisabled || used <= 0}
            onClick={onCompact}
            className="h-7 shrink-0 rounded-full bg-foreground px-3 font-medium text-background text-ui-sm shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_1px_2px_rgb(0_0_0/0.16)] outline-hidden transition-colors duration-150 ease-workbench motion-reduce:transition-none hover:bg-foreground/90 focus-visible:ring-2 focus-visible:ring-ring active:bg-foreground/80 disabled:opacity-40"
          >
            {intl.formatMessage({ id: "chat.contextUsage.compactNow" })}
          </button>
        </div>
      )}
    </div>
  );
}

interface AIContextMeterProps extends ContextMeterProps, MeterActions {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerLabel: string;
  triggerTestId: string;
  triggerClassName?: string;
  wrapTrigger: (trigger: ReactElement) => ReactNode;
}
export default function AIContextMeter({
  segments,
  used,
  limit,
  autoCompactThresholdTokens,
  open,
  onOpenChange,
  triggerLabel,
  triggerTestId,
  triggerClassName,
  wrapTrigger,
  onCompact,
  compressionDisabled,
  children,
}: AIContextMeterProps) {
  const hasWindow = limit > 0 && used > 0;
  const share = hasWindow ? used / limit : 0;
  const shownShare = useTweened(share);
  const compactAt =
    hasWindow &&
    autoCompactThresholdTokens != null &&
    autoCompactThresholdTokens >= 0 &&
    autoCompactThresholdTokens <= limit
      ? autoCompactThresholdTokens / limit
      : null;
  const hovering = useRef(false);
  const preview = () => {
    if (open) return;
    hovering.current = true;
    onOpenChange(true);
  };
  const close = () => onOpenChange(false);
  return (
    <MotionConfig reducedMotion="user">
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          if (next) hovering.current = false;
          onOpenChange(next);
        }}
      >
        <span
          className="inline-flex shrink-0"
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse" && hovering.current) close();
          }}
        >
          {wrapTrigger(
            <Popover.Trigger asChild>
              <button
                aria-label={triggerLabel}
                type="button"
                data-chat-toolbar-popover-trigger="true"
                data-testid={triggerTestId}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") preview();
                }}
                onClick={(event) => {
                  // 悬停预览后第一次点击固定面板，不能让 Radix 把这次点击当作关闭。
                  if (open && hovering.current) {
                    event.preventDefault();
                    hovering.current = false;
                  }
                }}
                className={cn(
                  "flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2 text-ui-sm outline-hidden transition-colors duration-150 ease-workbench motion-reduce:transition-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring",
                  open && "bg-foreground/5 in-[.dark]:bg-white/10",
                  compactAt !== null ? levelColor(share, compactAt) : "text-foreground",
                  !hasWindow && "size-7 justify-center px-0",
                  triggerClassName,
                )}
              >
                <Ring share={shownShare} />
                {hasWindow && (
                  <span className="font-medium tabular-nums">{Math.round(shownShare * 100)}%</span>
                )}
              </button>
            </Popover.Trigger>,
          )}
          <Popover.Portal forceMount>
            <AnimatePresence>
              {open && (
                <Popover.Content
                  forceMount
                  asChild
                  align="end"
                  side="top"
                  collisionPadding={10}
                  sideOffset={12}
                  aria-label={triggerLabel}
                  onOpenAutoFocus={(e) => {
                    if (hovering.current) e.preventDefault();
                  }}
                  onCloseAutoFocus={(e) => {
                    if (hovering.current) e.preventDefault();
                  }}
                  onFocusCapture={() => {
                    hovering.current = false;
                  }}
                  onPointerDownCapture={() => {
                    hovering.current = false;
                  }}
                  onEscapeKeyDown={() => {
                    hovering.current = false;
                  }}
                >
                  <motion.div
                    data-slot="popover-content"
                    data-context-panel=""
                    className="relative z-[60] w-72 max-w-[calc(100vw-20px)] origin-bottom-right rounded-2xl bg-popover text-popover-foreground shadow-workbench ring-1 ring-popover-border before:absolute before:inset-x-0 before:top-full before:h-3"
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{
                      opacity: 0,
                      scale: 0.97,
                      y: 4,
                      transition: { duration: 0.12, ease: EASE_OUT },
                    }}
                    initial={{ opacity: 0, scale: 0.97, y: 4 }}
                    transition={{ duration: 0.16, ease: EASE_OUT }}
                  >
                    <div className="max-h-[var(--radix-popover-content-available-height)] overflow-y-auto rounded-2xl p-3">
                      {hasWindow ? (
                        <Breakdown
                          segments={segments}
                          used={used}
                          limit={limit}
                          compactAt={compactAt}
                          compressionDisabled={compressionDisabled || !open}
                          onCompact={
                            onCompact
                              ? () => {
                                  close();
                                  onCompact();
                                }
                              : undefined
                          }
                        >
                          {children}
                        </Breakdown>
                      ) : (
                        children
                      )}
                    </div>
                  </motion.div>
                </Popover.Content>
              )}
            </AnimatePresence>
          </Popover.Portal>
        </span>
      </Popover.Root>
    </MotionConfig>
  );
}
