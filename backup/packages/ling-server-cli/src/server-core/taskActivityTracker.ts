import type { SourceServerRunningTask } from "@ling/shared";
import { Emitter, type Event, type IDisposable } from "@ling/rpc";
import type {
  ILingAgentService,
  LingAgentRuntimeLifecycleEvent,
  LingAgentWorkspaceTarget,
} from "@ling/services";
import type { SessionActivity } from "@ling/shared/ling-protocol-v4";

export interface TaskActivityTracker extends IDisposable {
  readonly onDidChangeRunningTaskCount: Event<number>;
  readRunningTaskCount(): number;
  readRunningTasks(): SourceServerRunningTask[];
}

type AgentActivitySource = Pick<
  ILingAgentService,
  "onAgentRuntimeLifecycle" | "onDynamicSessionActivity"
>;

interface WorkspaceActivity {
  target: LingAgentWorkspaceTarget;
  activeSessionIds: Set<string>;
  runtimeIdentity: string;
  activity: IDisposable;
}

function workspaceKey(target: LingAgentWorkspaceTarget): string {
  return target.workspaceIdentity?.trim() || target.workspacePath;
}

export function createTaskActivityTracker(
  source: AgentActivitySource | undefined,
): TaskActivityTracker {
  const changed = new Emitter<number>();
  const workspaces = new Map<string, WorkspaceActivity>();
  let runningTaskCount = 0;
  let disposed = false;

  const publishCount = (): void => {
    const next = [...workspaces.values()].reduce(
      (total, workspace) => total + workspace.activeSessionIds.size,
      0,
    );
    if (next === runningTaskCount) return;
    runningTaskCount = next;
    changed.fire(next);
  };

  const removeWorkspace = (key: string, runtimeIdentity?: string): void => {
    const current = workspaces.get(key);
    if (!current || (runtimeIdentity && current.runtimeIdentity !== runtimeIdentity)) return;
    current.activity.dispose();
    workspaces.delete(key);
    publishCount();
  };

  const acceptFact = (key: string, fact: SessionActivity): void => {
    const workspace = workspaces.get(key);
    if (!workspace) return;
    if (fact.running) {
      workspace.activeSessionIds.add(fact.sessionId);
    } else {
      workspace.activeSessionIds.delete(fact.sessionId);
    }
    publishCount();
  };

  const acceptLifecycle = (event: LingAgentRuntimeLifecycleEvent): void => {
    if (disposed) return;
    const key = event.workspaceKey || workspaceKey(event);
    if (event.state === "unavailable") {
      removeWorkspace(key, event.runtimeIdentity.identity);
      return;
    }
    removeWorkspace(key);
    const activeSessionIds = new Set<string>();
    const activity = source?.onDynamicSessionActivity(event)((fact) => acceptFact(key, fact));
    if (!activity) return;
    workspaces.set(key, {
      activeSessionIds,
      target: {
        workspacePath: event.workspacePath,
        ...(event.workspaceIdentity ? { workspaceIdentity: event.workspaceIdentity } : {}),
      },
      runtimeIdentity: event.runtimeIdentity.identity,
      activity,
    });
  };

  const lifecycle = source?.onAgentRuntimeLifecycle?.(acceptLifecycle);
  return {
    onDidChangeRunningTaskCount: changed.event,
    readRunningTaskCount: () => runningTaskCount,
    readRunningTasks: () =>
      [...workspaces.values()].flatMap((workspace) =>
        [...workspace.activeSessionIds].map((sessionId) => ({ ...workspace.target, sessionId })),
      ),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      lifecycle?.dispose();
      for (const workspace of workspaces.values()) workspace.activity.dispose();
      workspaces.clear();
      runningTaskCount = 0;
      changed.dispose();
    },
  };
}
