import { useEffect, useState } from "react";
import type { PluginUiSurfaceEntry } from "@ling/services";
import { useOptionalServices } from "@/hooks/useServices.js";
import { logger } from "@/logger.js";

export interface UsePluginUiSurfacesInput {
  workspacePath: string;
  workspaceIdentity?: string;
  /** false 时不拉取（无会话 / 平台不支持），返回空数组。 */
  enabled?: boolean;
}

export function usePluginUiSurfaces(input: UsePluginUiSurfacesInput): PluginUiSurfaceEntry[] {
  const bridge = useOptionalServices()?.pluginUiBridgeService;
  const enabled = input.enabled !== false && Boolean(bridge);
  const scopeKey = JSON.stringify([input.workspacePath, input.workspaceIdentity]);
  const [snapshot, setSnapshot] = useState<{
    scopeKey: string;
    surfaces: PluginUiSurfaceEntry[];
  }>();

  useEffect(() => {
    if (!enabled || !bridge) return;
    let cancelled = false;
    void bridge
      .listSurfaces({
        workspacePath: input.workspacePath,
        ...(input.workspaceIdentity ? { workspaceIdentity: input.workspaceIdentity } : {}),
      })
      .then((next) => {
        if (!cancelled) setSnapshot({ scopeKey, surfaces: next });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        logger.warn("[plugin-ui] listSurfaces failed", {
          message: error instanceof Error ? error.message : String(error),
        });
        setSnapshot({ scopeKey, surfaces: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [bridge, enabled, input.workspaceIdentity, input.workspacePath, scopeKey]);

  return enabled && snapshot?.scopeKey === scopeKey ? snapshot.surfaces : [];
}

/** 清单 title 可为 locale → string；按 locale、语言前缀、en、任一值顺序取。 */
export function resolvePluginUiSurfaceTitle(
  title: PluginUiSurfaceEntry["title"],
  locale: string,
): string {
  if (typeof title === "string") return title;
  const language = locale.split("-")[0] ?? locale;
  return (
    title[locale] ??
    title[language] ??
    Object.entries(title).find(([key]) =>
      key.toLowerCase().startsWith(language.toLowerCase()),
    )?.[1] ??
    title.en ??
    Object.values(title)[0] ??
    ""
  );
}
