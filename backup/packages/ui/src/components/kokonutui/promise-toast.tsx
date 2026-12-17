/**
 * @author: @kokonutui
 * @description: Promise Toast
 * @version: 1.1.0
 * @date: 2026-11-08
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { AnimatePresence, motion } from "motion/react";
import { LoaderCircle, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import Loader from "./loader.js";
import { cn } from "../lib/utils.js";
import { Progress } from "../ui/progress.js";
import { type ToastItem } from "../ui/toast.js";

export default function PromiseToast({
  item,
  visible,
  isBottom,
  title,
  body,
  onAction,
  onDismiss,
}: {
  item: ToastItem;
  visible: boolean;
  isBottom?: boolean;
  title?: string;
  body?: string;
  onAction?: () => void;
  onDismiss?: () => void;
}) {
  const isUpdate = item.variant === "update";
  const isSourceServerUpdate = item.variant === "source-server-update";
  const isNotice =
    item.variant === "info" || item.variant === "warning" || item.variant === "success";
  const isTopRight = item.position === "top-right";
  const [fallbackTitle, ...fallbackBodyLines] = item.message.split("\n");
  const displayTitle = title ?? fallbackTitle;
  const displayBody = body ?? fallbackBodyLines.join("\n").trim();

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border bg-popover text-ui-base shadow-[0_6px_16px_-8px_rgb(0_0_0/0.14),0_12px_32px_-12px_rgb(0_0_0/0.12)] dark:shadow-xl transition-[translate,scale,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:translate-none motion-reduce:scale-none motion-reduce:transition-none",
        isSourceServerUpdate
          ? "w-[min(480px,calc(100vw-2rem))] border-popover-border text-foreground"
          : isUpdate
            ? "origin-bottom-left w-[min(300px,calc(100vw-1rem))] max-w-[min(300px,calc(100vw-1rem))] border-popover-border text-foreground shadow-lg"
            : isNotice
              ? "w-[min(536px,calc(100vw-2rem))] border-border text-foreground"
              : "border-border px-4 py-3 text-foreground whitespace-pre-line",
        // Bug 原因：右上角 Toast 曾复用顶部居中的纵向缩放动画，无法表达其从右侧进入的空间关系。
        isTopRight
          ? visible
            ? "translate-x-0 opacity-100"
            : "translate-x-[calc(100%+1rem)] opacity-0"
          : isBottom
            ? visible
              ? "translate-y-0 scale-100 opacity-100"
              : "translate-y-1 scale-[0.98] opacity-0"
            : visible
              ? "translate-y-0 scale-100 opacity-100"
              : "-translate-y-1 scale-[0.98] opacity-0",
      )}
    >
      {item.phase ? (
        <motion.div layout="size" role="status" data-promise-state={item.phase}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              className="flex items-center gap-2"
              key={item.phase}
              initial={{ opacity: 0, y: 8, filter: "blur(3px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
            >
              {item.phase === "pending" ? (
                <LoaderCircle className="size-4 motion-safe:animate-spin" />
              ) : item.phase === "success" ? (
                <CircleCheck className="size-4 text-emerald-500" />
              ) : (
                <TriangleAlert className="size-4 text-destructive" />
              )}
              <span>{item.message}</span>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      ) : isSourceServerUpdate ? (
        <div className="flex min-w-0 items-start gap-3 px-4 py-3">
          <span
            className="mt-1.5 size-2 shrink-0 rounded-full bg-primary ring-4 ring-accent"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <div className="break-words text-ui-base font-medium leading-5 text-foreground">
              {displayTitle}
            </div>
            {displayBody ? (
              <div className="mt-1 whitespace-pre-line break-words text-ui-sm leading-5 text-foreground-subtle">
                {displayBody}
              </div>
            ) : null}
          </div>
          {item.actionLabel ? (
            <button
              type="button"
              onClick={onAction ?? item.onAction}
              className="h-8 shrink-0 whitespace-nowrap rounded-full bg-primary px-3 text-ui-base font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {item.actionLabel}
            </button>
          ) : null}
          {item.dismissible ? (
            <button
              type="button"
              onClick={onDismiss}
              aria-label={item.dismissLabel ?? "Close"}
              className="flex size-7 shrink-0 items-center justify-center rounded-full text-foreground-subtle hover:bg-hover hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : isUpdate ? (
        <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-2.5 py-2">
          <span
            className="size-2 shrink-0 rounded-full bg-primary/80 ring-4 ring-accent"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-ui-base font-medium text-foreground">{displayTitle}</div>
            {displayBody ? (
              <div className="mt-0.5 truncate text-ui-base leading-4 text-foreground-subtle">
                {displayBody}
              </div>
            ) : null}
          </div>
          {item.actionLabel ? (
            <button
              type="button"
              onClick={onAction ?? item.onAction}
              className="h-7 max-w-14 shrink-0 truncate rounded-full bg-secondary px-2 text-ui-base font-medium text-foreground transition-colors hover:bg-hover"
            >
              {item.actionLabel}
            </button>
          ) : null}
        </div>
      ) : isNotice ? (
        // 固定最小高度会在 12px 内容 padding 之外继续补高，产生额外上下留白。
        <div className="flex min-w-0 items-center gap-3 px-3.5">
          {item.progress ? (
            <Loader className="size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
          ) : item.variant === "warning" ? (
            <TriangleAlert className="size-4 shrink-0 text-warning" aria-hidden="true" />
          ) : item.variant === "success" ? (
            <CircleCheck className="size-4 shrink-0 text-success" aria-hidden="true" />
          ) : (
            <Info className="size-4 shrink-0 text-foreground-subtle" aria-hidden="true" />
          )}
          {item.progress ? (
            <div
              data-testid="toast-progress"
              className="flex min-w-0 flex-[1_0_0] flex-col gap-1.5 py-3 text-ui-sm"
            >
              <span className="truncate text-foreground">{displayTitle}</span>
              <Progress
                value={Math.round(Math.min(Math.max(item.progress.value, 0), 1) * 100)}
                className="bg-surface-hover"
                indicatorClassName={
                  item.progress.tone === "destructive" ? "bg-destructive" : "bg-foreground-subtle"
                }
              />
              <span className="text-ui-sm tabular-nums text-foreground-subtle">
                {item.progress.label}
              </span>
            </div>
          ) : (
            <div className="flex min-w-0 flex-[1_0_0] items-start gap-4 py-3 text-ui-sm">
              <div className="min-w-0 flex-1 leading-5">
                <div className="text-foreground">{displayTitle}</div>
                {displayBody ? (
                  <div className="mt-0.5 whitespace-pre-line text-foreground-subtle">
                    {displayBody}
                  </div>
                ) : null}
              </div>
              {/* Toast 继承可缩放 UI 字号，固定 18px 行高会在大字号下压缩操作文案。*/}
              {item.actionLabel ? (
                <button
                  type="button"
                  onClick={onAction ?? item.onAction}
                  // 长团队名等具体目标不能把窄屏 Toast 撑出视口；保留完整名称并允许换行。
                  className="max-w-1/2 self-center shrink-0 whitespace-normal break-words text-left font-medium leading-snug text-foreground underline underline-offset-2 hover:text-foreground-subtle"
                >
                  {item.actionLabel}
                </button>
              ) : null}
            </div>
          )}
          {item.dismissible ? (
            <button
              type="button"
              onClick={onDismiss}
              aria-label={item.dismissLabel ?? "Close"}
              className="flex size-6 shrink-0 items-center justify-center rounded-full text-foreground-subtle hover:bg-hover hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : (
        item.message
      )}
    </div>
  );
}
