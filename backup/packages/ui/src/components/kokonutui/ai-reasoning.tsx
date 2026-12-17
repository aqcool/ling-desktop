"use client";

/**
 * @author: @kokonutui
 * @description: AI Reasoning
 * @version: 1.0.0
 * @date: 2026-12-07
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { ChevronRight, FileText, Search } from "lucide-react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { memo, useContext, useEffect, useId, useState, createContext, type ReactNode } from "react";
import {
  TID_CHAT_REASONING_CONTENT,
  TID_CHAT_REASONING_TRIGGER,
  TID_V4_ROW,
  testId,
} from "@ling/shared/test-ids";
import type { ReasoningRow, ToolCallRow } from "@ling/shared/ling-protocol-v4";
import { cn } from "@/components/lib/utils.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { useBottomFollowingScroll } from "@/mentions/components/scrollMask.js";
import {
  reasoningKind,
  type ConversationAssistantWorkRenderItem,
} from "@/conversation/conversationAssistantWorkItems.js";
import { SummaryGroupBoundaryContext } from "@/conversation/conversationRowContext.js";
import { toolCallRowToLegacyNode } from "@/conversation/toolCallRowAdapter.js";

import { ActionButton } from "./command-button.js";
export interface ReasoningSource {
  url: string;
  title?: string;
}
export interface ReasoningStep {
  id: string;
  kind: "thought" | "search" | "read";
  live: boolean;
  content: ReactNode;
  sources?: readonly ReasoningSource[];
}

interface AIReasoningProps {
  steps: readonly ReasoningStep[];
  streaming: boolean;
  startedAt: number;
  seconds?: number;
  thinking: string;
  thought: string;
  unit: string;
  lookups?: string;
  triggerId: string;
  contentId: string;
  onOpenSource?: (url: string) => void;
}

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const FOLD_DELAY = 900;
const WWW = /^www\./;
const domainOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(WWW, "");
  } catch {
    return url;
  }
};

/** A tint per site, from its name, so the same site keeps its colour. */
const TINTS = [
  "from-teal-400 to-teal-600",
  "from-sky-400 to-blue-600",
  "from-orange-400 to-orange-600",
  "from-violet-400 to-violet-600",
  "from-rose-400 to-rose-600",
];
const tintOf = (domain: string) =>
  TINTS[[...domain].reduce((sum, c) => sum + c.charCodeAt(0), 0) % TINTS.length];

// 使用会话行的开始时间。虚拟列表卸载后再挂载，经过时间不会归零。
function Clock({ startedAt, unit }: { startedAt: number; unit: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const elapsed = Math.max(0, Math.floor((now - startedAt) / 1000));
  return (
    <span
      data-elapsed-seconds={elapsed}
      className="shrink-0 font-mono text-ui-caption tabular-nums text-foreground-subtlest"
    >
      {elapsed}
      {unit}
    </span>
  );
}

export default function AIReasoning({
  steps,
  streaming,
  startedAt,
  seconds,
  thinking,
  thought,
  unit,
  lookups,
  triggerId,
  contentId,
  onOpenSource,
}: AIReasoningProps) {
  const bodyId = useId();
  const [doneAtMount] = useState(!streaming);
  const [expanded, setExpanded] = useState(streaming);
  const [observedSeconds, setObservedSeconds] = useState<number>();
  const reduce = useReducedMotion();
  // 只对正在显示的过程播放收尾动画。用户点击或键盘操作会取消待执行的收起。
  const [autoFold, setAutoFold] = useState(streaming);
  useEffect(() => {
    if (streaming) {
      setExpanded(true);
      setAutoFold(true);
      setObservedSeconds(undefined);
      return;
    }
    if (!autoFold) return;
    // 部分提供方缺少末尾耗时。只为亲历的流式结束冻结计时，恢复历史时不能拿当前时间补算。
    setObservedSeconds((Date.now() - startedAt) / 1000);
    const timer = setTimeout(() => {
      setExpanded(false);
      setAutoFold(false);
    }, FOLD_DELAY);
    return () => clearTimeout(timer);
  }, [streaming, autoFold, startedAt]);
  const open = streaming || expanded;
  const still = !!reduce || doneAtMount;
  const elapsed = seconds ?? observedSeconds;
  const summary =
    elapsed == null ? thought : thought + " " + Math.max(1, Math.round(elapsed)) + unit;
  return (
    <MotionConfig reducedMotion="user">
      <div
        data-kokonut-reasoning=""
        className="w-full min-w-0 text-ui-base"
        data-state={streaming ? "streaming" : "done"}
      >
        <ActionButton
          aria-controls={open ? bodyId : undefined}
          aria-expanded={open}
          disabled={streaming}
          data-testid={triggerId}
          type="button"
          onClick={() => {
            setAutoFold(false);
            setExpanded(!open);
          }}
          className="group flex min-h-7 max-w-full items-center gap-2 rounded-md text-left text-ui-sm outline-hidden enabled:cursor-pointer focus-visible:ring-2 focus-visible:ring-input-border-focused/40"
        >
          <ReasoningGlyph streaming={streaming} />
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={streaming ? "thinking" : "thought"}
              data-reasoning-label=""
              initial={reduce ? false : { opacity: 0, y: 4, filter: "blur(2px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={reduce ? undefined : { opacity: 0, y: -4, filter: "blur(2px)" }}
              transition={{ duration: reduce ? 0 : 0.16, ease: EASE_OUT }}
              className="shrink-0 font-medium text-foreground-subtle group-hover:text-foreground"
            >
              {streaming ? <Shimmer>{thinking}</Shimmer> : summary}
            </motion.span>
          </AnimatePresence>
          {streaming ? (
            <Clock startedAt={startedAt} unit={unit} />
          ) : (
            <>
              {lookups && (
                <span className="min-w-0 truncate text-foreground-subtlest">· {lookups}</span>
              )}
              <ChevronRight
                aria-hidden="true"
                className={cn(
                  "size-3.5 shrink-0 text-foreground-subtlest motion-safe:transition-transform",
                  open && "rotate-90",
                )}
              />
            </>
          )}
        </ActionButton>
        <AnimatePresence initial={false}>
          {open && steps.length > 0 && (
            <motion.div
              key="steps"
              id={bodyId}
              data-reasoning-content=""
              data-testid={contentId}
              className="overflow-hidden"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.3, ease: EASE_OUT }}
            >
              <ol className="pt-2">
                {steps.map((step, i) => (
                  <Step
                    key={step.id}
                    step={step}
                    live={step.live && streaming}
                    still={still || !streaming}
                    isLast={i === steps.length - 1}
                    onOpenSource={onOpenSource}
                  />
                ))}
              </ol>
            </motion.div>
          )}
        </AnimatePresence>
        <p className="sr-only" aria-live="polite">
          {streaming ? thinking : summary}
        </p>
      </div>
    </MotionConfig>
  );
}

// 由原工具触发器渲染时间线摘要。保留文件跳转、错误提示和工具详情的唯一操作入口。
export const LookupSummaryContext = createContext<{
  toolId: string;
  label: string;
  text: string;
  live: boolean;
} | null>(null);
export function LookupSummary({
  label,
  text,
  live,
}: {
  label: string;
  text: string;
  live: boolean;
}) {
  return (
    <>
      <span className={cn("shrink-0", live ? "text-foreground" : "text-foreground-subtle")}>
        {label}
      </span>
      <span className="min-w-0 truncate text-foreground-subtlest" title={text}>
        {live ? <Shimmer>{text}</Shimmer> : text}
      </span>
    </>
  );
}
function SourceChips({
  sources,
  onOpenSource,
  still,
}: {
  sources: readonly ReasoningSource[];
  onOpenSource?: AIReasoningProps["onOpenSource"];
  still: boolean;
}) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {sources.map((source, i) => {
        const domain = domainOf(source.url);
        return (
          <motion.a
            animate={{ opacity: 1, transform: "translateY(0px)" }}
            className="flex h-6 max-w-full items-center gap-1.5 rounded-full bg-card pr-2.5 pl-1 text-ui-sm text-foreground-subtle shadow-xs outline-hidden ring-1 ring-border transition-colors duration-150 hover:bg-surface-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-input-border-focused/40"
            href={source.url}
            data-reasoning-source=""
            onClick={
              onOpenSource
                ? (event) => {
                    event.preventDefault();
                    onOpenSource(source.url);
                  }
                : undefined
            }
            initial={still ? false : { opacity: 0, transform: "translateY(3px)" }}
            key={source.url}
            rel="noopener noreferrer"
            target="_blank"
            transition={{ duration: 0.25, ease: EASE_OUT, delay: i * 0.05 }}
          >
            <span
              className={cn(
                "flex size-4 items-center justify-center rounded-full bg-gradient-to-b font-semibold text-ui-xs text-white uppercase shadow-[inset_0_1px_0_rgb(255_255_255/0.35)]",
                tintOf(domain),
              )}
            >
              {domain[0]}
            </span>
            <span className="truncate">{source.title ?? domain}</span>
          </motion.a>
        );
      })}
    </div>
  );
}

const SPARK =
  "M8 0C8.5 4.4 11.6 7.5 16 8C11.6 8.5 8.5 11.6 8 16C7.5 11.6 4.4 8.5 0 8C4.4 7.5 7.5 4.4 8 0Z";

/**
 * A four-point spark. While thinking it turns a quarter at a time, lit teal
 * to sky, with a small spark that winks beside it. Done, it rests grey.
 */
export function ReasoningGlyph({ streaming }: { streaming: boolean }) {
  const id = useId();
  const reduced = useReducedMotion();
  const rotate = streaming && !reduced;
  return (
    <span
      aria-hidden="true"
      data-summary-leading-icon=""
      className="relative flex size-5 shrink-0 items-center justify-center"
    >
      <motion.svg
        animate={
          rotate
            ? {
                transform: [
                  "rotate(0deg) scale(1)",
                  "rotate(45deg) scale(0.8)",
                  "rotate(90deg) scale(1)",
                ],
              }
            : { transform: "rotate(0deg) scale(1)" }
        }
        aria-hidden="true"
        className="size-[15px]"
        transition={
          rotate
            ? {
                duration: 0.7,
                ease: [0.65, 0, 0.35, 1],
                repeat: Number.POSITIVE_INFINITY,
                repeatDelay: 0.45,
              }
            : { duration: 0.3, ease: EASE_OUT }
        }
        viewBox="0 0 16 16"
      >
        <defs>
          <linearGradient id={id} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="#5eead4" />
            <stop offset="55%" stopColor="#14b8a6" />
            <stop offset="100%" stopColor="#0ea5e9" />
          </linearGradient>
        </defs>
        <path className="fill-zinc-400 dark:fill-zinc-500" d={SPARK} />
        <path
          className="transition-opacity duration-300"
          d={SPARK}
          fill={`url(#${id})`}
          opacity={streaming ? 1 : 0}
        />
      </motion.svg>
      {rotate ? (
        <motion.svg
          animate={{
            opacity: [0, 1, 0],
            transform: ["scale(0.4)", "scale(1)", "scale(0.4)"],
          }}
          aria-hidden="true"
          className="absolute top-0 right-0 size-[6px] text-sky-400"
          transition={{
            duration: 1.15,
            ease: "easeInOut",
            repeat: Number.POSITIVE_INFINITY,
            delay: 0.35,
          }}
          viewBox="0 0 16 16"
        >
          <path d={SPARK} fill="currentColor" />
        </motion.svg>
      ) : null}
    </span>
  );
}

function StepNode({ kind, live }: { kind: ReasoningStep["kind"]; live: boolean }) {
  const Icon = kind === "search" ? Search : FileText;
  return (
    <span className="relative flex h-6 w-5 shrink-0 items-center justify-center">
      {live ? <Orbit /> : null}
      {kind === "thought" ? (
        <span
          className={cn(
            "relative size-[7px] rounded-full transition-[background-color,box-shadow] duration-300",
            live ? "bg-teal-500 dark:bg-teal-400" : "bg-zinc-300 dark:bg-zinc-600",
          )}
        />
      ) : (
        <Icon
          className={cn(
            "relative transition-[color,width,height] duration-300",
            live ? "size-3" : "size-3.5",
            live ? "text-teal-600 dark:text-teal-400" : "text-zinc-400 dark:text-zinc-500",
          )}
        />
      )}
    </span>
  );
}

/** A teal comet that circles the live step. */
function Orbit() {
  const reduced = useReducedMotion();
  return (
    <motion.span
      data-reasoning-orbit=""
      animate={reduced ? undefined : { rotate: 360 }}
      aria-hidden="true"
      className="absolute top-1/2 left-1/2 -mt-[9px] -ml-[9px] size-[18px] rounded-full bg-[conic-gradient(from_0deg,transparent_0deg,rgb(45_212_191/0.15)_120deg,rgb(20_184_166)_330deg,transparent_331deg)] [mask:radial-gradient(circle,transparent_7px,#000_7.5px)]"
      transition={{
        duration: 0.9,
        ease: "linear",
        repeat: Number.POSITIVE_INFINITY,
      }}
    />
  );
}

function Shimmer({ children }: { children: string }) {
  return <span className="kokonut-reasoning-shimmer text-foreground">{children}</span>;
}
function Step({
  step,
  onOpenSource,
  live,
  isLast,
  still,
}: {
  step: ReasoningStep;
  onOpenSource?: AIReasoningProps["onOpenSource"];
  live: boolean;
  isLast: boolean;
  still: boolean;
}) {
  return (
    <motion.li
      animate={{ opacity: 1, transform: "translateY(0px)" }}
      className="relative flex list-none gap-3 pb-3 last:pb-1"
      data-kind={step.kind}
      data-state={live ? "live" : "done"}
      initial={still ? false : { opacity: 0, transform: "translateY(4px)" }}
      transition={{ duration: 0.25, ease: EASE_OUT }}
    >
      {/* The thread between steps. It draws down from the node above. */}
      {isLast ? null : (
        <motion.span
          animate={{ transform: "scaleY(1)" }}
          aria-hidden="true"
          data-reasoning-connector=""
          className="absolute top-[22px] bottom-0 left-[9.5px] w-px origin-top bg-linear-to-b from-foreground/15 to-foreground/5"
          initial={still ? false : { transform: "scaleY(0)" }}
          transition={{ duration: 0.35, ease: EASE_OUT }}
        />
      )}
      <StepNode kind={step.kind} live={live} />
      <div
        className={cn(
          "min-w-0 flex-1 pt-[2px] leading-[22px] [overflow-wrap:anywhere] [&_[data-summary-leading-icon]]:hidden",
          step.kind === "thought" && (live ? "text-foreground/80" : "text-foreground-subtle"),
        )}
      >
        {step.content}
        {!live && step.sources?.length ? (
          <SourceChips sources={step.sources} still={still} onOpenSource={onOpenSource} />
        ) : null}
      </div>
    </motion.li>
  );
}

const Thought = memo(function Thought({ row, readOnly }: { row: ReasoningRow; readOnly: boolean }) {
  // 思考内容可高频追加。保留同一文本节点和用户离底位置，避免每个增量重跑 Markdown。
  const { scrollRef, contentRef, onScroll, maskData, maskStyle } = useBottomFollowingScroll(
    true,
    row.rowId,
  );
  return (
    <div
      ref={scrollRef}
      data-row-id={row.rowId}
      data-testid={testId(TID_V4_ROW, String(row.rowId))}
      data-conversation-share-row-kind={readOnly ? "reasoning" : undefined}
      data-reasoning-scroll-mask={maskData}
      className="max-h-60 overflow-auto whitespace-pre-wrap"
      style={maskStyle}
      onScroll={onScroll}
      data-conversation-selectable="true"
    >
      <div ref={contentRef}>{row.text}</div>
    </div>
  );
});

function lookupText(row: ToolCallRow, kind: "read" | "search") {
  const { input } = toolCallRowToLegacyNode(row).toolCall;
  if (typeof input === "string") return input.trim();
  if (!input || typeof input !== "object") return "";
  for (const key of kind === "read"
    ? ["path", "file_path", "filePath", "url"]
    : ["query", "search_query", "searchQuery", "pattern", "path", "url"]) {
    const value = (input as Record<string, unknown>)[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function lookupSources(row: ToolCallRow): ReasoningSource[] {
  const text = row.output?.text;
  if (
    row.status !== "success" ||
    !/^web_?search$/i.test(row.toolName) ||
    !text ||
    text.length > 256_000
  )
    return [];
  let result: unknown;
  try {
    result = JSON.parse(text);
  } catch {
    return [];
  }
  const entries = Array.isArray(result)
    ? result
    : result && typeof result === "object" && "results" in result
      ? result.results
      : null;
  if (!Array.isArray(entries)) return [];
  const unique = new Map<string, ReasoningSource>();
  for (const entry of entries) {
    if (!entry || typeof entry.url !== "string" || !URL.canParse(entry.url)) continue;
    const url = new URL(entry.url);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      unique.has(url.href)
    )
      continue;
    const title = typeof entry.title === "string" ? entry.title.trim() : undefined;
    unique.set(url.href, { url: url.href, ...(title ? { title } : {}) });
    if (unique.size === 12) break;
  }
  return [...unique.values()];
}

export function ReasoningTimeline({
  items,
  renderTool,
  onOpenSource,
  readOnly = false,
}: {
  items: readonly ConversationAssistantWorkRenderItem[];
  renderTool?: (item: ConversationAssistantWorkRenderItem) => ReactNode;
  onOpenSource?: (url: string) => void;
  readOnly?: boolean;
}) {
  const { intl } = useLingIntl();
  const { taskRunning, tailRowId } = useContext(SummaryGroupBoundaryContext);
  const tail = items.at(-1)?.row;
  if (!tail) return null;
  const interrupted = tail.kind === "reasoning" && tail.state === "interrupted";
  const streaming = !readOnly && !interrupted && taskRunning && tailRowId === tail.rowId;
  const startedAt = items[0]!.row.createdAt;
  const steps: ReasoningStep[] = [];
  let end: number | undefined;
  let count = 0;
  for (const item of items) {
    const row = item.row;
    if (row.kind === "reasoning") {
      if (row.durationMs != null) end = Math.max(end ?? 0, row.createdAt + row.durationMs);
      if (!row.text) continue;
      steps.push({
        id: item.key,
        kind: "thought",
        live: row.state === "streaming",
        content: <Thought row={row} readOnly={readOnly} />,
      });
      continue;
    }
    if (row.kind !== "toolCall") continue;
    const kind = reasoningKind(row);
    if (kind !== "read" && kind !== "search") continue;
    if (row.endedAt != null) end = Math.max(end ?? 0, row.endedAt);
    const live = streaming && (row.status === "running" || row.status === "inputStreaming");
    const label = intl.formatMessage({
      id:
        kind === "search"
          ? live
            ? "chat.toolCall.search.searching"
            : "chat.toolCall.search.searched"
          : live
            ? "chat.toolCall.read.reading"
            : "chat.toolCall.read.read",
    });
    const text = lookupText(row, kind);
    const details = renderTool?.(item);
    count++;
    steps.push({
      id: item.key,
      kind,
      live,
      content:
        text && !readOnly && (live || row.status === "success") ? (
          <LookupSummaryContext.Provider value={{ toolId: row.toolCallId, label, text, live }}>
            {details}
          </LookupSummaryContext.Provider>
        ) : (
          details
        ),
      sources: readOnly ? [] : lookupSources(row),
    });
  }
  if (!steps.length) return null;
  return (
    <AIReasoning
      steps={steps}
      streaming={streaming}
      startedAt={startedAt}
      seconds={end != null && end >= startedAt ? (end - startedAt) / 1000 : undefined}
      thinking={intl.formatMessage({ id: "chat.reasoning.thinking" })}
      thought={intl.formatMessage({ id: "chat.reasoning.thought" })}
      unit={intl.formatMessage({ id: "chat.history.duration.second" })}
      lookups={
        count
          ? intl.formatMessage(
              {
                id:
                  count === 1
                    ? "chat.summaryGroup.explore.completed.one"
                    : "chat.summaryGroup.explore.completed.other",
              },
              { count },
            )
          : undefined
      }
      triggerId={TID_CHAT_REASONING_TRIGGER}
      contentId={TID_CHAT_REASONING_CONTENT}
      onOpenSource={onOpenSource}
    />
  );
}
