/**
 * @author: @kokonutui
 * @description: Inline Alert
 * @version: 1.0.0
 * @date: 2026-11-08
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/utils.js";
import { motion, AnimatePresence } from "motion/react";
import { CircleCheck, LoaderCircle, TriangleAlert, CircleDashed } from "lucide-react";

const alertVariants = cva(
  "group/alert relative grid w-full gap-0.5 rounded-2xl border px-3 py-2.5 shadow-xs text-left text-ui-base/relaxed has-data-[slot=alert-action]:relative has-data-[slot=alert-action]:pr-18 has-[>svg]:grid-cols-[auto_1fr] has-[>svg]:gap-x-1.5 *:[svg]:row-span-2 *:[svg]:translate-y-0.5 *:[svg]:text-current *:[svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      variant: {
        default: "border-card-border bg-card text-foreground",
        warning:
          "border-warning/25 bg-warning/5 text-warning *:data-[slot=alert-description]:text-warning *:[svg]:text-current",
        destructive:
          "border-destructive/25 bg-destructive/5 text-destructive *:data-[slot=alert-description]:text-destructive/90 *:[svg]:text-current",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "font-medium group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "text-ui-base/relaxed text-balance text-foreground-subtle md:text-pretty [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground [&_p:not(:last-child)]:mb-4",
        className,
      )}
      {...props}
    />
  );
}

function AlertAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-action"
      className={cn("absolute top-2 right-2.5", className)}
      {...props}
    />
  );
}

export { Alert as default, AlertTitle, AlertDescription, AlertAction };

export type CheckState = "waiting" | "pending" | "failed" | "passed";
export function AlertSteps({
  checks,
}: {
  checks: { id: string; label: string; state: CheckState }[];
}) {
  return (
    <motion.ol
      layout="size"
      className="flex flex-wrap gap-x-4 gap-y-2 rounded-xl border border-border p-3 text-ui-sm"
      aria-live="polite"
    >
      {checks.map((check) => {
        const Icon = {
          waiting: CircleDashed,
          pending: LoaderCircle,
          failed: TriangleAlert,
          passed: CircleCheck,
        }[check.state];
        return (
          <li key={check.id} data-step={check.state} className="flex items-center gap-1.5">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={check.state}
                initial={{ opacity: 0, scale: 0.6, rotate: -35 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.6 }}
              >
                <Icon
                  className={cn(
                    "size-4",
                    check.state === "pending" && "motion-safe:animate-spin",
                    check.state === "passed" && "text-emerald-500",
                    check.state === "failed" && "text-amber-500",
                  )}
                />
              </motion.span>
            </AnimatePresence>
            {check.label}
          </li>
        );
      })}
    </motion.ol>
  );
}
