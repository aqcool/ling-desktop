import type { ILingSessionService } from "@ling/services";
import { useServices } from "@/hooks/useServices.js";
import { useWorkspaceServices } from "@/hooks/useWorkspaceServices.js";

export function useLingSessionService(
  workspacePath?: string,
  preferredRemoteSessionId?: string | null,
  workspaceIdentity?: string | null,
): ILingSessionService {
  // 路径可在同一组件中从空变为已选，两个 Hook 必须保持相同调用顺序。
  const current = useServices();
  const scoped = useWorkspaceServices(
    workspacePath,
    preferredRemoteSessionId,
    workspaceIdentity,
    undefined,
    { forceUnscoped: !workspacePath, unscopedServices: current },
  );
  const services = workspacePath ? scoped : current;
  return services.lingSessionService;
}
