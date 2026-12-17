import { InstalledPackageRow, type PluginView } from "./InstalledPackageRow.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpCircle,
  Check,
  Package,
  Plus,
  RefreshCw,
  Search,
  Puzzle,
} from "lucide-react";
import type {
  PiGalleryPackage,
  PiInstalledPackage,
  PiPackageScope,
  PiPackageUpdateInfo,
} from "@ling/services";
import type { DraftPluginUiOpenRequest } from "@/plugin-ui/contract.js";
import type { CreateTaskRequest } from "@/app-shell/types.js";
import {
  BuiltinPluginRow,
  useInstalledBuiltinPlugins,
} from "@/extension-slots/builtins/BuiltinPluginRow.js";
import { useConfirmDialogStore } from "@/store/confirmDialogStore.js";
import {
  useDesktopPackageApproval,
  useExtensionSettings,
  useNavPrimarySlot,
  useExtensionsService,
  useExtensionSlotsState,
} from "@/extension-slots/index.js";
import { useOptionalBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { usePluginGallery, type GalleryFilters } from "@/hooks/usePluginGallery.js";
import { useServices } from "@/hooks/useServices.js";
import { PluginDocumentation } from "./PluginDocumentation.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import Tabs, { TabsContent } from "@/components/kokonutui/smooth-tab.js";
import { Button } from "@/components/ui/button.js";
import { Input } from "@/components/ui/input.js";
import { PluginStoreHeader } from "./PluginStoreHeader.js";
import { Spinner } from "@/components/ui/spinner.js";
import { toast } from "@/components/ui/toast.js";
import { InstallPackageDialog, usePackageTrust } from "./InstallPackageDialog.js";
import { cn } from "@/components/lib/utils.js";

export interface PluginStorePageProps {
  isDesktop?: boolean;
  isMacDesktop?: boolean;
  isWindowsDesktop?: boolean;
  isWebRemoteControl?: boolean;
  workspacePath?: string | null;
  workspaceIdentity?: string;
  onCreateTask?: (request?: CreateTaskRequest) => void;
  sessionId?: string | null;
  remoteSessionId?: string | null;
  initialPackage?: PiInstalledPackage;
  embedded?: boolean;
  paneId?: string;
  onOpenDraftUi?: (request: DraftPluginUiOpenRequest) => void;
  onShowChat?: () => void;
  onBack?: () => void;
}

type StoreTab = "explore" | "installed";

type Selection =
  | PiGalleryPackage
  | { scope: PiPackageScope; source: string; view: PluginView }
  | { builtinId: string };

export function PluginStorePage({
  workspacePath,
  initialPackage,
  embedded = false,
  onBack,
  onShowChat,
  sessionId,
  workspaceIdentity,
  remoteSessionId,
  onOpenDraftUi,
}: PluginStorePageProps) {
  const nav = useNavPrimarySlot({
    workspacePath: workspacePath ?? "",
    workspaceIdentity,
    workspaceRemoteSessionId: remoteSessionId ?? undefined,
    sessionId: sessionId ?? null,
    onOpenDraftUi,
    onShowChat,
  });
  const { piPackagesService } = useServices();
  const localPackages = useOptionalBaseWorkspaceServices()?.piPackagesService;
  const local = piPackagesService === localPackages;
  const { intl, locale } = useLingIntl();
  const zh = locale.startsWith("zh");
  const installedTitle = zh ? "已安装插件" : "Installed plugins";

  const confirm = useConfirmDialogStore((s) => s.requestConfirmation);
  const extensions = useExtensionsService();
  const { desktopPackages, mcpError } = useExtensionSlotsState(extensions, ({ table }) => ({
    desktopPackages: table?.desktopPackages,
    mcpError: table?.mcpError,
  }));
  const approve = useDesktopPackageApproval();
  const settingsPages = useExtensionSettings();
  const trust = usePackageTrust(zh);
  const [tab, setTab] = useState<StoreTab>("explore");
  const [statusFilter, setStatusFilter] = useState("all");
  const [filters, setFilters] = useState<GalleryFilters>({});
  function switchTab(next: StoreTab) {
    setTab(next);
    setStatusFilter("all");
    setFilters({});
  }
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const {
    result,
    loading: galleryLoading,
    error: galleryError,
    load,
  } = usePluginGallery(!embedded && tab === "explore", debouncedQuery, filters);
  const gallery = result?.packages ?? [];

  const [installed, setInstalled] = useState<PiInstalledPackage[]>(
    initialPackage ? [initialPackage] : [],
  );
  const [projectTrusted, setProjectTrusted] = useState(false);
  const [installedLoading, setInstalledLoading] = useState(false);
  const [updates, setUpdates] = useState<PiPackageUpdateInfo[]>([]);
  const [busySource, setBusySource] = useState<string | null>(null);
  const [updatingAll, setUpdatingAll] = useState(false);

  const [selection, select] = useState<Selection | null>(null);
  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const normalizedWorkspace = workspacePath?.trim() || undefined;

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 260);
    return () => window.clearTimeout(timer);
  }, [query]);

  const loadInstalled = useCallback(async () => {
    if (!piPackagesService) return;
    setInstalledLoading(true);
    try {
      const result = await piPackagesService.listInstalled({ workspacePath: normalizedWorkspace });
      setInstalled(result.packages);
      setProjectTrusted(result.projectTrusted);
    } catch (error) {
      toast(error instanceof Error ? error.message : String(error), { variant: "warning" });
    } finally {
      setInstalledLoading(false);
    }
  }, [normalizedWorkspace, piPackagesService]);

  const refreshUpdates = useCallback(async () => {
    if (!piPackagesService) return;
    try {
      const list = await piPackagesService.checkUpdates({ workspacePath: normalizedWorkspace });
      setUpdates(list);
    } catch {
      setUpdates([]);
    }
  }, [normalizedWorkspace, piPackagesService]);

  useEffect(() => {
    void loadInstalled();
    void refreshUpdates();
  }, [loadInstalled, refreshUpdates]);

  const handleInstall = useCallback(
    async (source: string, scope: PiPackageScope, origin: "manual" | "gallery" = "gallery") => {
      if (!piPackagesService) return;
      const trimmed = source.trim();
      if (!trimmed || (origin === "gallery" && !(await trust(trimmed)))) return;
      setBusySource(trimmed);
      try {
        const result = await piPackagesService.installPackage({
          source: trimmed,
          scope,
          workspacePath: normalizedWorkspace,
        });
        setInstalled(result.packages);
        setProjectTrusted(result.projectTrusted);
        if (result.success) {
          toast(
            zh
              ? `已安装 ${trimmed}（将在下一轮对话生效）`
              : `Installed ${trimmed} (active on next turn)`,
          );
          setManualDialogOpen(false);
          if (
            scope === "user" &&
            piPackagesService === localPackages &&
            extensions &&
            result.installedSource
          ) {
            try {
              const entry = (await extensions.refreshDesktopPackages()).find(
                (p) => p.source === result.installedSource,
              );
              if (!entry || !entry.packageEnabled || entry.enabled || entry.problem) return;
              if (!entry.servers?.length || (await approve(entry, trimmed))) {
                await extensions.setDesktopPackageEnabled({
                  pluginId: entry.pluginId,
                  fingerprint: entry.fingerprint,
                  enabled: true,
                });
              }
            } catch {
              toast(
                zh ? "已安装，桌面功能暂未启用。" : "Installed. Desktop features are inactive.",
                { variant: "warning" },
              );
            }
          }
        } else {
          toast(result.error ?? (zh ? "安装失败" : "Install failed"), { variant: "warning" });
        }
      } finally {
        setBusySource(null);
      }
    },
    [normalizedWorkspace, piPackagesService, zh, trust, localPackages, extensions, approve],
  );

  const handleToggle = async (pkg: PiInstalledPackage, enabled: boolean) => {
    if (!piPackagesService) return;
    setBusySource(pkg.source);
    try {
      await piPackagesService.setPackageEnabled({
        scope: pkg.scope,
        source: pkg.source,
        workspacePath: normalizedWorkspace,
        enabled,
      });
      await loadInstalled();
    } catch {
      toast(
        zh
          ? "无法切换插件，请检查插件配置。"
          : "Could not change plugin state. Check plugin settings.",
        { variant: "warning" },
      );
    } finally {
      setBusySource(null);
    }
  };

  const handleRemove = useCallback(
    async (source: string, scope: PiPackageScope) => {
      if (!piPackagesService) return;
      const desktop =
        scope === "user" && piPackagesService === localPackages
          ? desktopPackages?.find((p) => p.source === source)
          : undefined;
      let purge = false;
      if (
        !(await confirm({
          title: zh ? "卸载插件？" : "Remove plugin?",
          description: source,
          confirmVariant: "destructive",
          confirmLabel: zh ? "卸载" : "Remove",
          checkbox: desktop
            ? {
                label: zh
                  ? "同时删除桌面设置、密钥和插件数据"
                  : "Also delete desktop settings, secrets and plugin data",
                onCheckedChange: (checked) => {
                  purge = checked;
                },
              }
            : undefined,
        }))
      )
        return;
      setBusySource(source);
      try {
        const result = await piPackagesService.removePackage({
          source,
          scope,
          workspacePath: normalizedWorkspace,
        });
        setInstalled(result.packages);
        setProjectTrusted(result.projectTrusted);
        if (result.success) {
          if (initialPackage) onBack?.();
          else select(null);
          if (purge && desktop && extensions) {
            try {
              await extensions.clearPackageData(desktop.pluginId);
            } catch {
              toast(
                zh ? "已卸载，桌面数据未完全清除。" : "Removed, but some desktop data remains.",
                { variant: "warning" },
              );
              return;
            }
          }
          toast(zh ? `已卸载 ${source}` : `Removed ${source}`);
        } else {
          toast(result.error ?? (zh ? "卸载失败" : "Remove failed"), { variant: "warning" });
        }
      } finally {
        setBusySource(null);
      }
    },
    [
      normalizedWorkspace,
      piPackagesService,
      zh,
      confirm,
      extensions,
      desktopPackages,
      initialPackage,
      onBack,
      localPackages,
    ],
  );

  const handleUpdate = useCallback(
    async (source?: string) => {
      if (!piPackagesService) return;
      if (!(await trust(source ?? (zh ? "所有可更新的包" : "All available updates"), true))) return;
      if (source) setBusySource(source);
      else setUpdatingAll(true);
      try {
        const result = await piPackagesService.updatePackage({
          source,
          workspacePath: normalizedWorkspace,
        });
        setInstalled(result.packages);
        setProjectTrusted(result.projectTrusted);
        if (result.success) {
          toast(zh ? "插件已更新" : "Plugins updated");
          void refreshUpdates();
        } else {
          toast(result.error ?? (zh ? "更新失败" : "Update failed"), { variant: "warning" });
        }
      } finally {
        setBusySource(null);
        setUpdatingAll(false);
      }
    },
    [normalizedWorkspace, piPackagesService, refreshUpdates, zh, trust],
  );

  const updateSet = useMemo(() => new Set(updates.map((u) => u.source)), [updates]);

  const builtins = useInstalledBuiltinPlugins(piPackagesService === localPackages, debouncedQuery);
  const installedCount = installed.length + builtins.total;
  const navItem = useCallback(
    (pkg: PiInstalledPackage) => {
      if (!local || pkg.scope !== "user") return;
      const desktop = desktopPackages?.find((p) => p.source === pkg.source);
      return desktop && nav?.items.find((i) => i.pluginId === desktop.pluginId);
    },
    [desktopPackages, local, nav],
  );
  const filteredInstalled = useMemo(() => {
    const q = debouncedQuery.toLowerCase();
    if (!q) return installed;
    return installed.filter(
      (pkg) =>
        pkg.name.toLowerCase().includes(q) ||
        pkg.displayName?.toLowerCase().includes(q) ||
        navItem(pkg)?.label.toLowerCase().includes(q) ||
        pkg.source.toLowerCase().includes(q) ||
        (pkg.description?.toLowerCase().includes(q) ?? false),
    );
  }, [debouncedQuery, installed, navItem]);

  if (!piPackagesService) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-ui-base text-foreground-subtle">
        {zh ? "当前连接不支持插件管理。" : "Plugin management is unavailable on this connection."}
      </div>
    );
  }

  const searchLabel = zh ? "搜索已安装插件" : "Search installed plugins";
  const updateAll = updates.length > 0 && (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={updatingAll}
      onClick={() => void handleUpdate()}
    >
      {updatingAll ? <Spinner className="size-3.5" /> : <ArrowUpCircle className="size-3.5" />}
      {zh ? `更新全部 (${updates.length})` : `Update all (${updates.length})`}
    </Button>
  );
  const mcpAlert = local && mcpError && (
    <p role="alert">
      {zh ? "无法同步 MCP，请检查 mcp.json。" : "MCP sync failed. Check mcp.json."}
    </p>
  );
  const actions = embedded && (
    <div className="flex flex-wrap items-center gap-2">
      {updateAll}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          if (piPackagesService === localPackages)
            void extensions?.refreshDesktopPackages().catch(() =>
              toast(zh ? "桌面扩展刷新失败" : "Could not refresh desktop extensions", {
                variant: "warning",
              }),
            );
          void loadInstalled();
          void refreshUpdates();
        }}
      >
        <RefreshCw className={cn("size-3.5", installedLoading && "animate-spin")} />
        {zh ? "刷新" : "Refresh"}
      </Button>
      <Button type="button" variant="secondary" size="lg" onClick={() => setManualDialogOpen(true)}>
        <Plus className="size-3.5" />
        {zh ? "手动安装" : "Install Source"}
      </Button>
    </div>
  );
  const installDialog = manualDialogOpen && (
    <InstallPackageDialog
      zh={zh}
      normalizedWorkspace={normalizedWorkspace}
      busySource={busySource}
      handleInstall={(source, scope) => handleInstall(source, scope, "manual")}
      setManualDialogOpen={setManualDialogOpen}
    />
  );
  const renderInstalled = (pkg: PiInstalledPackage, view?: PluginView) => {
    const item = navItem(pkg);
    return (
      <InstalledPackageRow
        key={`${pkg.scope}:${pkg.source}`}
        pkg={pkg}
        workspacePath={normalizedWorkspace}
        workspaceIdentity={workspaceIdentity}
        remoteSessionId={remoteSessionId ?? undefined}
        view={view}
        item={item}
        onOpen={!embedded && nav && item && !item.hostStopped ? () => nav.open(item) : undefined}
        onSelect={(view) => select({ scope: pkg.scope, source: pkg.source, view })}
        local={local}
        zh={zh}
        settingsPages={settingsPages}
        isBusy={busySource === pkg.source || (pkg.scope === "project" && !projectTrusted)}
        hasUpdate={updateSet.has(pkg.source)}
        updatingAll={updatingAll}
        onUpdate={handleUpdate}
        onRemove={handleRemove}
        onToggle={handleToggle}
      />
    );
  };
  const matchInstalled = ({ source, name }: PiGalleryPackage) =>
    installed.find(
      (item) =>
        item.source === source ||
        item.source === `npm:${name}` ||
        item.name.toLowerCase() === name.toLowerCase(),
    );
  const selectedPackage = selection && "keywords" in selection ? selection : null;
  const selected = selection && "scope" in selection ? selection : initialPackage;
  const selectedInstalled = selectedPackage
    ? matchInstalled(selectedPackage)
    : installed.find((pkg) => pkg.source === selected?.source && pkg.scope === selected?.scope);
  const builtin =
    selection &&
    "builtinId" in selection &&
    builtins.rows.find((row) => row.plugin.pluginId === selection.builtinId);
  if (selectedPackage || selectedInstalled || builtin) {
    const view = selection && "view" in selection ? selection.view : "details";
    const pkg = selectedInstalled ?? selectedPackage;
    return (
      <div
        data-plugin-detail=""
        data-testid={embedded ? "installed-plugins" : undefined}
        className={cn("space-y-4", !embedded && "h-full overflow-y-auto p-6")}
      >
        <Button
          type="button"
          data-testid="plugin-back"
          variant="ghost"
          size="sm"
          onClick={() => {
            if (initialPackage && onBack && view === "details") onBack();
            else select(null);
          }}
        >
          <ArrowLeft className="size-4" />
          {initialPackage
            ? zh
              ? "返回"
              : "Back"
            : embedded || tab === "installed"
              ? installedTitle
              : intl.formatMessage({ id: "settings.plugins.tab.marketplace" })}
        </Button>
        {builtin ? (
          <BuiltinPluginRow {...builtin} />
        ) : selectedInstalled ? (
          renderInstalled(selectedInstalled, view)
        ) : (
          selectedPackage && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <Puzzle className="size-7 shrink-0" />
                <h1 className="min-w-0 flex-1 break-all text-ui-settings-title font-semibold">
                  {selectedPackage.name}
                </h1>
                <Button
                  size="sm"
                  disabled={busySource === selectedPackage.source}
                  onClick={() => void handleInstall(selectedPackage.source, "user")}
                >
                  {zh ? "安装" : "Install"}
                </Button>
              </div>
              <p className="break-words text-ui-base">
                {selectedPackage.description || (zh ? "暂无描述" : "No description")}
              </p>
              <p className="text-ui-sm text-foreground-subtle">
                {[selectedPackage.author, selectedPackage.version && "v" + selectedPackage.version]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          )
        )}
        {view === "details" && pkg && (
          <PluginDocumentation
            key={JSON.stringify([
              workspaceIdentity?.trim() || normalizedWorkspace,
              remoteSessionId,
              selectedInstalled?.scope,
              pkg.source,
              pkg.version,
              locale,
            ])}
            pkg={pkg}
            gallery={selectedPackage}
            workspacePath={normalizedWorkspace}
          />
        )}
      </div>
    );
  }
  const matchesFilter = (active: boolean) =>
    statusFilter === "all" || statusFilter === (active ? "yes" : "no");
  const visibleBuiltins = builtins.rows.filter((row) => matchesFilter(row.choice.enabled));
  const visibleInstalled =
    statusFilter === "all"
      ? filteredInstalled
      : filteredInstalled.filter((pkg) => {
          const desktop =
            local && pkg.scope === "user"
              ? desktopPackages?.find((item) => item.source === pkg.source)
              : undefined;
          return matchesFilter(desktop?.packageEnabled ?? pkg.enabled);
        });
  const installedList = (
    <div className="space-y-3">
      {!projectTrusted && visibleInstalled.some((p) => p.scope === "project") ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-2.5 text-ui-sm text-foreground-subtle">
          {zh ? "信任此项目后才能使用项目插件。" : "Trust this project to use project plugins."}
        </div>
      ) : null}

      {visibleInstalled.length === 0 && visibleBuiltins.length === 0 ? (
        <div className="flex h-48 flex-col items-center justify-center gap-3 text-ui-sm text-foreground-subtle">
          <Package className="size-8 opacity-40" />
          <p>
            {debouncedQuery || statusFilter !== "all"
              ? zh
                ? "没有匹配的插件"
                : "No matching plugins"
              : zh
                ? "暂无已安装插件"
                : "No installed plugins"}
          </p>
          {!embedded && (
            <Button type="button" size="sm" variant="outline" onClick={() => switchTab("explore")}>
              {intl.formatMessage({ id: "chat.plugins.browseMarketplace" })}
            </Button>
          )}
        </div>
      ) : (
        <>
          {visibleBuiltins.length > 0 && (
            <>
              <h2 className="text-ui-sm font-medium text-foreground-subtle">
                {intl.formatMessage({ id: "extensions.desktop.builtin" })}
              </h2>
              <div className="divide-y divide-card-border rounded-workbench border border-card-border bg-card">
                {visibleBuiltins.map((row) => (
                  <BuiltinPluginRow
                    key={row.plugin.pluginId}
                    {...row}
                    onDetails={() => select({ builtinId: row.plugin.pluginId })}
                  />
                ))}
              </div>
            </>
          )}
          {visibleInstalled.length > 0 && (
            <>
              {visibleBuiltins.length > 0 && (
                <h2 className="pt-2 text-ui-sm font-medium text-foreground-subtle">
                  {zh ? "我的插件" : "My plugins"}
                </h2>
              )}
              <div className="divide-y divide-card-border rounded-workbench border border-card-border bg-card">
                {visibleInstalled.map((pkg) => renderInstalled(pkg))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );

  if (embedded)
    return (
      <div data-testid="installed-plugins" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-ui-settings-title font-semibold text-foreground">
            {installedTitle}{" "}
            <span className="text-ui-sm font-normal text-foreground-subtle">
              ({installedCount})
            </span>
          </h1>
          {actions}
        </div>
        {mcpAlert}
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground-subtle" />
          <Input
            data-testid="pi-store-query"
            aria-label={searchLabel}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchLabel}
            className="pl-9"
          />
        </div>
        {installedList}
        {installDialog}
      </div>
    );

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => switchTab(value === "installed" ? "installed" : "explore")}
      className="h-full min-h-0 flex-col gap-4 bg-background px-1 py-2"
    >
      <PluginStoreHeader
        market={tab === "explore"}
        filters={filters}
        onFilters={setFilters}
        query={query}
        onSearch={setQuery}
        statusFilter={statusFilter}
        onStatusFilter={setStatusFilter}
        onBack={onBack}
      />
      {mcpAlert}

      {/* Content */}
      <TabsContent value="explore" className="min-h-0 overflow-y-auto pr-1">
        {result?.source === "npm" && (
          <p role="status" className="mb-2 px-3 text-ui-sm text-foreground-subtle">
            {intl.formatMessage({ id: "settings.plugins.gallery.limited" })}
          </p>
        )}
        {galleryLoading && !result ? (
          <div className="flex h-48 items-center justify-center">
            <Spinner className="size-4" />
          </div>
        ) : !result ? null : gallery.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-ui-sm text-foreground-subtle">
            {zh ? "未找到匹配的插件" : "No matching plugins found"}
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-3">
            {gallery.map((pkg) => {
              const existing = matchInstalled(pkg);
              const isBusy = busySource === pkg.source || busySource === existing?.source;
              return (
                // 安装键事件曾冒泡给整张卡片。详情和安装使用独立焦点目标，避免回车同时打开详情。
                <article
                  key={pkg.name}
                  className="relative flex min-w-0 items-center gap-3 rounded-workbench p-3 hover:bg-surface-hover"
                >
                  <button
                    type="button"
                    data-testid="pi-store-details"
                    aria-label={pkg.name}
                    onClick={() => select(pkg)}
                    className="absolute inset-0 cursor-pointer rounded-[inherit] focus-visible:outline-2 focus-visible:outline-input-border-focused"
                  />
                  <Puzzle className="size-5 shrink-0 text-foreground-subtle" aria-hidden="true" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate font-medium text-ui-base" title={pkg.name}>
                      {pkg.name}
                    </p>
                    <p className="line-clamp-2 text-ui-sm text-foreground-subtle">
                      {pkg.description || (zh ? "暂无描述" : "No description")}
                    </p>
                  </div>
                  {existing ? (
                    <Check
                      aria-label={zh ? "已安装" : "Installed"}
                      className="size-4 shrink-0 text-foreground-subtle"
                    />
                  ) : (
                    <Button
                      type="button"
                      size="icon-md"
                      variant="outline"
                      data-testid="pi-store-install"
                      aria-label={(zh ? "安装 " : "Install ") + pkg.name}
                      className="relative"
                      disabled={isBusy}
                      onClick={() => void handleInstall(pkg.source, "user")}
                    >
                      {isBusy ? <Spinner className="size-3.5" /> : <Plus className="size-4" />}
                    </Button>
                  )}
                </article>
              );
            })}
          </div>
        )}
        {(galleryError || result?.hasMore) && (
          <div className="flex items-center justify-center gap-2 py-3 text-ui-sm text-foreground-subtle">
            {galleryError && (
              <span role="alert">
                {intl.formatMessage({ id: "settings.plugins.gallery.error" })}
              </span>
            )}
            <Button
              variant="ghost"
              size="sm"
              disabled={galleryLoading}
              onClick={() => void load()}
              data-testid="pi-store-load-more"
            >
              {galleryLoading && <Spinner className="size-3.5" />}
              {intl.formatMessage({
                id: galleryError ? "common.retry" : "settings.plugins.gallery.more",
              })}
            </Button>
          </div>
        )}
      </TabsContent>
      <TabsContent value="installed" className="min-h-0 space-y-3 overflow-y-auto pr-1">
        {updateAll}
        {installedList}
      </TabsContent>
    </Tabs>
  );
}
