/**
 * @author: @kokonutui
 * @description: AI Inline Edit
 * @version: 1.1.0
 * @date: 2026-10-21
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { type ComponentProps, useState, useRef, useEffect } from "react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { motion } from "motion/react";

export default function AIInlineEdit({ className, ...props }: ComponentProps<"form">) {
  return (
    <form
      className={cn(
        "fixed z-50 flex w-96 max-w-[calc(100vw-24px)] flex-col gap-2 rounded-2xl border border-popover-border bg-popover p-2 text-ui-base text-popover-foreground shadow-lg",
        className,
      )}
      {...props}
    />
  );
}
export const selectionExcerpt =
  "mx-1 line-clamp-2 min-w-0 break-words rounded-md border-l-2 border-input-border-focused bg-foreground/[0.04] px-2 py-1 text-ui-sm text-foreground-subtle";

const WORD = /[\p{Script=Han}]\s*|[^\p{Script=Han}\s]+\s*/gu;
const TRAILING = /\s+$/;
interface Op {
  kind: "same" | "del" | "add";
  word: string;
  /** Whitespace after the word, kept outside the styled span. */
  gap: string;
  key: string;
}
const split = (text: string) =>
  (text.match(WORD) ?? []).map((w) => {
    const gap = w.match(TRAILING)?.[0] ?? "";
    return { word: w.slice(0, w.length - gap.length), gap };
  });

/** Word-level diff, deletions before insertions in each changed run. */
const diff = (from: string, to: string): Op[] => {
  const a = split(from);
  const b = split(to);
  if (a.length * b.length > 500000 || a.length + b.length > 5000)
    return [
      { key: "from", kind: "del", word: from, gap: " " },
      { key: "to", kind: "add", word: to, gap: "" },
    ];
  const lcs = Array.from({ length: a.length + 1 }, () =>
    Array.from({ length: b.length + 1 }, () => 0),
  );
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i]![j]! =
        a[i]!.word === b[j]!.word
          ? lcs[i + 1]![j + 1]! + 1
          : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
    }
  }
  const ops: Op[] = [];
  let dels: Op[] = [];
  let adds: Op[] = [];
  const flush = () => {
    ops.push(...dels, ...adds);
    dels = [];
    adds = [];
  };
  const make = (kind: Op["kind"], w: { word: string; gap: string }) => ({
    kind,
    word: w.word,
    gap: w.gap,
    key: `${kind}${ops.length + dels.length + adds.length}:${w.word}`,
  });
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i]!.word === b[j]!.word) {
      flush();
      ops.push(make("same", b[j]!));
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && lcs[i + 1]![j]! >= lcs[i]![j + 1]!)) {
      dels.push(make("del", a[i]!));
      i++;
    } else {
      adds.push(make("add", b[j]!));
      j++;
    }
  }
  flush();
  // The selection ends on a word, so the last op should not add a space.
  const last = ops.at(-1);
  if (last) {
    last.gap = "";
  }
  return ops;
};

export function RewriteReview({
  text,
  instruction,
  rewrite,
  onAccept,
  limit = Infinity,
}: {
  text: string;
  instruction: string;
  rewrite: (text: string, instruction: string) => Promise<string>;
  onAccept: (value: string) => void;
  limit?: number;
}) {
  const zh = useZCodeIntl().locale.startsWith("zh");
  const [result, setResult] = useState<{ value: string; ops: Op[] } | null>(null);
  const [state, setState] = useState<"idle" | "working" | "review" | "error">("idle");
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  function reset() {
    request.current++;
    setResult(null);
    setState("idle");
  }
  async function run() {
    const id = ++request.current;
    setState("working");
    setResult(null);
    try {
      const value = (
        await rewrite(
          text,
          instruction.trim() ||
            (zh ? "润色文字，保持原意" : "Improve clarity and preserve the meaning."),
        )
      ).trim();
      if (request.current !== id) return;
      if (!value) throw new Error("Empty response");
      setResult({ value, ops: diff(text, value) });
      setState("review");
    } catch {
      if (request.current === id) setState("error");
    }
  }
  return (
    <div className="min-w-0 rounded-xl bg-foreground/[.035] p-2 text-ui-sm">
      {state === "working" && (
        <span role="status" className="animate-pulse">
          {zh ? "正在改写选区…" : "Rewriting selection…"}
        </span>
      )}
      {state === "error" && (
        <span role="alert">
          {zh ? "改写失败，请检查模型后重试。" : "Rewrite failed. Check your model and retry."}
        </span>
      )}
      {result && (
        <motion.div
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-2 max-h-36 overflow-auto whitespace-pre-wrap break-words"
        >
          {result.ops.map((op) => (
            <span
              key={op.key}
              className={
                op.kind === "del"
                  ? "bg-red-500/10 text-diff-removed line-through"
                  : op.kind === "add"
                    ? "bg-green-500/10 text-diff-added"
                    : ""
              }
            >
              {op.word}
              {op.gap}
            </span>
          ))}
          {result.value.length > limit && (
            <p role="alert">{zh ? "结果超出评论长度限制" : "Result exceeds comment limit"}</p>
          )}
        </motion.div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {state !== "working" && (
          <button type="button" onClick={run}>
            {state === "idle"
              ? zh
                ? "用 Pi 改写选区"
                : "Rewrite selection with Pi"
              : zh
                ? "重试"
                : "Try again"}
          </button>
        )}
        {state !== "idle" && (
          <button type="button" className="ml-auto" onClick={reset}>
            {state === "working" ? (zh ? "停止等待" : "Stop waiting") : zh ? "拒绝" : "Reject"}
          </button>
        )}
        {result && (
          <button
            type="button"
            disabled={result.value.length > limit}
            onClick={() => {
              reset();
              onAccept(result.value);
            }}
            className="rounded-lg bg-foreground px-2 py-1 text-background disabled:opacity-40"
          >
            {zh ? "接受到评论" : "Accept into comment"}
          </button>
        )}
      </div>
    </div>
  );
}
