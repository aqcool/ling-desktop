/**
 * @author: @kokonutui
 * @description: AI Diff Review
 * @version: 1.1.0
 * @date: 2026-10-21
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import type { ReactNode } from "react";
import { FileCode2 } from "lucide-react";

import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useState } from "react";
import { motion } from "motion/react";
import { cn } from "@/components/lib/utils.js";
const blockColor = (index: number, green: number, total: number) => {
  if (total === 0) {
    return "bg-zinc-200 in-[.dark]:bg-zinc-700";
  }
  return index < green ? "bg-emerald-500" : "bg-red-500";
};

/** GitHub-style five-block bar: how much of the change adds vs. removes. */
function ChangeBar({ added, removed }: { added: number; removed: number }) {
  const total = added + removed;
  const green = total === 0 ? 0 : Math.round((added / total) * 5);
  return (
    <span aria-hidden="true" className="hidden gap-px sm:flex">
      {Array.from({ length: 5 }, (_, i) => (
        <span
          className={cn(
            "size-1.5 rounded-[1px] transition-colors duration-200",
            blockColor(i, green, total),
          )}
          // biome-ignore lint/suspicious/noArrayIndexKey: five fixed blocks
          key={i}
        />
      ))}
    </span>
  );
}

export default function AIDiffReview({
  name,
  hunks,
  children,
}: {
  name: string;
  hunks: string[][];
  children: (lines: string[]) => ReactNode;
}) {
  const zh = useZCodeIntl().locale.startsWith("zh");
  const [review, setReview] = useState<Record<number, "accepted" | "rejected">>({});
  const [folded, setFolded] = useState<Record<number, boolean>>({});
  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
      <div className="flex items-center gap-2 px-3 py-2 text-ui-sm">
        <FileCode2 className="size-4 shrink-0" />
        <span className="mr-auto truncate" title={name}>
          {name}
        </span>
        <span className="shrink-0 text-foreground-subtle">
          {zh ? "仅审阅" : "Review only"} · {Object.keys(review).length}/{hunks.length}
        </span>
      </div>
      <div className="max-h-72 overflow-auto" data-inline-diff-preview>
        {hunks.map((lines, i) => {
          const added = lines.filter((l) => l.startsWith("+")).length,
            removed = lines.filter((l) => l.startsWith("-")).length;
          const mark = review[i];
          return (
            <section key={i} className="border-t border-border/70">
              <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 bg-muted px-3 py-1.5 text-ui-sm">
                <button
                  type="button"
                  aria-expanded={!folded[i]}
                  onClick={() => setFolded({ ...folded, [i]: !folded[i] })}
                >
                  {folded[i] ? "▸" : "▾"} {zh ? "变更" : "Change"} {i + 1}
                </button>
                <DiffStats additions={added} deletions={removed} />
                <ChangeBar added={added} removed={removed} />
                <div className="ml-auto flex items-center gap-2">
                  {mark ? (
                    <>
                      <motion.span
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className={mark === "accepted" ? "text-diff-added" : "text-diff-removed"}
                      >
                        {mark === "accepted"
                          ? zh
                            ? "已认可"
                            : "Accepted"
                          : zh
                            ? "需调整"
                            : "Rejected"}
                      </motion.span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...review };
                          delete next[i];
                          setReview(next);
                          setFolded({ ...folded, [i]: false });
                        }}
                      >
                        {zh ? "撤销" : "Undo"}
                      </button>
                    </>
                  ) : (
                    ["rejected", "accepted"].map((m) => (
                      <button
                        type="button"
                        key={m}
                        className="rounded-md px-2 py-1 hover:bg-foreground/10"
                        onClick={() => {
                          setReview({ ...review, [i]: m === "accepted" ? "accepted" : "rejected" });
                          setFolded({ ...folded, [i]: true });
                        }}
                      >
                        {m === "accepted" ? (zh ? "认可" : "Accept") : zh ? "需调整" : "Reject"}
                      </button>
                    ))
                  )}
                </div>
              </div>
              {!folded[i] && children(lines)}
            </section>
          );
        })}
      </div>
    </div>
  );
}
export function DiffStats({
  additions = 0,
  deletions = 0,
  hideZero = false,
}: {
  additions?: number;
  deletions?: number;
  hideZero?: boolean;
}) {
  if (hideZero && !additions && !deletions) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-foreground/[0.035] px-1.5 py-0.5 text-ui-sm font-medium tabular-nums">
      {(!hideZero || additions > 0) && <span className="text-diff-added">+{additions}</span>}{" "}
      {(!hideZero || deletions > 0) && <span className="text-diff-removed">-{deletions}</span>}
    </span>
  );
}
