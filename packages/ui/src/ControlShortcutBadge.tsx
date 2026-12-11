import { Keycap } from "@/components/kokonutui/command-button.js";
import type { ComponentProps } from "react";
import { cn } from "@/components/lib/utils.js";
import { isAppleKeyboardPlatform } from "@/lib/keyboardShortcuts.js";

export function ControlShortcutBadge({ className, style, ...props }: ComponentProps<"kbd">) {
  const apple = isAppleKeyboardPlatform();
  return (
    <Keycap
      className={cn(
        "h-4 min-w-4 bg-tooltip-tag text-tooltip-tag-foreground",
        apple ? "tracking-normal" : "font-mono",
        className,
      )}
      style={{
        ...(apple
          ? {
              fontFamily:
                '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Helvetica Neue", sans-serif',
            }
          : {}),
        ...style,
      }}
      {...props}
    />
  );
}
