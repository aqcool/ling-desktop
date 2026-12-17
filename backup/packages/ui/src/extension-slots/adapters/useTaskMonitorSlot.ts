import { useMemo } from "react";
import { isRemoteWorkspaceIdentity } from "@ling/shared";
import { isActiveMonitorStatus, type TaskMonitorJob } from "@ling/shared/extension-host";
import { selectSlotEntries } from "@/extension-slots/domain/slotSelectors.js";
import { useExtensionSlotsState, useExtensionsService } from "./useExtensionSlots.js";

export type PluginMonitorTask = TaskMonitorJob & {
  kind: "plugin";
  pluginName: string;
  icon?: string;
  runAction?: () => Promise<void>;
};

export interface TaskMonitorSlotProps {
  workspacePath: string;
  workspaceIdentity?: string;
  remoteSessionId?: string | null;
  sessionId: string | null;
}

function useMonitorScope({
  workspacePath,
  workspaceIdentity,
  remoteSessionId,
  sessionId,
}: TaskMonitorSlotProps) {
  return useMemo(() => {
    if (!sessionId || remoteSessionId || isRemoteWorkspaceIdentity(workspaceIdentity ?? ""))
      return null;
    return { kind: "session" as const, workspace: { workspacePath, workspaceIdentity }, sessionId };
  }, [workspacePath, workspaceIdentity, remoteSessionId, sessionId]);
}

// 标题栏只订阅运行标志，进度更新不触发整个按钮重绘。
export function useHasActivePluginTasks(props: TaskMonitorSlotProps) {
  const scope = useMonitorScope(props);
  const service = useExtensionsService();
  return useExtensionSlotsState(
    scope ? service : null,
    (state) =>
      !!scope &&
      selectSlotEntries(state, "task.monitor", scope).some(({ value }) =>
        value.tasks?.some((job) => isActiveMonitorStatus(job.status)),
      ),
  );
}

export function useTaskMonitorSlot(props: TaskMonitorSlotProps): PluginMonitorTask[] {
  const scope = useMonitorScope(props);
  const service = useExtensionsService();
  const sources = useExtensionSlotsState(scope ? service : null, (state) => state);
  return useMemo(() => {
    const gen = sources.snapshot?.gen;
    if (!service || gen === undefined || !scope) return [];
    return selectSlotEntries(sources, "task.monitor", scope).flatMap(
      ({ item, pluginName, value }) =>
        (value.tasks ?? []).map((job) => {
          const { action, id: taskId } = job;
          return {
            ...job,
            kind: "plugin" as const,
            id: JSON.stringify([gen, item.id, taskId]),
            pluginName,
            icon: item.icon,
            runAction: action
              ? () =>
                  service.executeCommand({
                    commandId: item.target.id,
                    scope,
                    monitorAction: { gen, taskId, action },
                  })
              : undefined,
          };
        }),
    );
  }, [service, sources, scope]);
}
