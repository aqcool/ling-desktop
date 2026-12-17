import { useState, type ReactNode } from "react";
import {
  Anchor,
  ChevronDown,
  Cable,
  SquareTerminal,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import type { IMcpSyncService, PiInstalledPackage } from "@ling/services";
import { useServices } from "@/hooks/useServices.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { usePluginCatalog, type CatalogPlugin } from "@/hooks/usePluginCatalog.js";
import { SettingsResourceGroupHeader } from "./SettingsResourceGroup.js";

export type PluginSources = { plugins: CatalogPlugin[]; open: (pkg: CatalogPlugin) => void };

export function PluginOrigin({ pkg, open }: { pkg: CatalogPlugin; open: PluginSources["open"] }) {
  const { locale } = useLingIntl();
  return (
    <button
      type="button"
      data-testid="plugin-origin"
      title={pkg.label}
      onClick={() => open(pkg)}
      className="max-w-44 truncate rounded-md bg-surface px-1.5 py-0.5 text-ui-sm text-foreground-subtle hover:text-foreground hover:underline"
    >
      {locale.startsWith("zh") ? "由 " + pkg.label + " 提供" : "By " + pkg.label}
    </button>
  );
}

export function CapabilityGroup({
  title,
  count,
  children,
  actions,
}: {
  actions?: ReactNode;
  title: string;
  count: number;
  children: ReactNode;
}) {
  if (!count) return null;
  return (
    <section className="space-y-2">
      <SettingsResourceGroupHeader title={title} count={count} actions={actions} />
      <div className="divide-y divide-dashed divide-card-border overflow-hidden rounded-xl border border-card-border bg-card">
        {children}
      </div>
    </section>
  );
}

export function CapabilityRow({
  icon: Icon,
  name,
  description,
  children,
  origin,
  onExpand,
}: {
  icon: LucideIcon;
  name: string;
  description?: string;
  children: ReactNode;
  origin?: ReactNode;
  onExpand?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
          onClick={() => {
            if (!expanded) onExpand?.();
            setExpanded(!expanded);
          }}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-card-border text-foreground-subtle">
            <Icon className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-ui-base font-medium">{name}</span>
            {description && (
              <span className="mt-0.5 block truncate text-ui-sm text-foreground-subtle">
                {description}
              </span>
            )}
          </span>
          <ChevronDown
            className={"size-4 shrink-0 text-foreground-subtle " + (expanded ? "rotate-180" : "")}
          />
        </button>
        {origin}
      </div>
      {expanded && (
        <div className="mt-3 ml-11 break-words whitespace-pre-wrap text-ui-sm leading-relaxed">
          {children}
        </div>
      )}
    </div>
  );
}

export function McpCapability({
  server,
  origin,
  service,
  canConnect,
}: {
  server: NonNullable<NonNullable<CatalogPlugin["desktop"]>["servers"]>[number];
  origin?: ReactNode;
  service: IMcpSyncService;
  canConnect: boolean;
}) {
  const { locale } = useLingIntl();
  const zh = locale.startsWith("zh");
  const [tools, setTools] = useState<
    Awaited<ReturnType<IMcpSyncService["testPiMcp"]>> | "loading" | "failed"
  >();
  const config = JSON.parse(server.preview);
  const available = server.registered && canConnect;
  const description = server.conflict
    ? zh
      ? "同名服务已存在"
      : "Name already in use"
    : !server.registered
      ? zh
        ? "未接入"
        : "Not connected"
      : config.url
        ? "HTTP"
        : "stdio";
  async function load() {
    if (!available || (tools && tools !== "failed")) return;
    setTools("loading");
    try {
      setTools(await service.testPiMcp({ scope: "user" }, server.name, config));
    } catch {
      setTools("failed");
    }
  }
  return (
    <CapabilityRow
      icon={Cable}
      name={server.name}
      description={description}
      origin={origin}
      onExpand={load}
    >
      {!available ? (
        description
      ) : tools === "failed" ? (
        <span role="alert" className="text-destructive">
          {zh
            ? "无法读取工具，请检查服务配置。"
            : "Could not load tools. Check the server settings."}
        </span>
      ) : !tools || tools === "loading" ? (
        zh ? (
          "正在读取工具…"
        ) : (
          "Loading tools…"
        )
      ) : (
        <>
          <div className="text-foreground-subtle">
            {zh ? "工具" : "Tools"} ({tools.length})
          </div>
          {tools.map((t) => (
            <div key={t.name} className="mt-2">
              <code>{t.name}</code>
              <p className="text-foreground-subtle">{t.description}</p>
            </div>
          ))}
        </>
      )}
    </CapabilityRow>
  );
}

export function PluginCommands({
  plugins,
  open,
  actions,
}: {
  actions?: ReactNode;
  plugins: CatalogPlugin[];
  open?: PluginSources["open"];
}) {
  const { locale } = useLingIntl();
  const zh = locale.startsWith("zh");
  const rows = plugins.flatMap((pkg) =>
    pkg.commands.map((c, i) => (
      <CapabilityRow
        key={pkg.source + ":" + c.name + ":" + i}
        icon={SquareTerminal}
        name={"/" + c.name}
        description={c.description}
        origin={open && <PluginOrigin pkg={pkg} open={open} />}
      >
        {c.body || (zh ? "在对话中输入 /" : "Type /") + c.name}
      </CapabilityRow>
    )),
  );
  return (
    <CapabilityGroup
      title={open ? (zh ? "插件提供" : "From plugins") : zh ? "命令" : "Commands"}
      count={rows.length}
      actions={actions}
    >
      {rows}
    </CapabilityGroup>
  );
}

export function PluginCapabilities({
  pkg,
  workspacePath,
  workspaceIdentity,
  remoteSessionId,
}: {
  pkg: PiInstalledPackage;
  workspacePath?: string;
  workspaceIdentity?: string;
  remoteSessionId?: string;
}) {
  const services = useServices();
  const { locale } = useLingIntl();
  const zh = locale.startsWith("zh");
  const { plugins } = usePluginCatalog({
    workspacePath,
    workspaceIdentity,
    remoteSessionId,
    services,
    resources: "details",
  });
  const plugin = plugins.find((p) => p.source === pkg.source && p.scope === pkg.scope);
  if (!plugin) return null;
  const skills = plugin.resources?.skills ?? [];
  const servers = plugin.desktop?.servers ?? [];
  return (
    <div className="space-y-6 pt-2">
      <CapabilityGroup title={zh ? "技能" : "Skills"} count={skills.length}>
        {skills.map((s) => (
          <CapabilityRow key={s.name} name={s.name} icon={WandSparkles} description={s.description}>
            {s.body || s.description}
          </CapabilityRow>
        ))}
      </CapabilityGroup>
      <CapabilityGroup title="MCP" count={servers.length}>
        {servers.map((server) => (
          <McpCapability
            key={server.name + server.preview}
            server={server}
            service={services.mcpSyncService}
            canConnect
          />
        ))}
      </CapabilityGroup>
      <PluginCommands plugins={[plugin]} />
      <CapabilityGroup title={zh ? "钩子" : "Hooks"} count={plugin.hooks.length}>
        {plugin.hooks.map((h) => (
          <CapabilityRow key={h.event} icon={Anchor} name={h.event}>
            {zh
              ? plugin.label + " 已注册 " + h.count + " 个监听器"
              : plugin.label + " · " + h.count + " listener(s)"}
          </CapabilityRow>
        ))}
      </CapabilityGroup>
    </div>
  );
}
