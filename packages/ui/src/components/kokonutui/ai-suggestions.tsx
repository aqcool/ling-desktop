/**
 * @author: @kokonutui
 * @description: AI Suggestions
 * @version: 1.0.0
 * @date: 2026-12-07
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import {
  type ComponentProps,
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { cn } from "../lib/utils.js";
import CommandButton from "./command-button.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { AnimatePresence, motion } from "motion/react";

export default function AISuggestion({
  className,
  children,
  ...props
}: ComponentProps<typeof CommandButton>) {
  return (
    <CommandButton
      type="button"
      variant="outline"
      size="lg"
      className={cn(
        "h-8 min-w-0 justify-start gap-1.5 overflow-hidden rounded-full border-border bg-card px-3 text-left text-ui-base font-normal text-foreground-subtle shadow-xs hover:border-border-hover hover:bg-card hover:text-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </CommandButton>
  );
}

const Preview = createContext("");
const SetPreview = createContext<((text: string) => void) | null>(null);
export function SuggestionPreviewScope({ children }: { children: ReactNode }) {
  const [value, setValue] = useState("");
  return (
    <SetPreview.Provider value={setValue}>
      <Preview.Provider value={value}>{children}</Preview.Provider>
    </SetPreview.Provider>
  );
}
export function useSuggestionPreview() {
  return useContext(Preview);
}

export function SuggestionDeck({
  prompts,
  children,
}: {
  prompts: Record<string, string>;
  children: ReactNode;
}) {
  const zh = useZCodeIntl().locale.startsWith("zh");
  const [selected, select] = useState("");
  const preview = prompts[selected];
  const show = useContext(SetPreview);
  useEffect(() => {
    if (!show || !preview) return;
    show(preview);
    return () => show("");
  }, [show, preview]);
  const item = (target: EventTarget | null) =>
    target instanceof Element
      ? target.closest<HTMLButtonElement>("button[data-draft-suggested-prompt]")
      : null;
  const read = (target: EventTarget) => {
    const button = item(target);
    if (button && !button.disabled) select(button.dataset.draftSuggestedPrompt ?? "");
  };
  return (
    <div
      className="min-w-0"
      onPointerOver={(e) => read(e.target)}
      onClickCapture={() => select("")}
      onPointerLeave={(e) => {
        if (!e.currentTarget.contains(document.activeElement)) select("");
      }}
      onFocus={(e) => read(e.target)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) select("");
      }}
      onKeyDown={(e) => {
        const button = item(e.target);
        if (!button || e.nativeEvent.isComposing || e.defaultPrevented) return;
        if (e.key === "Escape") {
          select("");
          return;
        }
        if (
          e.key === "Tab" &&
          !e.shiftKey &&
          preview &&
          selected === button.dataset.draftSuggestedPrompt
        ) {
          e.preventDefault();
          select("");
          button.click();
          return;
        }
        const delta = ["ArrowLeft", "ArrowUp"].includes(e.key)
          ? -1
          : ["ArrowRight", "ArrowDown"].includes(e.key)
            ? 1
            : 0;
        if (!delta) return;
        e.preventDefault();
        const buttons = Array.from(
          e.currentTarget.querySelectorAll<HTMLButtonElement>(
            "button[data-draft-suggested-prompt]:enabled",
          ),
        );
        buttons[(buttons.indexOf(button) + delta + buttons.length) % buttons.length]?.focus();
      }}
    >
      {children}
      <AnimatePresence initial={false}>
        {preview && (
          <motion.div
            key={selected}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="flex min-w-0 items-center gap-2 overflow-hidden text-ui-sm text-foreground-subtle"
          >
            <span
              className="line-clamp-2 min-w-0 flex-1 whitespace-pre-wrap py-1.5"
              aria-live="polite"
            >
              {show ? null : preview}
            </span>
            <kbd className="shrink-0 rounded-md border px-1">{zh ? "Tab 采用" : "Tab to use"}</kbd>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
