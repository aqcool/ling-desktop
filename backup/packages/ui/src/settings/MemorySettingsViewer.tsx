import { useEffect, useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import type { IMemoryService, MemoryCatalog, MemoryProject } from "@ling/services";
import {
  TID_SETTINGS_MEMORY_COUNT,
  TID_SETTINGS_MEMORY_REFRESH,
  TID_SETTINGS_MEMORY_SCOPE_TRIGGER,
  TID_SETTINGS_MEMORY_SEARCH_INPUT,
  TID_SETTINGS_MEMORY_SEARCH_CLEAR,
  TID_SETTINGS_MEMORY_WORKSPACE,
} from "@ling/shared/test-ids";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { Button } from "@/components/ui/button.js";
import { Input } from "@/components/ui/input.js";
import EmptyState from "@/components/kokonutui/empty-state.js";
import { PluginScopeMenu } from "./PluginScopeMenu.js";
import { SettingsSearchInput } from "./SettingsSearchInput.js";
import { formatMemoryUpdatedAt } from "./memoryUpdatedAt.js";

export function MemorySettingsViewer({
  service,
  projects,
}: {
  service: IMemoryService;
  projects: readonly MemoryProject[];
}) {
  const { intl, locale } = useLingIntl();
  const [catalog, setCatalog] = useState<MemoryCatalog>();
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState("global");
  const [query, setQuery] = useState("");
  const [text, setText] = useState("");
  const [deleting, setDeleting] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    setError(false);
    service.list({ projects }).then(
      (data) => {
        if (live) setCatalog(data);
      },
      () => {
        if (live) setError(true);
      },
    );
    return () => {
      live = false;
    };
  }, [projects, revision, service]);

  function refresh() {
    setRevision((v) => v + 1);
  }
  async function mutate(write: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await write();
      setDeleting(undefined);
      refresh();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const target = catalog?.scopes.find((s) => s.scope === selected);
  const entries =
    catalog?.entries.filter(
      (item) =>
        item.scope === selected && item.text.toLowerCase().includes(query.trim().toLowerCase()),
    ) ?? [];
  const message = intl.formatMessage;
  const refreshLabel = message({ id: "settings.memory.viewer.refresh" });
  const addLabel = message({ id: "settings.memory.add" });
  const removeLabel = message({ id: "common.delete" });
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <PluginScopeMenu
          includeUser={false}
          disabled={busy || !catalog}
          selectedScopeKey={selected}
          triggerTestId={TID_SETTINGS_MEMORY_SCOPE_TRIGGER}
          workspaceOptionTestIdPrefix={TID_SETTINGS_MEMORY_WORKSPACE}
          workspaceOptions={
            catalog?.scopes.map(({ scope, label }, _, all) => ({
              key: scope,
              label:
                scope === "global"
                  ? message({ id: "settings.memory.global" })
                  : all.some((other) => other.label === label && other.scope !== scope)
                    ? label + " · " + scope.slice(0, 6)
                    : label,
            })) ?? []
          }
          onScopeKeyChange={(key) => {
            setSelected(key);
            setDeleting(undefined);
            setText("");
            setQuery("");
          }}
        />
        <span className="text-ui-sm text-foreground-subtle" data-testid={TID_SETTINGS_MEMORY_COUNT}>
          {message(
            {
              id:
                entries.length === 1
                  ? "settings.memory.viewer.memoryCount.one"
                  : "settings.memory.viewer.memoryCount.other",
            },
            { count: entries.length },
          )}
        </span>
        <SettingsSearchInput
          containerClassName="ml-auto w-full sm:w-60"
          clearLabel={message({ id: "settings.search.clear" })}
          clearTestId={TID_SETTINGS_MEMORY_SEARCH_CLEAR}
          data-testid={TID_SETTINGS_MEMORY_SEARCH_INPUT}
          value={query}
          onClear={() => setQuery("")}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={message({ id: "settings.memory.viewer.searchPlaceholder" })}
        />
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={refreshLabel}
          disabled={busy}
          data-testid={TID_SETTINGS_MEMORY_REFRESH}
          onClick={refresh}
        >
          <RefreshCw className="size-4" />
        </Button>
      </div>
      {target ? (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!text.trim()) return;
            void mutate(async () => {
              await service.add({ target, text });
              setText("");
              setQuery("");
            });
          }}
        >
          <Input
            data-testid="pi-memory-text"
            aria-label={addLabel}
            maxLength={500}
            disabled={busy}
            placeholder={message({
              id:
                selected === "global"
                  ? "settings.memory.globalHint"
                  : "settings.memory.projectHint",
            })}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Button type="submit" data-testid="pi-memory-add" disabled={busy || !text.trim()}>
            {addLabel}
          </Button>
        </form>
      ) : null}
      {error ? (
        <p role="alert" className="text-ui-sm text-destructive">
          {message({ id: "settings.memory.error" })}
        </p>
      ) : null}
      {!catalog ? (
        !error ? (
          <EmptyState loading>{message({ id: "settings.memory.viewer.loading" })}</EmptyState>
        ) : null
      ) : entries.length === 0 ? (
        <EmptyState>
          {message({
            id: query ? "settings.memory.viewer.searchEmpty" : "settings.memory.viewer.empty",
          })}
        </EmptyState>
      ) : (
        <ul className="divide-y divide-border border-y border-border">
          {entries.map((item) => (
            <li key={item.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="select-text break-words text-ui-base">{item.text}</p>
                <span className="text-ui-caption text-foreground-subtle">
                  {formatMemoryUpdatedAt({
                    formatMessage: message,
                    locale,
                    now: Date.now(),
                    updatedAt: item.updatedAt,
                  })}
                </span>
              </div>
              {deleting === item.id ? (
                <>
                  <Button variant="ghost" disabled={busy} onClick={() => setDeleting(undefined)}>
                    {message({ id: "common.cancel" })}
                  </Button>
                  <Button
                    variant="destructive"
                    disabled={busy}
                    data-testid="pi-memory-confirm"
                    onClick={() =>
                      void mutate(() => service.remove({ scope: item.scope, id: item.id }))
                    }
                  >
                    {message({ id: "settings.memory.delete" })}
                  </Button>
                </>
              ) : (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={busy}
                  data-testid="pi-memory-delete"
                  aria-label={removeLabel}
                  onClick={() => setDeleting(item.id)}
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
