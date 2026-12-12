import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpCircle,
  Check,
  Download,
  ExternalLink,
  FolderGit2,
  Package,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  PiGalleryPackage,
  PiInstalledPackage,
  PiPackageScope,
  PiPackageUpdateInfo,
} from "@ling/services";
import type { DraftPluginUiOpenRequest } from "@/plugin-ui/contract.js";
import type { CreateTaskRequest } from "@/app-shell/types.js";
import { useServices } from "@/hooks/useServices.js";
import { usePlatform } from "@/hooks/usePlatform.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import Tabs, { TabsContent, TabsList, TabsTrigger } from "@/components/kokonutui/smooth-tab.js";
import { Button } from "@/components/ui/button.js";
import { Input } from "@/components/ui/input.js";
import { Spinner } from "@/components/ui/spinner.js";
import { toast } from "@/components/ui/toast.js";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog.js";
import { SettingsBreadcrumbReporter } from "@/settings/SettingsHeaderBreadcrumb.js";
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
  embedded?: boolean;
  paneId?: string;
  onOpenDraftUi?: (request: DraftPluginUiOpenRequest) => void;
  onBack?: () => void;
}

type StoreTab = "explore" | "installed";

function matchInstalled(
  installed: readonly PiInstalledPackage[],
  source: string,
  name: string,
): PiInstalledPackage | undefined {
  return installed.find(
    (item) =>
      item.source === source ||
      item.source === `npm:${name}` ||
      item.name.toLowerCase() === name.toLowerCase(),
  );
}

export function PluginStorePage({ workspacePath, embedded = false, onBack }: PluginStorePageProps) {
  const { piPackagesService } = useServices();
  const platform = usePlatform();
  const { locale } = useLingIntl();
  const zh = locale.startsWith("zh");

  const [tab, setTab] = useState<StoreTab>("explore");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [gallery, setGallery] = useState<PiGalleryPackage[]>([]);
  const [galleryTotal, setGalleryTotal] = useState(0);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [galleryError, setGalleryError] = useState<string | null>(null);

  const [installed, setInstalled] = useState<PiInstalledPackage[]>([]);
  const [projectTrusted, setProjectTrusted] = useState(false);
  const [installedLoading, setInstalledLoading] = useState(false);
  const [updates, setUpdates] = useState<PiPackageUpdateInfo[]>([]);
  const [busySource, setBusySource] = useState<string | null>(null);
  const [updatingAll, setUpdatingAll] = useState(false);

  const [selectedPackage, setSelectedPackage] = useState<PiGalleryPackage | null>(null);
  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const [manualSource, setManualSource] = useState("");
  const [installScope, setInstallScope] = useState<PiPackageScope>("user");

  const searchSeqRef = useRef(0);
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

  const loadGallery = useCallback(
    async (searchText: string) => {
      if (!piPackagesService) return;
      const seq = ++searchSeqRef.current;
      setGalleryLoading(true);
      setGalleryError(null);
      try {
        const result = await piPackagesService.searchGallery({ query: searchText, size: 40 });
        if (seq !== searchSeqRef.current) return;
        setGallery(result.packages);
        setGalleryTotal(result.total);
      } catch (error) {
        if (seq !== searchSeqRef.current) return;
        setGalleryError(error instanceof Error ? error.message : String(error));
      } finally {
        if (seq === searchSeqRef.current) {
          setGalleryLoading(false);
        }
      }
    },
    [piPackagesService],
  );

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

  useEffect(() => {
    void loadGallery(debouncedQuery);
  }, [debouncedQuery, loadGallery]);

  const handleInstall = useCallback(
    async (source: string, scope: PiPackageScope) => {
      if (!piPackagesService) return;
      const trimmed = source.trim();
      if (!trimmed) return;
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
              ? `已安装 ${trimmed}（将在下一轮本地 Pi 会话生效）`
              : `Installed ${trimmed} (active on next local Pi turn)`,
          );
          setManualDialogOpen(false);
          setManualSource("");
        } else {
          toast(result.error ?? (zh ? "安装失败" : "Install failed"), { variant: "warning" });
        }
      } finally {
        setBusySource(null);
      }
    },
    [normalizedWorkspace, piPackagesService, zh],
  );

  const handleRemove = useCallback(
    async (source: string, scope: PiPackageScope) => {
      if (!piPackagesService) return;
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
          toast(zh ? `已卸载 ${source}` : `Removed ${source}`);
        } else {
          toast(result.error ?? (zh ? "卸载失败" : "Remove failed"), { variant: "warning" });
        }
      } finally {
        setBusySource(null);
      }
    },
    [normalizedWorkspace, piPackagesService, zh],
  );

  const handleUpdate = useCallback(
    async (source?: string) => {
      if (!piPackagesService) return;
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
          toast(zh ? "Pi 包已更新" : "Pi packages updated");
          void refreshUpdates();
        } else {
          toast(result.error ?? (zh ? "更新失败" : "Update failed"), { variant: "warning" });
        }
      } finally {
        setBusySource(null);
        setUpdatingAll(false);
      }
    },
    [normalizedWorkspace, piPackagesService, refreshUpdates, zh],
  );

  const updateSet = useMemo(() => new Set(updates.map((u) => u.source)), [updates]);

  const filteredInstalled = useMemo(() => {
    const q = debouncedQuery.toLowerCase();
    if (!q) return installed;
    return installed.filter(
      (pkg) =>
        pkg.name.toLowerCase().includes(q) ||
        pkg.source.toLowerCase().includes(q) ||
        (pkg.description?.toLowerCase().includes(q) ?? false),
    );
  }, [debouncedQuery, installed]);

  const openExternal = useCallback(
    (url?: string) => {
      if (!url) return;
      void platform.openExternal(url);
    },
    [platform],
  );

  if (!piPackagesService) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-ui-base text-foreground-subtle">
        {zh
          ? "当前连接不支持 Pi 插件市场。"
          : "Pi Package marketplace is unavailable on this connection."}
      </div>
    );
  }

  return (
    <div className={cn("flex h-full min-h-0 flex-col bg-background", embedded ? "p-4" : "p-6")}>
      <SettingsBreadcrumbReporter
        items={[
          {
            label: zh ? "Pi 插件市场" : "Pi Packages",
            onSelect: selectedPackage ? () => setSelectedPackage(null) : undefined,
          },
          ...(selectedPackage ? [{ label: selectedPackage.name }] : []),
        ]}
      />

      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {selectedPackage ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelectedPackage(null)}
            >
              <ArrowLeft className="size-4" />
              {zh ? "返回市场" : "Back"}
            </Button>
          ) : onBack ? (
            <Button type="button" variant="ghost" size="sm" onClick={onBack}>
              <ArrowLeft className="size-4" />
            </Button>
          ) : null}
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-brand" />
              <h1 className="text-ui-settings-title font-semibold tracking-tight text-foreground">
                {zh ? "Pi 插件市场" : "Pi Package Gallery"}
              </h1>
              <span className="rounded-full bg-surface px-2 py-0.5 text-ui-xs text-foreground-subtle ring-1 ring-border/70">
                pi.dev/packages
              </span>
            </div>
            <p className="mt-0.5 text-ui-sm text-foreground-subtle">
              {zh
                ? "直接浏览并安装 Pi 官方生态包（Extensions、Skills、Prompts、Themes），安装后立即在本地 Pi 会话生效。"
                : "Discover and install Pi packages (extensions, skills, prompts, themes) directly into ~/.pi/agent or .pi."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openExternal("https://pi.dev/packages")}
          >
            <ExternalLink className="size-3.5" />
            {zh ? "官网市场" : "Gallery"}
          </Button>
          {updates.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={updatingAll}
              onClick={() => void handleUpdate()}
            >
              {updatingAll ? (
                <Spinner className="size-3.5" />
              ) : (
                <ArrowUpCircle className="size-3.5" />
              )}
              {zh ? `更新全部 (${updates.length})` : `Update all (${updates.length})`}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void loadInstalled();
              void loadGallery(debouncedQuery);
              void refreshUpdates();
            }}
          >
            <RefreshCw
              className={cn("size-3.5", (galleryLoading || installedLoading) && "animate-spin")}
            />
            {zh ? "刷新" : "Refresh"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => setManualDialogOpen(true)}
          >
            <Plus className="size-3.5" />
            {zh ? "手动安装" : "Install Source"}
          </Button>
        </div>
      </div>

      {selectedPackage ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl space-y-4 rounded-workbench border border-card-border bg-card p-workbench sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Package className="size-5 text-brand" />
                  <h2 className="break-all text-ui-lg font-semibold text-foreground">
                    {selectedPackage.name}
                  </h2>
                  <span className="rounded-full bg-surface px-2 py-0.5 font-mono text-ui-xs text-foreground-subtle">
                    v{selectedPackage.version}
                  </span>
                </div>
                {selectedPackage.author ? (
                  <p className="text-ui-sm text-foreground-subtle">
                    {zh ? `作者：${selectedPackage.author}` : `By ${selectedPackage.author}`}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(() => {
                  const found = matchInstalled(
                    installed,
                    selectedPackage.source,
                    selectedPackage.name,
                  );
                  if (found) {
                    return (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busySource === found.source}
                        onClick={() => void handleRemove(found.source, found.scope)}
                      >
                        {busySource === found.source ? (
                          <Spinner className="size-3.5" />
                        ) : (
                          <Trash2 className="size-3.5" />
                        )}
                        {zh ? "卸载" : "Uninstall"}
                      </Button>
                    );
                  }
                  return (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        disabled={busySource === selectedPackage.source}
                        onClick={() => void handleInstall(selectedPackage.source, "user")}
                      >
                        {busySource === selectedPackage.source ? (
                          <Spinner className="size-3.5" />
                        ) : (
                          <Download className="size-3.5" />
                        )}
                        {zh ? "安装到个人" : "Install (User)"}
                      </Button>
                      {normalizedWorkspace ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busySource === selectedPackage.source}
                          onClick={() => void handleInstall(selectedPackage.source, "project")}
                        >
                          {zh ? "安装到当前项目" : "Install (Project)"}
                        </Button>
                      ) : null}
                    </>
                  );
                })()}
              </div>
            </div>

            <p className="text-ui-base leading-relaxed text-foreground">
              {selectedPackage.description || (zh ? "暂无描述" : "No description provided.")}
            </p>

            <div className="overflow-x-auto rounded-lg border border-border/70 bg-surface/60 px-3.5 py-2.5 font-mono text-ui-sm text-foreground">
              pi install {selectedPackage.source}
            </div>

            {selectedPackage.keywords.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedPackage.keywords.map((kw) => (
                  <span
                    key={kw}
                    className="rounded-full bg-surface px-2.5 py-0.5 text-ui-xs text-foreground-subtle ring-1 ring-border/70"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 pt-2 text-ui-sm">
              {selectedPackage.npmUrl ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => openExternal(selectedPackage.npmUrl)}
                >
                  <ExternalLink className="size-3.5" />
                  npm
                </Button>
              ) : null}
              {selectedPackage.repository ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => openExternal(selectedPackage.repository)}
                >
                  <FolderGit2 className="size-3.5" />
                  Repository
                </Button>
              ) : null}
              {selectedPackage.homepage ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => openExternal(selectedPackage.homepage)}
                >
                  <ExternalLink className="size-3.5" />
                  Homepage
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value === "installed" ? "installed" : "explore")}
          className="min-h-0 flex-1 flex-col"
        >
          {/* Tabs & Search */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <TabsList aria-label={zh ? "Pi 插件市场" : "Pi Packages"}>
              <TabsTrigger
                value="explore"
                data-testid="pi-store-explore"
                className="px-3 text-ui-sm"
              >
                {zh ? `探索市场 (${galleryTotal})` : `Explore (${galleryTotal})`}
              </TabsTrigger>
              <TabsTrigger
                value="installed"
                data-testid="pi-store-installed"
                className="px-3 text-ui-sm"
              >
                {zh ? `已安装 (${installed.length})` : `Installed (${installed.length})`}
              </TabsTrigger>
            </TabsList>
            <div className="relative min-w-0 flex-[1_1_14rem] max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground-subtle" />
              <Input
                data-testid="pi-store-query"
                aria-label={zh ? "搜索 Pi 包" : "Search Pi packages"}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  zh ? "搜索 Pi 扩展、Skills、主题..." : "Search Pi extensions, skills, themes..."
                }
                className="pl-9"
              />
            </div>
          </div>

          {/* Content */}
          <TabsContent value="explore" className="min-h-0 overflow-y-auto pr-1">
            {galleryLoading && gallery.length === 0 ? (
              <div className="flex h-48 items-center justify-center gap-2 text-ui-sm text-foreground-subtle">
                <Spinner className="size-4" />
                {zh ? "正在从 npm 加载 Pi 包市场..." : "Loading Pi packages from npm..."}
              </div>
            ) : galleryError ? (
              <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-ui-sm text-destructive">
                {zh
                  ? `加载 Pi 市场失败：${galleryError}`
                  : `Failed to load Pi gallery: ${galleryError}`}
              </div>
            ) : gallery.length === 0 ? (
              <div className="flex h-48 items-center justify-center text-ui-sm text-foreground-subtle">
                {zh ? "未找到匹配的 Pi 包" : "No matching Pi packages found"}
              </div>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-3">
                {gallery.map((pkg) => {
                  const existing = matchInstalled(installed, pkg.source, pkg.name);
                  const isBusy = busySource === pkg.source || busySource === existing?.source;
                  return (
                    // 安装键事件曾冒泡给整张卡片。详情和安装使用独立焦点目标，避免回车同时打开详情。
                    <article
                      key={pkg.name}
                      className="relative flex min-w-0 flex-col justify-between gap-3 rounded-workbench border border-card-border bg-card p-workbench transition-colors duration-150 hover:border-border-hover motion-reduce:transition-none"
                    >
                      <button
                        type="button"
                        data-testid="pi-store-details"
                        aria-label={pkg.name}
                        onClick={() => setSelectedPackage(pkg)}
                        className="absolute inset-0 cursor-pointer rounded-[inherit] focus-visible:outline-2 focus-visible:outline-input-border-focused"
                      />
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="truncate font-medium text-ui-base text-foreground">
                            {pkg.name}
                          </span>
                          <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 font-mono text-ui-xs text-foreground-subtle">
                            v{pkg.version}
                          </span>
                        </div>
                        <p className="line-clamp-2 text-ui-sm text-foreground-subtle">
                          {pkg.description || (zh ? "暂无描述" : "No description")}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="truncate text-ui-xs text-foreground-subtlest">
                          {pkg.author ?? "pi-package"}
                        </span>
                        <div>
                          {existing ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-ui-xs font-medium text-emerald-600 in-[.dark]:text-emerald-400">
                              <Check className="size-3" />
                              {zh ? "已安装" : "Installed"}
                            </span>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              data-testid="pi-store-install"
                              className="relative"
                              disabled={isBusy}
                              onClick={() => void handleInstall(pkg.source, "user")}
                            >
                              {isBusy ? (
                                <Spinner className="size-3.5" />
                              ) : (
                                <Download className="size-3.5" />
                              )}
                              {zh ? "安装" : "Install"}
                            </Button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </TabsContent>
          <TabsContent value="installed" className="min-h-0 overflow-y-auto pr-1">
            <div className="space-y-3">
              {normalizedWorkspace && !projectTrusted ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-2.5 text-ui-sm text-foreground-subtle">
                  {zh
                    ? "当前项目尚未获得 Pi 信任，项目级 `.pi/settings.json` 中的包仅在信任项目后生效。"
                    : "Project is not yet trusted in Pi; project-scoped packages in .pi/settings.json load after trusting the workspace."}
                </div>
              ) : null}

              {filteredInstalled.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center gap-3 text-ui-sm text-foreground-subtle">
                  <Package className="size-8 opacity-40" />
                  <p>{zh ? "尚未安装任何 Pi 包" : "No Pi packages installed yet"}</p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setTab("explore")}
                  >
                    {zh ? "去探索 Pi 市场" : "Browse Pi Gallery"}
                  </Button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredInstalled.map((pkg) => {
                    const isBusy = busySource === pkg.source;
                    const hasUpdate = updateSet.has(pkg.source);
                    return (
                      <div
                        key={`${pkg.scope}:${pkg.source}`}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-workbench border border-card-border bg-card px-workbench py-3"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-ui-base text-foreground">
                              {pkg.name}
                            </span>
                            {pkg.version ? (
                              <span className="rounded-full bg-surface px-2 py-0.5 font-mono text-ui-xs text-foreground-subtle">
                                v{pkg.version}
                              </span>
                            ) : null}
                            <span className="rounded-full bg-surface px-2 py-0.5 text-ui-xs text-foreground-subtle ring-1 ring-border/70">
                              {pkg.scope === "project"
                                ? zh
                                  ? "项目 (.pi)"
                                  : "Project"
                                : zh
                                  ? "个人 (~/.pi)"
                                  : "User"}
                            </span>
                          </div>
                          <p className="truncate font-mono text-ui-xs text-foreground-subtlest">
                            {pkg.source}
                          </p>
                          {pkg.description ? (
                            <p className="line-clamp-1 text-ui-sm text-foreground-subtle">
                              {pkg.description}
                            </p>
                          ) : null}
                          {pkg.resources ? (
                            <div className="flex flex-wrap gap-1.5 pt-0.5 text-ui-xs text-foreground-subtle">
                              {pkg.resources.extensions > 0 ? (
                                <span>{pkg.resources.extensions} extensions</span>
                              ) : null}
                              {pkg.resources.skills > 0 ? (
                                <span>{pkg.resources.skills} skills</span>
                              ) : null}
                              {pkg.resources.prompts > 0 ? (
                                <span>{pkg.resources.prompts} prompts</span>
                              ) : null}
                              {pkg.resources.themes > 0 ? (
                                <span>{pkg.resources.themes} themes</span>
                              ) : null}
                            </div>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-2">
                          {hasUpdate ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => void handleUpdate(pkg.source)}
                            >
                              {isBusy ? (
                                <Spinner className="size-3.5" />
                              ) : (
                                <ArrowUpCircle className="size-3.5" />
                              )}
                              {zh ? "更新" : "Update"}
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => void handleRemove(pkg.source, pkg.scope)}
                          >
                            {isBusy ? (
                              <Spinner className="size-3.5" />
                            ) : (
                              <Trash2 className="size-3.5" />
                            )}
                            {zh ? "卸载" : "Remove"}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>
      )}

      {/* Manual Install Dialog */}
      <Dialog open={manualDialogOpen} onOpenChange={setManualDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{zh ? "安装 Pi 包源" : "Install Pi Package Source"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <label className="text-ui-sm font-medium text-foreground">
                {zh ? "包源地址（npm / git / 本地路径）" : "Source (npm / git / local path)"}
              </label>
              <Input
                value={manualSource}
                onChange={(e) => setManualSource(e.target.value)}
                placeholder="npm:@example/pi-tools  or  git:github.com/user/repo"
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-ui-sm font-medium text-foreground">
                {zh ? "安装范围" : "Scope"}
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={installScope === "user" ? "default" : "outline"}
                  onClick={() => setInstallScope("user")}
                >
                  {zh ? "个人 (~/.pi/agent)" : "User (~/.pi/agent)"}
                </Button>
                {normalizedWorkspace ? (
                  <Button
                    type="button"
                    size="sm"
                    variant={installScope === "project" ? "default" : "outline"}
                    onClick={() => setInstallScope("project")}
                  >
                    {zh ? "当前项目 (.pi)" : "Project (.pi)"}
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setManualDialogOpen(false)}
              >
                {zh ? "取消" : "Cancel"}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!manualSource.trim() || busySource !== null}
                onClick={() => void handleInstall(manualSource, installScope)}
              >
                {busySource ? <Spinner className="size-3.5" /> : <Download className="size-3.5" />}
                {zh ? "安装" : "Install"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
