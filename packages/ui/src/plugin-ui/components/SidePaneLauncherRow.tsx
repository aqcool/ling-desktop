import { tileClass } from "@/components/ui/card.js";
import { isValidElement, type ReactElement } from "react";
import { type LucideIcon } from "lucide-react";
import { ActionButton, buttonVariants } from "@/components/ui/button.js";
import { cn } from "@/components/lib/utils.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
/**
 * 「打开标签页」条目：内置应用与扩展共用的横向行（对齐原型 SidePaneAppLauncher）。
 * 整行是一个按钮，尾部「打开」只做视觉胶囊，避免按钮嵌套按钮。
 * 没有 onOpen 时是只读的状态行（如扩展问题行）：不渲染按钮与胶囊，悬停经 title 显示说明。
 */
export function SidePaneLauncherRow({
  itemId,
  icon: Icon,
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
  label: string;
  description?: string;
  descriptionTag?: string;
  actionLabel?: string;
  /** 整行的悬停说明。 */
  title?: string;
  testId?: string;
  onOpen?: () => void;
}) {
  const { intl } = useLingIntl();
  const content = (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface ring-1 ring-inset ring-border">
        {isValidElement(Icon) ? (
          Icon
        ) : (
          <Icon className="size-6 text-foreground-subtle" aria-hidden="true" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ui-base font-semibold text-foreground">{label}</span>
        {description || descriptionTag ? (
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-ui-sm text-foreground-subtle">
            {descriptionTag ? (
              <span className="inline-flex h-4 shrink-0 items-center rounded-sm bg-tag px-1 text-ui-xs font-medium">
                {descriptionTag}
              </span>
            ) : null}
            {description ? (
              <span className="truncate" title={title ? undefined : description}>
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
      className={tileClass(true)}
      onClick={onOpen}
    >
      {content}
      <span
        aria-hidden="true"
        className={cn(
          buttonVariants({ variant: "secondary", size: "sm" }),
          "shrink-0 rounded-full bg-surface px-2.5 text-foreground-subtle",
        )}
      >
        {actionLabel ?? intl.formatMessage({ id: "settings.plugins.store.ui.open" })}
      </span>
    </ActionButton>
  );
}
