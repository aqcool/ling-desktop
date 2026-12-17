import { tileClass } from "@/components/ui/card.js";
import { isValidElement, type ReactElement } from "react";
import { ChevronRightIcon, type LucideIcon } from "lucide-react";
import { ActionButton, buttonVariants } from "@/components/ui/button.js";
import { cn } from "@/components/lib/utils.js";

/** 内置工具和扩展共用的入口。整行只有一个点击目标，问题行只读。 */
export function SidePaneLauncherRow({
  itemId,
  icon: Icon,
  iconClassName,
  label,
  description,
  descriptionTag,
  actionLabel,
  title,
  testId,
  onOpen,
}: {
  itemId: string;
  icon: LucideIcon | ReactElement;
  iconClassName?: string;
  label: string;
  description?: string;
  descriptionTag?: string;
  actionLabel?: string;
  /** 整行的悬停说明。 */
  title?: string;
  testId?: string;
  onOpen?: () => void;
}) {
  const content = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg bg-current/10 text-foreground-subtle",
          iconClassName,
        )}
      >
        {isValidElement(Icon) ? Icon : <Icon className="size-5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ui-base font-medium text-foreground">{label}</span>
        {description || descriptionTag ? (
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-ui-sm text-foreground-subtle">
            {descriptionTag ? (
              <span className="inline-flex h-4 shrink-0 items-center rounded-sm bg-tag px-1 text-ui-xs font-medium">
                {descriptionTag}
              </span>
            ) : null}
            {description ? (
              <span
                className="line-clamp-2 min-w-0 wrap-anywhere"
                title={title ? undefined : description}
              >
                {description}
              </span>
            ) : null}
          </span>
        ) : null}
      </span>
    </>
  );
  if (!onOpen) {
    return (
      <div
        data-side-pane-open-tab-item={itemId}
        data-testid={testId}
        title={title}
        className={tileClass(false)}
      >
        {content}
      </div>
    );
  }
  return (
    <ActionButton
      type="button"
      data-side-pane-open-tab-item={itemId}
      data-testid={testId}
      title={title}
      className={cn(tileClass(true), "group/launcher hover:shadow-sm")}
      onClick={onOpen}
    >
      {content}
      {actionLabel ? (
        <span
          aria-hidden="true"
          className={cn(
            buttonVariants({ variant: "secondary", size: "sm" }),
            "shrink-0 rounded-full bg-surface px-2.5 text-foreground-subtle",
          )}
        >
          {actionLabel}
        </span>
      ) : (
        <ChevronRightIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-foreground-subtle transition-[color,translate] duration-150 group-hover/launcher:text-foreground group-focus-visible/launcher:text-foreground motion-safe:group-hover/launcher:translate-x-0.5 motion-reduce:transition-none"
        />
      )}
    </ActionButton>
  );
}
