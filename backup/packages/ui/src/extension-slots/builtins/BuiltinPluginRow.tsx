import { PluginMenu } from "../components/PluginMenu.js";
import { setPendingSettingsSection } from "@/lib/settingsNavigation.js";
import { useTabStore } from "@/store/TabStoreProvider.js";
import { useConfirmDialog } from "@/hooks/useConfirmDialog.js";
import { useState } from "react";
import type { DesktopPackageChoice } from "@ling/shared/extension-host";
import { Switch } from "@/components/ui/switch.js";
import { toast } from "@/components/ui/toast.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { useExtensionsService } from "../adapters/useExtensionSlots.js";
import { builtinPluginRows, useBuiltinPlugins } from "./registry.js";

export function useInstalledBuiltinPlugins(local: boolean, query: string) {
  const choices = useBuiltinPlugins();
  const { intl } = useLingIntl();
  const rows = local
    ? builtinPluginRows.flatMap((plugin) => {
        const choice = choices?.find((item) => item.pluginId === plugin.pluginId);
        if (!choice) return [];
        const title = intl.formatMessage({ id: plugin.titleId });
        const description = intl.formatMessage({
          id: "extensions.desktop." + plugin.labelKey + ".description",
        });
        if (
          ![title, description, plugin.pluginId].some((text) =>
            text.toLowerCase().includes(query.toLowerCase()),
          )
        )
          return [];
        return [{ plugin, choice, title, description }];
      })
    : [];
  return { rows, total: local ? (choices?.length ?? 0) : 0 };
}
export function BuiltinPluginRow({
  onDetails,
  title,
  description,
  plugin,
  choice,
}: {
  onDetails?: () => void;
  plugin: (typeof builtinPluginRows)[number];
  choice: DesktopPackageChoice;
  title: string;
  description: string;
}) {
  const service = useExtensionsService();
  const confirm = useConfirmDialog();
  const { intl } = useLingIntl();
  const [busy, setBusy] = useState(false);
  const openSettingsTab = useTabStore((s) => s.openSettingsTab);
  const Icon = plugin.icon;
  async function toggle(enabled: boolean) {
    if (!service || busy) return;
    setBusy(true);
    try {
      if (
        !enabled &&
        plugin.security &&
        !(await confirm({
          title: intl.formatMessage({ id: "settings." + plugin.labelKey + ".disableTitle" }),
          description: intl.formatMessage({
            id: "settings." + plugin.labelKey + ".disableDescription",
          }),
          confirmLabel: intl.formatMessage({ id: "settings.piPermissions.disable" }),
          confirmVariant: "destructive",
        }))
      )
        return;
      await service.setDesktopPackageEnabled({ ...choice, enabled });
    } catch {
      toast(intl.formatMessage({ id: "extensions.desktop.failed" }), { variant: "warning" });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      data-builtin-plugin={plugin.pluginId}
      className={
        onDetails
          ? "group/plugin relative flex items-center gap-3 px-workbench py-3 hover:bg-surface-hover"
          : "flex items-center gap-3 py-3"
      }
    >
      {onDetails && (
        <button
          type="button"
          data-testid="plugin-details"
          aria-label={title}
          className="absolute inset-0 cursor-pointer rounded-workbench focus-visible:outline-2 focus-visible:outline-input-border-focused"
          onClick={onDetails}
        />
      )}
      <Icon
        className={onDetails ? "size-5 shrink-0 text-foreground-subtle" : "size-7 shrink-0"}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1 space-y-1">
        {onDetails ? (
          <p className="truncate font-medium text-ui-base">{title}</p>
        ) : (
          <h1 className="text-ui-settings-title font-semibold">{title}</h1>
        )}
        <p className="text-ui-sm text-foreground-subtle">{description}</p>
      </div>
      <div className="relative flex items-center gap-2">
        {"section" in plugin && choice.enabled && (
          <PluginMenu
            title={title}
            disabled={busy}
            onSettings={() => {
              setPendingSettingsSection(plugin.section);
              openSettingsTab();
            }}
          />
        )}
        <Switch
          checked={choice.enabled}
          aria-label={title}
          disabled={busy || !service}
          onCheckedChange={(enabled) => void toggle(enabled)}
        />
      </div>
    </div>
  );
}
