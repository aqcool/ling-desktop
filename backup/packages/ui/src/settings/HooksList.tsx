import { PluginOrigin, type PluginSources } from "./PluginCapabilities.js";
import { Anchor, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import type { Hook } from "@ling/shared";

import { Switch } from "@/components/ui/switch.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { PluginInstallEmptyState } from "@/settings/PluginInstallEmptyState.js";
import { SettingsResourceGroupHeader } from "./SettingsResourceGroup.js";
export type HookScope = "user" | "project";
export function HooksList({
  editableHooks,
  provided,
  open,
  operatingHookId,
  onEdit,
  onToggle,
  installedAction,
  installedEmptyActions,
  installedEmptyDescription,
  installedEmptyTitle,
}: {
  editableHooks: Hook[];
  provided: { event: string; count: number; pkg: PluginSources["plugins"][number] }[];
  open: PluginSources["open"];
  operatingHookId: string | null;
  onEdit: (hook: Hook) => void;
  onToggle: (hook: Hook, enabled: boolean) => Promise<void>;
  installedAction?: ReactNode;
  installedEmptyActions?: ReactNode;
  installedEmptyDescription?: string;
  installedEmptyTitle?: string;
}) {
  const { intl, locale } = useLingIntl();
  const events = [...new Set([...editableHooks, ...provided].map((h) => h.event))];
  return (
    <section className="space-y-4">
      <SettingsResourceGroupHeader
        title={intl.formatMessage({ id: "settings.hooks.group.installed" })}
        count={editableHooks.length + provided.length}
        actions={installedAction}
      />
      {!events.length ? (
        <PluginInstallEmptyState
          title={installedEmptyTitle ?? ""}
          description={installedEmptyDescription ?? ""}
          actions={installedEmptyActions}
        />
      ) : (
        <div className="divide-y divide-dashed divide-card-border rounded-xl border border-card-border bg-card">
          {events.map((event) => {
            const personal = editableHooks.filter((h) => h.event === event);
            const items = provided.filter((h) => h.event === event);
            return (
              <details key={event} open={events.length === 1} className="group/event">
                <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3">
                  <Anchor className="size-7 rounded-lg bg-surface p-1.5 text-foreground-subtle" />
                  <span className="font-medium">{event}</span>
                  <span className="mr-auto rounded bg-surface px-1.5 text-ui-sm text-foreground-subtle">
                    {personal.length + items.length}
                  </span>
                  <ChevronDown className="size-4 text-foreground-subtle group-open/event:rotate-180" />
                </summary>
                <div className="mr-4 ml-10 divide-y divide-dashed divide-card-border border-t border-dashed border-card-border">
                  {items.map(({ pkg, count }) => (
                    <div key={pkg.source} className="flex items-center justify-between gap-2 py-3">
                      <PluginOrigin pkg={pkg} open={open} />
                      <span className="text-ui-sm text-foreground-subtle">
                        {locale.startsWith("zh") ? count + " 个监听器" : count + " listener(s)"}
                      </span>
                    </div>
                  ))}
                  {personal.map((hook) => {
                    const command = [hook.command, ...(hook.args ?? [])].join(" ");
                    return (
                      <div
                        key={hook.id}
                        data-testid="configured-hook-row"
                        className="flex items-center gap-3 py-3"
                      >
                        <button
                          type="button"
                          disabled={!!operatingHookId}
                          className="min-w-0 flex-1 text-left hover:underline"
                          onClick={() => onEdit(hook)}
                        >
                          <span className="block truncate font-mono text-ui-base" title={command}>
                            {command}
                          </span>
                          {hook.matcher && (
                            <span className="block truncate text-ui-sm text-foreground-subtle">
                              {hook.matcher}
                            </span>
                          )}
                        </button>
                        <Switch
                          aria-label={command}
                          checked={hook.enabled}
                          disabled={!!operatingHookId}
                          onCheckedChange={(value) => void onToggle(hook, value)}
                        />
                      </div>
                    );
                  })}
                </div>
              </details>
            );
          })}
        </div>
      )}
    </section>
  );
}
