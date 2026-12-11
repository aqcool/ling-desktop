"use client";

/**
 * @author: @kokonutui
 * @description: AI Tool Calls
 * @version: 1.2.0
 * @date: 2026-10-31
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { isValidElement, type ComponentProps, type ReactNode } from "react";
import { CodeXml, CircleAlert, ListChecks } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { CodeBlock } from "@/components/ai-elements/code-block.js";

export type ToolPartState =
  | "approval-requested"
  | "approval-responded"
  | "input-available"
  | "input-streaming"
  | "output-available"
  | "output-denied"
  | "output-error";

// Radix 将 ref、键盘和展开事件注入原触发器，运行态也允许查看已有明细。
export default function AIToolCalls({
  running,
  children,
  className,
  ...props
}: ComponentProps<"div"> & { running: boolean }) {
  return (
    <div
      data-kokonut-tool-call=""
      data-call-state={running ? "running" : "done"}
      className={cn(
        "summary-hover-text group/tool-summary relative flex w-fit min-w-0 max-w-full cursor-pointer items-center gap-2 rounded-xl pl-2.5 pr-2 py-1 text-ui-base",
        "bg-linear-to-b from-surface/75 to-surface/40 ring-1 ring-inset ring-border/80",
        "shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_1px_2px_rgb(0_0_0/0.04)]",
        "transition-[background-color,box-shadow,border-color] duration-150 motion-reduce:transition-none",
        "hover:bg-surface-hover hover:ring-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-input-border-focused",
        "data-[call-state=running]:from-surface data-[call-state=running]:to-surface/80 data-[call-state=running]:ring-brand/35",
        className,
      )}
      {...props}
    >
      {running ? (
        <span
          aria-hidden="true"
          className="relative flex size-1.5 shrink-0 items-center justify-center"
        >
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand/60 motion-reduce:hidden" />
          <span className="relative inline-flex size-1.5 rounded-full bg-brand" />
        </span>
      ) : null}
      {children}
    </div>
  );
}

export function ToolDetail({
  kind,
  label,
  children,
  className,
  ...props
}: ComponentProps<"div"> & { kind: "input" | "output" | "error"; label: string }) {
  const Icon = kind === "input" ? CodeXml : kind === "error" ? CircleAlert : ListChecks;
  return (
    <div
      data-kokonut-tool-detail={kind}
      className={cn(
        "min-w-0 overflow-hidden rounded-xl border bg-surface/55 shadow-[inset_0_1px_0_rgb(255_255_255/0.04)]",
        kind === "error" ? "border-destructive/30 bg-destructive/5" : "border-border/75",
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          "flex items-center gap-1.5 border-b px-3 py-1.5 text-ui-xs font-medium tracking-wide",
          kind === "error"
            ? "border-destructive/20 bg-destructive/10 text-destructive"
            : "border-border/60 bg-surface/80 text-foreground-subtle",
        )}
      >
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </div>
      <div
        className={cn(
          "max-h-60 overflow-auto text-ui-base [&_table]:w-full",
          kind === "error" ? "text-destructive" : "text-foreground",
        )}
      >
        {children}
      </div>
    </div>
  );
}

export type ToolInputProps = ComponentProps<"div"> & {
  input: unknown;
};

export function ToolInput({ input, ...props }: ToolInputProps) {
  const { intl } = useZCodeIntl();
  return (
    <ToolDetail
      kind="input"
      label={intl.formatMessage({ id: "chat.toolCall.mcp.parameters" })}
      {...props}
    >
      <CodeBlock code={JSON.stringify(input, null, 2)} language="json" />
    </ToolDetail>
  );
}

export type ToolOutputProps = ComponentProps<"div"> & {
  output: unknown;
  errorText?: string;
};

export function ToolOutput({ output, errorText, ...props }: ToolOutputProps) {
  const { intl } = useZCodeIntl();
  if (!(output || errorText)) {
    return null;
  }

  let content: ReactNode = null;
  if (!errorText) {
    content = <div>{output as ReactNode}</div>;
    if (typeof output === "object" && !isValidElement(output)) {
      content = <CodeBlock code={JSON.stringify(output, null, 2)} language="json" />;
    } else if (typeof output === "string") {
      content = <CodeBlock code={output} language="json" />;
    }
  }

  return (
    <ToolDetail
      kind={errorText ? "error" : "output"}
      label={intl.formatMessage({
        id: errorText ? "chat.toolCall.fallback.error" : "chat.toolCall.result",
      })}
      {...props}
    >
      {errorText ? <div className="whitespace-pre-wrap p-3">{errorText}</div> : null}
      {content}
    </ToolDetail>
  );
}
