import type { ReactNode } from "react";

export function SettingsResourceGroupHeader({
  actions,
  count,
  title,
}: {
  actions?: ReactNode;
  count: number;
  title: string;
}) {
  const heading = (
    <h3 className="flex h-7 items-center gap-1.5 text-ui-base font-semibold text-foreground">
      {title}
      <span className="rounded bg-surface px-1.5 text-ui-sm font-normal text-foreground-subtle">
        {count}
      </span>
    </h3>
  );
  return actions ? (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {heading}
      {actions}
    </div>
  ) : (
    heading
  );
}

export function SettingsResourceList<T>({
  getKey,
  items,
  renderItem,
}: {
  getKey: (item: T) => string;
  items: readonly T[];
  renderItem: (item: T) => ReactNode;
}) {
  if (items.length === 0) return null;
  return (
    <div className="overflow-hidden rounded-xl border border-card-border bg-card">
      {items.map((item, index) => (
        <div key={getKey(item)}>
          {index > 0 ? (
            <div className="mx-4 border-t border-dashed border-card-border" aria-hidden="true" />
          ) : null}
          {renderItem(item)}
        </div>
      ))}
    </div>
  );
}
