import type { DesktopPackage } from "@ling/shared/extension-host";
import { Switch } from "@/components/ui/switch.js";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button.js";
import { toast } from "@/components/ui/toast.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { useConfirmDialogStore } from "@/store/confirmDialogStore.js";
import { useExtensionSlotsState, useExtensionsService } from "../adapters/useExtensionSlots.js";
import { useDecideExtensionActivation } from "../adapters/useExtensionGrants.js";

export function useDesktopPackageApproval() {
  const { intl, locale } = useLingIntl();
  const zh = locale.startsWith("zh");
  const confirm = useConfirmDialogStore((state) => state.requestConfirmation);
  return useCallback(
    (pkg: DesktopPackage, name: string) =>
      confirm({
        title: intl.formatMessage({ id: "extensions.grants.enable.title" }, { plugin: name }),
        description: [
          pkg.hasEntry || pkg.servers?.length
            ? zh
              ? "插件可按当前用户权限读写文件、联网和运行命令。仅启用可信插件。"
              : "Plugins can read and write files, access the network, and run commands as your user. Enable only trusted plugins."
            : zh
              ? "允许此包使用桌面配置。"
              : "Allow desktop configuration for this package.",
          pkg.servers?.length
            ? zh
              ? "同时启用以下 MCP 服务。"
              : "The following MCP servers will also be enabled."
            : "",
          ...(pkg.servers?.map((s) => s.name + "  " + s.preview) ?? []),
        ]
          .filter(Boolean)
          .join("\n"),
        confirmLabel: zh ? "启用" : "Enable",
        scrollableDescription: true,
        intent: "desktop-extension-enable",
      }),
    [confirm, intl, zh],
  );
}

export function DesktopPackageAction({
  pkg,
  name,
  disabled,
}: {
  pkg: DesktopPackage;
  name: string;
  disabled: boolean;
}) {
  const service = useExtensionsService();
  const { intl, locale } = useLingIntl();
  const zh = locale.startsWith("zh");
  const [busy, setBusy] = useState(false);
  const approve = useDesktopPackageApproval();
  const decide = useDecideExtensionActivation();
  const { pluginId, fingerprint } = pkg;
  const held = useExtensionSlotsState(
    service,
    ({ table }) => table?.plugins.find((p) => p.pluginId === pluginId)?.activation,
  );
  const enabled = pkg.packageEnabled ?? pkg.enabled;
  const blocked = !!pkg.problem && pkg.problem !== "changed";
  const toggle = async (next: boolean) => {
    if (!service || busy) return;
    setBusy(true);
    try {
      if (next && !pkg.approved && !(await approve(pkg, name))) return;
      await service.setDesktopPackageEnabled({ pluginId, fingerprint, enabled: next });
    } catch {
      toast(intl.formatMessage({ id: "extensions.desktop.failed" }), { variant: "warning" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {held === "pending" && decide ? (
        <Button
          type="button"
          size="sm"
          disabled={busy || disabled}
          onClick={() => void decide({ pluginId, name })}
        >
          {intl.formatMessage({ id: "extensions.activation.review" })}
        </Button>
      ) : null}
      {enabled && !pkg.enabled && !blocked && (
        <Button
          data-testid="plugin-authorize"
          size="sm"
          variant="ghost"
          disabled={busy || disabled}
          onClick={() => void toggle(true)}
        >
          {pkg.problem === "changed"
            ? zh
              ? "重新授权"
              : "Review changes"
            : zh
              ? "确认权限"
              : "Review permissions"}
        </Button>
      )}
      <Switch
        checked={enabled}
        aria-label={name}
        disabled={busy || disabled || !service || (!enabled && blocked)}
        onCheckedChange={(next) => void toggle(next)}
        data-desktop-package={pluginId}
      />
    </>
  );
}
