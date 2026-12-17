import { PluginCapabilities } from "./PluginCapabilities.js";
import { useState } from "react";

import { toast } from "@/components/ui/toast.js";
import { setPendingSettingsSectionIntent } from "@/lib/settingsNavigation.js";
import { useTabStore } from "@/store/TabStoreProvider.js";
import { Switch } from "@/components/ui/switch.js";
import type { PiInstalledPackage, PiPackageScope } from "@ling/services";
import { Button } from "@/components/ui/button.js";

import {
  DesktopPackageAction,
  PluginMenu,
  PluginSettings,
  resolveExtensionIcon,
  type useNavPrimarySlot,
  useExtensionsService,
  type useExtensionSettings,
  useExtensionSlotsState,
} from "@/extension-slots/index.js";

export type PluginView = "details" | "settings";

export function InstalledPackageRow({
  workspacePath,
  workspaceIdentity,
  remoteSessionId,
  item,
  onOpen,
  view,
  onSelect,
  pkg,
  settingsPages,
  local,
  zh,
  isBusy,
  hasUpdate,
  updatingAll,
  onUpdate,
  onToggle,
  onRemove,
}: {
  workspacePath?: string;
  workspaceIdentity?: string;
  remoteSessionId?: string;
  view?: PluginView;
  onSelect: (view: PluginView) => void;
  item?: NonNullable<ReturnType<typeof useNavPrimarySlot>>["items"][number];
  onOpen?: () => void;
  pkg: PiInstalledPackage;
  settingsPages: ReturnType<typeof useExtensionSettings>;
  local: boolean;
  zh: boolean;
  isBusy: boolean;
  hasUpdate: boolean;
  updatingAll: boolean;
  onToggle: (pkg: PiInstalledPackage, enabled: boolean) => Promise<void>;
  onUpdate: (source: string) => Promise<void>;
  onRemove: (source: string, scope: PiPackageScope) => Promise<void>;
}) {
  const [retrying, setRetrying] = useState(false);
  const service = useExtensionsService();
  const { info, failure } = useExtensionSlotsState(service, ({ table, snapshot }) => {
    const info =
      local && pkg.scope === "user"
        ? table?.desktopPackages?.find((p) => p.source === pkg.source)
        : undefined;
    const run = info?.enabled
      ? snapshot?.extensions.find((e) => e.pluginId === info.pluginId)
      : undefined;
    return { info, failure: run?.state === "failed" ? run : undefined };
  });
  const openSettingsTab = useTabStore((state) => state.openSettingsTab);
  const page = settingsPages.find((item) => item.pluginId === info?.pluginId);
  const openPage = page
    ? () => {
        setPendingSettingsSectionIntent("plugin", { extensionId: page.id });
        openSettingsTab();
      }
    : undefined;
  const settings = openPage ?? (info?.settings?.length ? () => onSelect("settings") : undefined);
  const Icon = resolveExtensionIcon(item?.icon ?? page?.icon);
  const title = pkg.displayName || item?.label || pkg.name;
  const disabled = isBusy || updatingAll;
  const problem = info?.problem;
  let status = pkg.description;
  if (info?.enabled && info.servers?.some((s) => s.conflict))
    status = zh
      ? "同名 MCP 服务已存在，已保留原配置。"
      : "An existing MCP server with the same name was kept.";
  if (problem === "changed")
    status = zh ? "插件已变更，需重新授权。" : "Plugin changed. Review permissions.";
  if (problem === "invalid") status = zh ? "插件清单或入口无效。" : "Invalid manifest or entry.";
  if (problem === "incompatible")
    status = zh ? "插件与当前桌面版本不兼容。" : "Incompatible desktop version.";
  if (problem === "dependencies") {
    const missing = info?.dependencies
      ?.filter((d) => !d.ok)
      .map((d) => d.name)
      .join(", ");
    status = [zh ? "依赖缺失或版本不符" : "Missing or incompatible dependencies", missing]
      .filter(Boolean)
      .join(" · ");
  }
  if (failure) status = failure.reason || (zh ? "插件运行失败" : "Plugin failed");
  async function retry() {
    if (!service || !info || retrying) return;
    setRetrying(true);
    try {
      await service.retryDesktopPackage({ pluginId: info.pluginId, fingerprint: info.fingerprint });
    } catch {
      toast(zh ? "重试失败，请查看扩展日志。" : "Retry failed. Check extension logs.", {
        variant: "warning",
      });
    } finally {
      setRetrying(false);
    }
  }
  return (
    <div data-testid="installed-package">
      <div
        className={
          view
            ? "flex flex-wrap items-center gap-3 py-3"
            : "group/plugin relative flex items-center gap-3 px-workbench py-3 hover:bg-surface-hover"
        }
      >
        {!view && (
          <button
            type="button"
            data-testid="plugin-details"
            aria-label={title}
            onClick={() => onSelect("details")}
            className="absolute inset-0 cursor-pointer rounded-workbench focus-visible:outline-2 focus-visible:outline-input-border-focused"
          />
        )}
        <Icon
          className={
            view
              ? "size-10 shrink-0 rounded-xl border border-card-border bg-card p-2 shadow-sm"
              : "size-5 shrink-0 text-foreground-subtle"
          }
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2">
            {view ? (
              <h1 className="break-all text-ui-settings-title font-semibold">{title}</h1>
            ) : (
              <span className="truncate font-medium text-ui-base" title={title}>
                {title}
              </span>
            )}
            {pkg.scope === "project" && (
              <span className="rounded-full bg-surface px-2 py-0.5 text-ui-xs text-foreground-subtle">
                {zh ? "项目" : "Project"}
              </span>
            )}
          </div>
          {status && (!view || status !== pkg.description) && (
            <p className="line-clamp-2 text-ui-sm text-foreground-subtle" title={status}>
              {status}
            </p>
          )}
        </div>
        <div className="relative flex items-center gap-2">
          {view === "details" && onOpen && (
            <Button size="sm" data-testid="plugin-open" onClick={onOpen}>
              {zh ? "打开" : "Open"}
            </Button>
          )}
          {failure && (
            <Button
              data-testid="plugin-retry"
              size="sm"
              variant="outline"
              disabled={disabled || retrying}
              onClick={retry}
            >
              {zh ? "重试" : "Retry"}
            </Button>
          )}
          <PluginMenu
            title={title}
            disabled={disabled}
            onSettings={settings}
            onUpdate={hasUpdate ? () => void onUpdate(pkg.source) : undefined}
            onRemove={() => void onRemove(pkg.source, pkg.scope)}
          />
          {info && problem !== "invalid" && problem !== "incompatible" ? (
            <DesktopPackageAction pkg={info} name={title} disabled={disabled} />
          ) : (
            <Switch
              aria-label={title}
              checked={pkg.enabled}
              disabled={disabled}
              onCheckedChange={(next) => void onToggle(pkg, next)}
            />
          )}
        </div>
      </div>
      {view === "settings" && info && service && (
        <PluginSettings key={info.fingerprint} service={service} info={info} zh={zh} />
      )}
      {view === "details" && (
        <div className="space-y-4 text-ui-base">
          {pkg.description && (
            <p className="break-words leading-relaxed text-foreground-subtle">{pkg.description}</p>
          )}
          <p className="text-ui-sm text-foreground-subtle">
            {[pkg.author, pkg.version && "v" + pkg.version].filter(Boolean).join(" · ")}
          </p>
          <PluginCapabilities
            pkg={pkg}
            workspacePath={workspacePath}
            workspaceIdentity={workspaceIdentity}
            remoteSessionId={remoteSessionId}
          />
        </div>
      )}
    </div>
  );
}
