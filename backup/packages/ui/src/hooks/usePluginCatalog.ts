import { useEffect, useState, useMemo } from "react";
import type { IServiceAccessor, PiInstalledPackage } from "@ling/services";
import { useSkills } from "./useSkills.js";
import {
  useWorkspaceServicesResolution,
  useOptionalBaseWorkspaceServices,
} from "./useWorkspaceServices.js";
import { selectWorkspaceLingState, useLingSessionStore } from "@/store/lingSessionStore.js";
import {
  useExtensionSlotsState,
  useExtensionsService,
  useNavPrimaryItems,
} from "@/extension-slots/index.js";
import { logger } from "@/logger.js";

export function usePluginCatalog({
  workspacePath = "",
  workspaceIdentity,
  sessionId,
  enabled = true,
  services,
  resources,
  remoteSessionId: preferredRemoteSessionId,
}: {
  workspacePath?: string;
  workspaceIdentity?: string;
  sessionId?: string | null;
  enabled?: boolean;
  services?: IServiceAccessor;
  resources?: "commands" | "details" | "hooks";
  remoteSessionId?: string;
}) {
  const target = useWorkspaceServicesResolution(
    workspacePath,
    preferredRemoteSessionId,
    workspaceIdentity,
  );
  const remoteSessionId = target.remoteSessionId ?? preferredRemoteSessionId;
  const service = (services ?? target.services).piPackagesService;
  const local = service === useOptionalBaseWorkspaceServices()?.piPackagesService;
  const extensionsService = useExtensionsService();
  const localSlots = enabled && local ? extensionsService : null;
  const table = useExtensionSlotsState(localSlots, (s) => s.table?.desktopPackages);
  const nav = useNavPrimaryItems(localSlots);
  const active = useLingSessionStore(
    (s) => selectWorkspaceLingState(s, workspacePath, workspaceIdentity).activeTaskId,
  );
  const id = sessionId === undefined ? active : sessionId;
  const catalog = useSkills({
    workspacePath,
    workspaceIdentity,
    sessionId: id,
    preferredRemoteSessionId: remoteSessionId,
    enabled:
      enabled &&
      (sessionId !== undefined || (!!id && !!resources)) &&
      (!services || services.lingAgentService === target.services.lingAgentService),
  });
  const key = workspaceIdentity?.trim() || workspacePath;
  const request = useMemo(
    () =>
      enabled && service && (services || target.rpcReady)
        ? { key, remoteSessionId, service, workspacePath, resources }
        : null,
    [enabled, key, remoteSessionId, service, services, target.rpcReady, workspacePath, resources],
  );
  const [result, setResult] = useState<{
    request: typeof request;
    packages: PiInstalledPackage[];
  }>();
  useEffect(() => {
    if (!request) return;
    let revision = 0;
    const load = async () => {
      const seq = ++revision;
      try {
        const { packages, projectTrusted } = await request.service.listInstalled({
          workspacePath: request.workspacePath || undefined,
          resources: request.resources === "hooks" ? undefined : request.resources,
        });
        if (seq === revision)
          setResult({
            request,
            packages: packages.filter((p) => p.scope === "user" || projectTrusted),
          });
      } catch (error) {
        if (seq === revision) {
          setResult({ request, packages: [] });
          logger.warn("[plugins] 无法读取已安装插件", { error: String(error) });
        }
      }
    };
    void load();
    const sub = request.service.onDidChangePackages(() => void load());
    return () => {
      revision++;
      sub.dispose();
    };
  }, [request]);
  const plugins = useMemo(
    () =>
      (result?.request === request ? (result?.packages ?? []) : []).map((pkg) => {
        const desktop =
          pkg.scope === "user" ? table?.find((p) => p.source === pkg.source) : undefined;
        const label =
          pkg.displayName || nav.find((i) => i.pluginId === desktop?.pluginId)?.label || pkg.name;
        const extensions = pkg.enabled
          ? catalog.extensions.filter((e) => e.scope === pkg.scope && e.source === pkg.source)
          : [];
        const hooks = new Map<string, number>();
        for (const { hooks: events } of extensions)
          for (const { event, count } of events) hooks.set(event, (hooks.get(event) ?? 0) + count);
        return {
          ...pkg,
          label,
          desktop,
          hooks: Array.from(hooks, ([event, count]) => ({ event, count })),
          commands: [
            ...extensions.flatMap((e) =>
              e.commands.map((c) => ({ ...c, body: "", enabled: true })),
            ),
            ...(pkg.resources?.prompts ?? []),
          ],
        };
      }),
    [result, request, table, nav, catalog.extensions],
  );
  const skills = useMemo(
    () =>
      catalog.skills.flatMap((s) => {
        if (s.scope !== "plugin") return [s];
        const scope = s.ownerScope === "workspace" ? "project" : "user";
        const owner = plugins.find((p) => p.scope === scope && p.source === s.pluginName);
        if (service && !owner?.enabled) return [];
        return [{ ...s, pluginName: owner?.label }];
      }),
    [catalog.skills, plugins, service],
  );
  return { ...catalog, skills, plugins, loadingPackages: !!request && result?.request !== request };
}
export type CatalogPlugin = ReturnType<typeof usePluginCatalog>["plugins"][number];
