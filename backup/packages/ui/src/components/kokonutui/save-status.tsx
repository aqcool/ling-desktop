/**
 * @author: @kokonutui
 * @description: Save Status
 * @version: 1.0.0
 * @date: 2026-11-08
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import type { ComponentProps } from "react";
import { cn } from "@/components/lib/utils.js";

import { Check, AlertCircle } from "lucide-react";
import Loader from "./loader.js";
export default function SaveStatus({
  state,
  children,
  className,
  ...props
}: ComponentProps<"p"> & { state: "saving" | "saved" | "error" }) {
  const Icon = state === "saving" ? Loader : state === "saved" ? Check : AlertCircle;
  return (
    <p
      role={state === "error" ? "alert" : "status"}
      data-state={state}
      className={cn(
        "inline-flex w-fit max-w-full items-center gap-1.5 rounded-xl bg-surface px-2.5 py-1 text-ui-sm font-medium",
        state === "error"
          ? "text-destructive"
          : state === "saved"
            ? "text-warning"
            : "text-foreground-subtle",
        className,
      )}
      {...props}
    >
      <Icon
        key={state}
        aria-hidden="true"
        className="size-3.5 shrink-0 motion-safe:animate-in motion-safe:zoom-in-75"
      />
      <span>{children}</span>
    </p>
  );
}
