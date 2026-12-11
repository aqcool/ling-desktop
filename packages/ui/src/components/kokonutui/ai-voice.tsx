/**
 * @author: @kokonutui
 * @description: AI Voice
 * @version: 2.1.0
 * @date: 2026-10-14
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { type ComponentProps, useState, useEffect } from "react";
import { cn } from "../lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { motion } from "motion/react";
import { X, Check } from "lucide-react";

export default function AIVoice({
  levels,
  className,
  ...props
}: ComponentProps<"span"> & { levels: readonly number[] }) {
  return (
    <span
      aria-hidden="true"
      className={cn("flex h-3.5 items-center gap-1 overflow-hidden", className)}
      {...props}
    >
      {levels.map((level, index) => (
        <span
          key={index}
          className="h-full w-0.75 shrink-0 rounded-full bg-voice-input-wave transition-transform duration-100 ease-out motion-reduce:transition-none"
          style={{ transform: "scaleY(" + (3 + 11 * level) / 14 + ")" }}
        />
      ))}
    </span>
  );
}

export function RecordingControls({
  recording,
  discard,
  confirm,
  confirmLabel,
  testId,
  children,
}: {
  recording: boolean;
  discard: () => void;
  confirm: () => void;
  confirmLabel?: string;
  testId?: string;
  children: React.ReactNode;
}) {
  const zh = useZCodeIntl().locale.startsWith("zh");
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!recording) return;
    const start = performance.now();
    const timer = setInterval(
      () => setSeconds(Math.floor((performance.now() - start) / 1000)),
      500,
    );
    return () => clearInterval(timer);
  }, [recording]);
  return (
    <motion.div
      layout="size"
      className="flex shrink-0 items-center gap-1 rounded-full px-1"
      onMouseDown={(e) => e.preventDefault()}
    >
      <button
        type="button"
        aria-label={zh ? "丢弃录音" : "Discard recording"}
        className="rounded-full p-1.5 hover:bg-foreground/10"
        onClick={discard}
      >
        <X className="size-3.5" />
      </button>
      <span className="tabular-nums text-ui-sm" role="timer">
        {String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}
      </span>
      {children}
      {recording && (
        <button
          type="button"
          className="rounded-full bg-foreground p-1.5 text-background"
          data-testid={testId}
          aria-pressed="true"
          aria-label={confirmLabel ?? (zh ? "完成并保留转写" : "Finish and keep transcript")}
          onClick={confirm}
        >
          <Check className="size-3.5" />
        </button>
      )}
    </motion.div>
  );
}
