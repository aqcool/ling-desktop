/**
 * @author: @kokonutui
 * @description: AI Memory
 * @version: 1.1.0
 * @date: 2026-10-21
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { type ComponentProps, useRef, useState } from "react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { motion, AnimatePresence } from "motion/react";
import { ChevronDown } from "lucide-react";

export default function AIMemory({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-kokonut-memory=""
      className={cn(
        "divide-y divide-border/70 overflow-hidden rounded-2xl border border-card-border bg-card shadow-xs",
        className,
      )}
      {...props}
    />
  );
}
export function MemoryRow({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-center transition-colors duration-150 hover:bg-hover focus-within:bg-hover motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

export function MemoryDisclosure({
  title,
  read,
  actions,
}: {
  title: React.ReactNode;
  read: () => Promise<string>;
  actions: React.ReactNode;
}) {
  const zh = useZCodeIntl().locale.startsWith("zh");
  const [value, setValue] = useState<{
    phase: "loading" | "error" | "ready";
    text?: string;
  } | null>(null);
  const request = useRef(0);
  async function open() {
    const id = ++request.current;
    setValue({ phase: "loading" });
    try {
      const text = await read();
      if (id === request.current) setValue({ phase: "ready", text });
    } catch {
      if (id === request.current) setValue({ phase: "error" });
    }
  }
  return (
    <div>
      <MemoryRow>
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center pr-2"
          aria-expanded={!!value}
          onClick={() => {
            if (value) {
              request.current++;
              setValue(null);
            } else void open();
          }}
        >
          {title}
          <ChevronDown
            className={cn("size-4 shrink-0 transition-transform", value && "rotate-180")}
          />
        </button>
        {actions}
      </MemoryRow>
      <AnimatePresence initial={false}>
        {value && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="mx-3 mb-3 max-h-56 overflow-auto rounded-xl bg-foreground/[.035] p-3 text-ui-sm whitespace-pre-wrap break-words">
              {value.phase === "loading" ? (
                <Thinking />
              ) : value.phase === "error" ? (
                <button type="button" onClick={open}>
                  {zh ? "读取失败，重试" : "Could not read. Retry"}
                </button>
              ) : (
                value.text || (zh ? "内容为空" : "Empty memory")
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Thinking() {
  return (
    <span className="flex h-5 items-center gap-1">
      <span className="sr-only">
        {useZCodeIntl().locale.startsWith("zh") ? "正在读取" : "Reading"}
      </span>
      {[0, 1, 2].map((i) => (
        <motion.span
          animate={{ opacity: [0.25, 1, 0.25] }}
          className="size-1.5 rounded-full bg-zinc-400 in-[.dark]:bg-zinc-500"
          key={i}
          transition={{
            duration: 1,
            repeat: Number.POSITIVE_INFINITY,
            delay: i * 0.15,
          }}
        />
      ))}
    </span>
  );
}

export function MemorySwitch({
  checked: on,
  onCheckedChange,
  disabled,
  ...props
}: Omit<ComponentProps<"button">, "onChange"> & {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
}) {
  const zh = useZCodeIntl().locale.startsWith("zh");
  return (
    <button
      aria-checked={on}
      {...props}
      disabled={disabled}
      className="ml-auto flex items-center gap-2 rounded-md py-1 text-ui-sm text-zinc-500 outline-hidden focus-visible:ring-2 focus-visible:ring-zinc-900/20 in-[.dark]:text-zinc-400 in-[.dark]:focus-visible:ring-white/20"
      onClick={() => onCheckedChange(!on)}
      role="switch"
      type="button"
    >
      {on ? (zh ? "开" : "On") : zh ? "关" : "Off"}
      <span
        className={cn(
          "relative h-4 w-7 rounded-full transition-colors duration-200",
          on ? "bg-emerald-500 in-[.dark]:bg-emerald-500" : "bg-zinc-300 in-[.dark]:bg-zinc-600",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-3 rounded-full bg-white shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]",
            on && "translate-x-3",
          )}
        />
      </span>
    </button>
  );
}
