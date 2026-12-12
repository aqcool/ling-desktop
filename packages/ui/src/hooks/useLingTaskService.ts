import { useServices } from "@/hooks/useServices.js";
import { useWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import type { ILingTaskService } from "@ling/services";

/** 获取 Ling task 服务实例 */
export function useLingTaskService(
  workspacePath?: string,
  preferredRemoteSessionId?: string | null,
  workspaceIdentity?: string | null,
): ILingTaskService {
  // Ling task 服务按 workspace 身份解析，保证所有 task RPC 都落到对应的 host。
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
  return services.lingTaskService;
}
