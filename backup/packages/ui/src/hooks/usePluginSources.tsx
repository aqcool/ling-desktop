import { useState } from "react";
import type { IServiceAccessor } from "@ling/services";
import { usePluginCatalog, type CatalogPlugin } from "./usePluginCatalog.js";
import { ServiceProvider } from "./useServices.js";
import { useTabStore } from "@/store/TabStoreProvider.js";
import { PluginStorePage } from "@/settings/PluginStorePage.js";
import { useWorkspaceServicesResolution } from "./useWorkspaceServices.js";

export function usePluginSources(
  services: IServiceAccessor,
  scope: "user" | "workspace",
  path?: string | null,
  identity?: string,
  enabled = true,
  resources?: "details" | "hooks",
) {
  const activePath = useTabStore((s) => s.activeWorkspacePath);
  const activeIdentity = useTabStore((s) => s.activeWorkspaceIdentity);
  const active = useWorkspaceServicesResolution(activePath, undefined, activeIdentity);
  const sameDevice =
    scope === "user" &&
    active.rpcReady &&
    active.services.piPackagesService === services.piPackagesService;
  const workspacePath = (sameDevice ? activePath : path) ?? undefined;
  const workspaceIdentity = (sameDevice ? activeIdentity : identity) ?? undefined;
  const { plugins, loadingPackages } = usePluginCatalog({
    remoteSessionId: sameDevice ? (active.remoteSessionId ?? undefined) : undefined,
    workspacePath,
    workspaceIdentity,
    services,
    enabled,
    resources,
  });
  const scoped = plugins.filter((p) => p.scope === (scope === "workspace" ? "project" : "user"));
  const [source, select] = useState<{
    pkg: CatalogPlugin;
    services: IServiceAccessor;
    key?: string;
  }>();
  const key = workspaceIdentity?.trim() || workspacePath;
  const open = (pkg: CatalogPlugin) => select({ pkg, services, key });
  const selected =
    source?.services === services &&
    source.key === key &&
    scoped.find((p) => p.source === source.pkg.source && p.scope === source.pkg.scope);
  const detail = selected && (
    <ServiceProvider services={services}>
      <PluginStorePage
        embedded
        initialPackage={selected}
        workspacePath={workspacePath}
        workspaceIdentity={workspaceIdentity}
        onBack={() => select(undefined)}
      />
    </ServiceProvider>
  );
  return { plugins: scoped, open, detail, loadingPackages };
}
