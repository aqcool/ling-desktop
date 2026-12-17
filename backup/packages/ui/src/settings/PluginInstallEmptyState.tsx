import EmptyState from "@/components/kokonutui/empty-state.js";
import type { ReactNode } from "react";

export function PluginLoadingState({ label }: { label: string }) {
  return (
    <EmptyState loading role="status">
      {label}
    </EmptyState>
  );
}

export function PluginSearchEmptyState({ label }: { label: string }) {
  return <EmptyState>{label}</EmptyState>;
}

export function PluginInstallEmptyState({
  actions,
  description,
  title,
}: {
  actions: ReactNode;
  description: string;
  title: string;
}) {
  return (
    <EmptyState>
      <div className="space-y-1">
        <div className="text-ui-base font-medium text-foreground">{title}</div>
        <div className="text-ui-sm text-foreground-subtle">{description}</div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">{actions}</div>
    </EmptyState>
  );
}
