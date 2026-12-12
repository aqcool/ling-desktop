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
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { motion, useReducedMotion } from "motion/react";
import { ControlHintTooltip } from "@/ControlHintTooltip.js";
import { MicIcon, X, Check } from "lucide-react";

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
  const zh = useLingIntl().locale.startsWith("zh");
  const seconds = useElapsedSeconds(recording);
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

function useElapsedSeconds(recording: boolean) {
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
  return seconds;
}

// TODO: 本地 Pi 接入真实语音前，预览只驱动动画和计时，不访问音频设备。
export function VoicePreview({
  disabled,
  ownsEvent,
}: {
  disabled: boolean;
  ownsEvent?: (event: KeyboardEvent) => boolean;
}) {
  const { intl } = useLingIntl();
  const [active, setActive] = useState(false);
  const reduced = useReducedMotion();
  const title = intl.formatMessage({
    id: active ? "voiceInput.preview.stop" : "voiceInput.preview.start",
  });

  useEffect(() => {
    if (!active) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || (ownsEvent && !ownsEvent(event))) return;
      event.preventDefault();
      event.stopPropagation();
      setActive(false);
    };
    window.addEventListener("keydown", cancel, true);
    return () => window.removeEventListener("keydown", cancel, true);
  }, [active, ownsEvent]);

  return (
    <ControlHintTooltip title={title}>
      <button
        type="button"
        disabled={disabled}
        aria-label={title}
        aria-pressed={active}
        data-voice-preview={active ? "playing" : "idle"}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setActive(!active)}
        className={cn(
          "flex h-8 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-input-border-focused disabled:opacity-50",
          active
            ? "gap-2 bg-voice-preview-surface px-3 text-foreground"
            : "w-8 text-foreground-subtle hover:bg-surface-hover",
        )}
      >
        {active ? (
          <>
            <span aria-hidden="true" className="flex h-3.5 items-center gap-0.5">
              {[9, 14, 11, 7, 5, 6, 9, 12, 14, 10, 6, 4, 8, 12].map((height, index) => (
                <motion.span
                  key={index}
                  className="w-0.5 rounded-full bg-voice-preview-wave"
                  style={{ height }}
                  animate={reduced ? { scaleY: 1 } : { scaleY: [1, 0.35, 0.8, 0.5, 1] }}
                  transition={{ duration: 0.85, repeat: Infinity, delay: index * 0.055 }}
                />
              ))}
            </span>
            <PreviewTime />
            <span
              aria-hidden="true"
              className="ml-1 size-2.5 rounded-[3px] bg-voice-preview-wave"
            />
          </>
        ) : (
          <MicIcon className="size-4" />
        )}
      </button>
    </ControlHintTooltip>
  );
}

function PreviewTime() {
  const seconds = useElapsedSeconds(true);
  return (
    <span role="timer" className="text-ui-sm tabular-nums">
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}
