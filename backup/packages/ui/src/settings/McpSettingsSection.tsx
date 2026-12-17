import { usePluginSources } from "@/hooks/usePluginSources.js";
import { CapabilityGroup, PluginOrigin, McpCapability } from "./PluginCapabilities.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RemoteTarget } from "@ling/shared";
import type { IServiceAccessor, IMcpSyncService } from "@ling/services";
import { McpServersImportDialog } from "@/settings/ExternalAgentImportDialog.js";
import { Button } from "@/components/ui/button.js";
import { Input } from "@/components/ui/input.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { useSettingsDataSyncEntry } from "@/data-sync/index.js";
import { useConfigWorkspaceServices } from "@/workspace-config-catalog/index.js";
import { SettingsBreadcrumbReporter } from "@/settings/SettingsHeaderBreadcrumb.js";
interface McpSettingsSectionProps {
  workspacePath?: string | null;
  workspaceIdentity?: string;
  remoteSessionId?: string;
  remoteTarget?: RemoteTarget;
  isWebRemoteControl?: boolean;
  scopeFilter: "user" | "workspace";
  parentScopeKey: string;
  searchQuery: string;
  onVisibleCountChange?: (count: number) => void;
  onEditorOpenChange?: (open: boolean) => void;
  onFormScopeKeyChange?: (scopeKey: string | null) => void;
  /** Scope 选中在线远端设备的「用户」时为该设备；同步按钮只在此时显示。 */
  dataSyncSourceServerId?: string | null;
  unscopedServices?: IServiceAccessor;
  cacheAuthorityKey?: string;
}
type Settings = Awaited<ReturnType<IMcpSyncService["readPiMcp"]>>;
type Change = Parameters<IMcpSyncService["updatePiMcp"]>[1];
type Config = Record<string, unknown>;
const json = (value: unknown) => JSON.stringify(value, null, 2);
function parseObject(text: string): Config {
  const obj: unknown = JSON.parse(text || "{}");
  if (!obj || typeof obj !== "object" || Array.isArray(obj))
    throw new Error("Expected JSON object");
  return obj as Config;
}
export function McpSettingsSection(props: McpSettingsSectionProps) {
  // 切换设备或工作区时重建表单，避免旧请求把凭据带到另一台设备。
  const key = JSON.stringify([
    props.cacheAuthorityKey,
    props.remoteSessionId,
    props.workspaceIdentity?.trim() || props.workspacePath,
    props.scopeFilter,
  ]);
  return <ServerSettings key={key} {...props} />;
}
function ServerSettings({
  workspacePath,
  workspaceIdentity,
  remoteSessionId,
  remoteTarget,
  scopeFilter,
  cacheAuthorityKey,
  unscopedServices,
  searchQuery,
  onVisibleCountChange,
  onEditorOpenChange,
  onFormScopeKeyChange,
  parentScopeKey,
  dataSyncSourceServerId,
  isWebRemoteControl,
}: McpSettingsSectionProps) {
  const [importOpen, setImportOpen] = useState(false);
  const services = useConfigWorkspaceServices(
    workspacePath,
    remoteSessionId,
    workspaceIdentity,
    remoteTarget,
    { unscopedServices, forceUnscoped: Boolean(cacheAuthorityKey || unscopedServices) },
  );
  const { mcpSyncService: service, settingsSyncService } = services;
  const { plugins, open, detail, loadingPackages } = usePluginSources(
    services,
    scopeFilter,
    workspacePath,
    workspaceIdentity,
  );
  const { intl, locale } = useLingIntl();
  const zh = locale.startsWith("zh");
  const target = useMemo(
    () => ({
      scope: scopeFilter,
      workspacePath: workspacePath ?? undefined,
      workspaceIdentity,
      remoteSessionId,
    }),
    [scopeFilter, workspacePath, workspaceIdentity, remoteSessionId],
  );
  const [settings, setSettings] = useState<Settings>();
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const requests = useRef({ revision: 0 });
  const run = useCallback(async (task: () => Promise<Settings | string>) => {
    const id = ++requests.current.revision;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await task();
      if (id !== requests.current.revision) return false;
      if (typeof result === "string") setNotice(result);
      else setSettings(result);
      return true;
    } catch (e) {
      if (id === requests.current.revision) setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      if (id === requests.current.revision) setBusy(false);
    }
  }, []);
  const reload = useCallback(async () => {
    await run(() => service.readPiMcp(target));
  }, [run, service, target]);
  useEffect(() => {
    const active = requests.current;
    void reload();
    return () => {
      active.revision++;
    };
  }, [reload]);
  const sync = useSettingsDataSyncEntry({
    category: "mcp",
    sourceServerId: dataSyncSourceServerId,
    onPushFinished: reload,
  });
  const entries = Object.entries(settings?.servers ?? {}).filter(([name]) =>
    name.toLowerCase().includes(searchQuery.trim().toLowerCase()),
  );
  // 只按现有登记和实际配置认领。用户在外部改写同名服务后仍应能自行管理。
  const managed = plugins.flatMap((pkg) =>
    (pkg.desktop?.servers ?? [])
      .filter(
        (s) =>
          s.registered &&
          entries.some(([name, config]) => name === s.name && JSON.stringify(config) === s.preview),
      )
      .map((server) => ({ pkg, server })),
  );
  const custom = loadingPackages
    ? []
    : entries.filter(([name]) => !managed.some((m) => m.server.name === name));
  const count = entries.length;
  useEffect(() => {
    onVisibleCountChange?.(count);
  }, [count, onVisibleCountChange]);
  function edit(name: string | null) {
    setEditing(name);
    setDeleting(undefined);
    setError("");
    setNotice("");
    onEditorOpenChange?.(name !== null);
    onFormScopeKeyChange?.(name === null ? null : parentScopeKey);
  }
  async function update(change: Change) {
    if (await run(() => service.updatePiMcp(target, change))) edit(null);
  }
  const feedback = (
    <>
      {error && (
        <p data-testid="pi-mcp-error" role="alert" className="break-words text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p data-testid="pi-mcp-notice" role="status">
          {notice}
        </p>
      )}
    </>
  );
  if (detail) return detail;
  if (editing !== null)
    return (
      <div className="space-y-4">
        <SettingsBreadcrumbReporter
          items={[{ label: editing || intl.formatMessage({ id: "settings.mcp.addServer" }) }]}
          onSectionSelect={() => edit(null)}
        />
        <ServerForm
          original={editing}
          config={settings?.servers[editing]}
          busy={busy}
          cancel={() => edit(null)}
          save={update}
        />
        {feedback}
      </div>
    );
  return (
    <div className="space-y-4 text-ui-base">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex-1" />
        {sync.visible && (
          <Button variant="outline" disabled={sync.disabled} onClick={sync.open}>
            {intl.formatMessage({ id: "settings.mcp.sync" })}
          </Button>
        )}
        <Button variant="outline" disabled={busy || !settings} onClick={() => setImportOpen(true)}>
          {intl.formatMessage({ id: "settings.mcp.import" })}
        </Button>
        <Button variant="outline" disabled={busy} onClick={reload}>
          {intl.formatMessage({ id: "settings.mcp.refresh" })}
        </Button>
        <Button data-testid="pi-mcp-add" disabled={busy || !settings} onClick={() => edit("")}>
          {intl.formatMessage({ id: "settings.mcp.addServer" })}
        </Button>
      </div>
      {settings && !settings.trusted && (
        <p>{intl.formatMessage({ id: "settings.mcp.projectUntrusted" })}</p>
      )}
      {feedback}
      {settings && custom.length > 0 && (
        <p className="text-foreground-subtle">
          {intl.formatMessage({ id: "settings.mcp.changesHint" })}
        </p>
      )}
      {settings && !count && (
        <p className="py-8 text-center text-foreground-subtle">
          {intl.formatMessage({ id: "settings.mcp.noMatchingMcpServers" })}
        </p>
      )}
      <CapabilityGroup title={zh ? "插件提供" : "From plugins"} count={managed.length}>
        {managed.map(({ pkg, server }) => (
          <McpCapability
            key={server.name + server.preview}
            server={server}
            service={service}
            canConnect={!isWebRemoteControl}
            origin={<PluginOrigin pkg={pkg} open={open} />}
          />
        ))}
      </CapabilityGroup>
      <CapabilityGroup title={zh ? "自定义 MCP" : "Custom MCP"} count={custom.length}>
        {custom.map(([name, config]) => {
          const enabled = config.enabled !== false;
          const override = !config.url && !config.command;
          return (
            <div key={name} className="flex flex-wrap items-center gap-2 px-4 py-3">
              <div className="min-w-32 flex-1">
                <div className="break-all font-medium">{name}</div>
                <div className="text-foreground-subtle">
                  {override
                    ? intl.formatMessage({ id: "settings.mcp.projectOverride" })
                    : config.url
                      ? "HTTP"
                      : "stdio"}{" "}
                  ·{" "}
                  {enabled
                    ? intl.formatMessage({ id: "settings.mcp.enabled" })
                    : intl.formatMessage({ id: "settings.mcp.disabled" })}
                </div>
              </div>
              {deleting === name ? (
                <>
                  <span>{intl.formatMessage({ id: "settings.mcp.deleteServer" })}</span>
                  <Button variant="ghost" disabled={busy} onClick={() => setDeleting(undefined)}>
                    {intl.formatMessage({ id: "settings.mcp.cancel" })}
                  </Button>
                  <Button
                    variant="destructive"
                    data-testid="pi-mcp-confirm-delete"
                    disabled={busy}
                    onClick={() => update({ action: "delete", name, expected: config })}
                  >
                    {intl.formatMessage({ id: "settings.mcp.delete" })}
                  </Button>
                </>
              ) : (
                <>
                  {!isWebRemoteControl && !override && (
                    <Button
                      variant="ghost"
                      data-testid={"pi-mcp-test-" + name}
                      disabled={busy || !settings?.trusted || !enabled}
                      onClick={() =>
                        run(async () => {
                          const tools = await service.testPiMcp(target, name, config);
                          return intl.formatMessage(
                            { id: "settings.mcp.testSuccess" },
                            { name, count: tools.length },
                          );
                        })
                      }
                    >
                      {intl.formatMessage({ id: "settings.mcp.testConnection" })}
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    data-testid={"pi-mcp-edit-" + name}
                    disabled={busy}
                    onClick={() => edit(name)}
                  >
                    {intl.formatMessage({ id: "settings.mcp.edit" })}
                  </Button>
                  <Button
                    variant="ghost"
                    data-testid={"pi-mcp-delete-" + name}
                    disabled={busy}
                    onClick={() => setDeleting(name)}
                  >
                    {intl.formatMessage({ id: "settings.mcp.delete" })}
                  </Button>
                  <button
                    type="button"
                    role="switch"
                    aria-label={name}
                    aria-checked={enabled}
                    data-testid={"pi-mcp-toggle-" + name}
                    disabled={busy}
                    className="flex h-5 w-9 items-center rounded-full bg-foreground/25 p-0.5 aria-checked:bg-foreground"
                    onClick={() =>
                      update({ action: "toggle", name, enabled: !enabled, expected: config })
                    }
                  >
                    <span
                      className={
                        "size-4 rounded-full bg-background transition-transform " +
                        (enabled ? "translate-x-4" : "")
                      }
                    />
                  </button>
                </>
              )}
            </div>
          );
        })}
      </CapabilityGroup>
      <McpServersImportDialog
        open={importOpen}
        workspacePath={workspacePath}
        workspaceIdentity={workspaceIdentity}
        settingsSyncService={settingsSyncService}
        onOpenChange={setImportOpen}
        onImported={reload}
      />
      {sync.dialog}
    </div>
  );
}
function ServerForm({
  original,
  config,
  busy,
  cancel,
  save,
}: {
  original: string;
  config?: Config;
  busy: boolean;
  cancel: () => void;
  save: (change: Change) => Promise<void>;
}) {
  const { intl } = useLingIntl();
  const [name, setName] = useState(original);
  const [raw, setRaw] = useState(config && !config.command && !config.url ? json(config) : null);
  const [fields, setFields] = useState(config ?? {});
  const http = "url" in fields;
  const [args, setArgs] = useState(json(fields.args ?? []));
  const [vars, setVars] = useState(json(fields.headers ?? fields.env ?? {}));
  const [error, setError] = useState("");
  function read() {
    if (raw !== null) return parseObject(raw);
    const result = { ...fields };
    const values = parseObject(vars);
    const key = http ? "headers" : "env";
    if (Object.keys(values).length) result[key] = values;
    else delete result[key];
    if (!http) {
      const list: unknown = JSON.parse(args || "[]");
      if (!Array.isArray(list) || list.some((v) => typeof v !== "string"))
        throw new Error(intl.formatMessage({ id: "settings.mcp.expectedAStringArray" }));
      if (list.length) result.args = list;
      else delete result.args;
    }
    return result;
  }
  function apply(submit: boolean) {
    try {
      const value = read();
      setError("");
      if (submit) {
        void save({ name: name.trim(), action: "save", config: value, expected: config });
        return;
      }
      if (raw === null) setRaw(json(value));
      else {
        setFields(value);
        setArgs(json(value.args ?? []));
        setVars(json(value.env ?? value.headers ?? {}));
        setRaw(null);
      }
    } catch {
      setError(intl.formatMessage({ id: "settings.mcp.invalidJson" }));
    }
  }
  const area = "mt-1 w-full rounded-lg border border-border bg-background p-3 font-mono text-ui-sm";
  return (
    <fieldset className="space-y-4" disabled={busy}>
      <label className="block">
        {intl.formatMessage({ id: "settings.mcp.serverName" })}
        <Input
          data-testid="pi-mcp-name"
          disabled={Boolean(original)}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <Button variant="outline" onClick={() => apply(false)}>
        {raw === null
          ? intl.formatMessage({ id: "settings.mcp.editJson" })
          : intl.formatMessage({ id: "settings.mcp.showForm" })}
      </Button>
      {raw !== null ? (
        <textarea
          aria-label="JSON"
          spellCheck={false}
          rows={14}
          className={area}
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
        />
      ) : (
        <>
          <label className="block">
            {intl.formatMessage({ id: "settings.mcp.transport" })}{" "}
            <select
              className="rounded-lg border border-border bg-background p-1"
              data-testid="pi-mcp-transport"
              value={http ? "http" : "stdio"}
              onChange={(e) => {
                const next = { ...fields };
                for (const key of [
                  "type",
                  "command",
                  "args",
                  "env",
                  "cwd",
                  "url",
                  "headers",
                  "oauth",
                ])
                  delete next[key];
                setFields({ ...next, [e.target.value === "http" ? "url" : "command"]: "" });
                setVars("{}");
                setArgs("[]");
              }}
            >
              <option value="stdio">stdio</option>
              <option value="http">Streamable HTTP</option>
            </select>
          </label>
          {http ? (
            <label className="block">
              URL
              <Input
                data-testid="pi-mcp-url"
                value={String(fields.url ?? "")}
                onChange={(e) => setFields({ ...fields, url: e.target.value })}
              />
            </label>
          ) : (
            <>
              <label className="block">
                {intl.formatMessage({ id: "settings.mcp.command" })}
                <Input
                  data-testid="pi-mcp-command"
                  value={String(fields.command ?? "")}
                  onChange={(e) => setFields({ ...fields, command: e.target.value })}
                />
              </label>
              <label className="block">
                {intl.formatMessage({ id: "settings.mcp.argumentsJsonArray" })}
                <textarea
                  rows={2}
                  className={area}
                  data-testid="pi-mcp-args"
                  value={args}
                  onChange={(e) => setArgs(e.target.value)}
                />
              </label>
            </>
          )}
          <label className="block">
            {http
              ? intl.formatMessage({ id: "settings.mcp.headers" })
              : intl.formatMessage({ id: "settings.mcp.environment" })}{" "}
            (JSON)
            <textarea
              spellCheck={false}
              rows={3}
              className={area}
              value={vars}
              onChange={(e) => setVars(e.target.value)}
            />
          </label>
          <label className="block">
            {intl.formatMessage({ id: "settings.mcp.toolExposure" })}{" "}
            <select
              className="rounded-lg border border-border bg-background p-1"
              value={String(fields.exposure ?? "")}
              onChange={(e) => {
                const next = { ...fields };
                if (e.target.value) next.exposure = e.target.value;
                else delete next.exposure;
                setFields(next);
              }}
            >
              <option value="">{intl.formatMessage({ id: "settings.mcp.piDefault" })}</option>
              {["codemode", "direct", "deferred", "hidden"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={cancel}>
          {intl.formatMessage({ id: "settings.mcp.cancel" })}
        </Button>
        <Button data-testid="pi-mcp-save" disabled={!name.trim()} onClick={() => apply(true)}>
          {intl.formatMessage({ id: "settings.mcp.save" })}
        </Button>
      </div>
    </fieldset>
  );
}
