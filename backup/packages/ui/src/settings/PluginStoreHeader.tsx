import { ArrowLeft, ListFilter, RotateCcw } from "lucide-react";
import { TabsList, TabsTrigger } from "@/components/kokonutui/smooth-tab.js";
import { cn } from "@/components/lib/utils.js";
import { Button } from "@/components/ui/button.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import type { GalleryFilters } from "@/hooks/usePluginGallery.js";
import { SettingsSearchInput } from "./SettingsSearchInput.js";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu.js";

export function PluginStoreHeader({
  market,
  filters,
  onFilters,
  query,
  onSearch,
  statusFilter,
  onStatusFilter,
  onBack,
}: {
  market: boolean;
  filters: GalleryFilters;
  onFilters: (value: GalleryFilters) => void;
  query: string;
  onSearch: (value: string) => void;
  statusFilter: string;
  onStatusFilter: (value: string) => void;
  onBack?: () => void;
}) {
  const { intl } = useLingIntl();
  const searchLabel = intl.formatMessage({ id: "settings.plugin.plugins.searchPlaceholder" });
  const pageTitle = intl.formatMessage({ id: "settings.plugins.title" });
  const filterLabel = intl.formatMessage({ id: "settings.plugins.filter" });
  const filtered = market
    ? (filters.type ?? "all") !== "all" || (filters.sort ?? "downloads") !== "downloads"
    : statusFilter !== "all";
  const tabClass =
    "flex-none px-2.5 font-normal data-active:bg-foreground/[0.065] data-active:shadow-none dark:data-active:bg-foreground/10";
  return (
    <>
      <div
        data-testid="plugin-marketplace-header"
        className="flex flex-wrap items-center justify-between gap-2 pl-3"
      >
        <div className="flex min-w-0 items-center gap-2">
          {onBack && (
            <Button type="button" variant="ghost" size="sm" onClick={onBack}>
              <ArrowLeft className="size-4" />
            </Button>
          )}
          <h1 className="text-ui-settings-title font-semibold tracking-tight text-foreground">
            {pageTitle}
          </h1>
        </div>
        <TabsList
          aria-label={pageTitle}
          className="border border-border bg-foreground/[0.015] p-0.5"
        >
          <TabsTrigger value="explore" data-testid="pi-store-explore" className={tabClass}>
            {intl.formatMessage({ id: "settings.plugins.tab.marketplace" })}
          </TabsTrigger>
          <TabsTrigger value="installed" data-testid="pi-store-installed" className={tabClass}>
            {intl.formatMessage({ id: "settings.plugins.tab.installed" })}
          </TabsTrigger>
        </TabsList>
      </div>
      <div className="flex items-center gap-2">
        <SettingsSearchInput
          data-testid="pi-store-query"
          aria-label={searchLabel}
          value={query}
          onChange={(e) => onSearch(e.target.value)}
          placeholder={searchLabel}
          containerClassName="min-w-0 flex-1"
          className="h-8 rounded-full border-border"
        />
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon-lg"
              data-testid="pi-store-filter"
              aria-label={filterLabel}
              title={filterLabel}
              className={cn(
                "bg-foreground/[0.04] shadow-none",
                filtered && "border-foreground/30 bg-foreground/10",
              )}
            >
              <ListFilter className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          {/* 退出动画期间旧菜单仍会拦截再次点击，和插件行菜单一样在关闭时立即卸载。 */}
          <DropdownMenuContent
            align="end"
            sideOffset={6}
            className="w-44 data-[state=closed]:animate-none!"
          >
            {market ? (
              <>
                <DropdownMenuLabel className="text-ui-sm">
                  {intl.formatMessage({ id: "settings.plugins.gallery.type" })}
                </DropdownMenuLabel>
                <DropdownMenuRadioGroup value={filters.type ?? "all"}>
                  {(["all", "extension", "skill", "theme", "prompt"] as const).map((type) => (
                    <DropdownMenuRadioItem
                      key={type}
                      value={type}
                      data-testid={`pi-filter-${type}`}
                      onSelect={(event) => {
                        event.preventDefault();
                        onFilters({ ...filters, type });
                      }}
                    >
                      {intl.formatMessage({ id: `settings.plugins.gallery.${type}` })}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-ui-sm">
                  {intl.formatMessage({ id: "settings.plugins.gallery.sort" })}
                </DropdownMenuLabel>
                <DropdownMenuRadioGroup value={filters.sort ?? "downloads"}>
                  {(["downloads", "recent", "name"] as const).map((sort) => (
                    <DropdownMenuRadioItem
                      key={sort}
                      value={sort}
                      data-testid={`pi-filter-${sort}`}
                      onSelect={(event) => {
                        event.preventDefault();
                        onFilters({ ...filters, sort });
                      }}
                    >
                      {intl.formatMessage({ id: `settings.plugins.gallery.${sort}` })}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  disabled={!filtered}
                  data-testid="pi-filter-reset"
                  onSelect={() => onFilters({})}
                >
                  <RotateCcw className="size-3.5" />
                  {intl.formatMessage({ id: "settings.plugins.gallery.reset" })}
                </DropdownMenuItem>
              </>
            ) : (
              <DropdownMenuRadioGroup value={statusFilter} onValueChange={onStatusFilter}>
                <DropdownMenuRadioItem value="all">
                  {intl.formatMessage({ id: "settings.resourceFilter.all" })}
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="yes">
                  {intl.formatMessage({ id: "settings.plugins.detail.enabled" })}
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="no">
                  {intl.formatMessage({ id: "settings.plugins.detail.disabled" })}
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  );
}
