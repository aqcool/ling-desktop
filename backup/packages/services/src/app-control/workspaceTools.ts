import { SessionControlError, type AppTrustedContext } from "@ling/session-control/contracts";
import type { PiWorkspaceTools } from "@ling/shared";
import type { CommandPayloadMap } from "@ling/shared/ling-protocol-v4";
import type { AppControlServiceDependencies } from "./contract.js";
import { getAppControlBinding } from "./context.js";
import { appControlCommandId, resolveModelSelection } from "./execution.js";

export function createWorkspaceTools(
  deps: AppControlServiceDependencies,
  context: AppTrustedContext,
): PiWorkspaceTools {
  const worktrees = deps.worktrees;
  const binding = getAppControlBinding(context);
  if (
    !worktrees ||
    context.caller === "client" ||
    !("callerSessionId" in binding) ||
    binding.remoteSessionId ||
    binding.workspaceIdentity?.trim() ||
    binding.sourceServerId !== "local"
  )
    throw new SessionControlError("forbidden", "Workspaces require a local desktop session");
  const { workspacePath, project } = context.rootSession;
  if (!project) throw new SessionControlError("unavailable", "Open a local Git project first");
  const { projectId } = project;
  return {
    async startWorkspace(input, call) {
      if (input.prompt.startsWith("/"))
        throw new SessionControlError("invalid_input", "Workspace tasks require plain text");
      const ref = input.base_branch;
      if (ref) {
        const refs = await worktrees.listStartRefs({ projectId });
        if (!refs || !(refs.localBranches.includes(ref) || refs.remoteBranches.includes(ref)))
          throw new SessionControlError("invalid_input", "Select an existing branch");
      }
      const config = {
        modelSelection: await resolveModelSelection(deps.models, undefined),
        mode: "build" as const,
        planEnabled: false,
      };
      const commandId = appControlCommandId(
        context,
        JSON.stringify(["start_workspace", call.turnId, call.toolCallId]),
      );
      getAppControlBinding(context);
      const result = await worktrees.startNewTask({
        workspacePath,
        projectId,
        ref: ref ?? null,
        waitForSession: true,
        envelope: {
          commandId,
          clientId: context.callerId,
          sessionId: null,
          type: "createSession",
          issuedAt: Date.now(),
          payload: {
            workspaceId: workspacePath,
            config,
            firstInput: { ...config, text: input.prompt },
          } satisfies CommandPayloadMap["createSession"],
        },
      });
      getAppControlBinding(context);
      if (!result.ok || !result.started)
        throw new SessionControlError(
          "unavailable",
          "Check the existing workspace task before retrying (" +
            (result.ok ? "pending" : result.error.code) +
            ")",
        );
      return result.started;
    },
    async workspaceStatus({ sessionIds }) {
      const tree = await deps.projects.readTree();
      const tasks = tree.tasks.filter(
        (task) =>
          task.hostId === "local" &&
          task.projectId === projectId &&
          task.workspacePath === workspacePath &&
          !task.workspaceIdentity?.trim() &&
          task.worktreeRoot,
      );
      const ids = sessionIds && new Set(sessionIds);
      const selected = ids ? tasks.filter((task) => ids.has(task.taskId)) : tasks.slice(0, 40);
      if (ids && selected.length !== ids.size)
        throw new SessionControlError(
          "forbidden",
          "Requested worktree task is not available in this project",
        );
      getAppControlBinding(context);
      const reports = await Promise.all(
        selected.map(async (task) => {
          const sessionId = task.taskId;
          const summary = task.changeSummary;
          const changes = summary && {
            fileCount: summary.fileCount,
            added: summary.added,
            removed: summary.removed,
          };
          const live = deps.activitySummary?.(workspacePath, sessionId);
          const status =
            live?.pendingInteraction ||
            live?.pendingInteractionSummary?.permissionCount ||
            live?.pendingInteractionSummary?.userInputCount
              ? ("waiting" as const)
              : live?.phase === "running" || live?.phase === "prewarming" || live?.hasBackgroundWork
                ? ("running" as const)
                : (live?.lastOutcome ?? task.status ?? ("unknown" as const));
          let reply: string | undefined;
          if (ids && status === "completed") {
            getAppControlBinding(context);
            const messages = await deps.agent.readSessionMessages({
              workspacePath,
              sessionId,
              limit: 8,
              direction: "latest",
            });
            const last = messages.findLast((message) => message.info.role === "assistant");
            reply = last?.parts
              .filter((part) => part.type === "text")
              .map((part) => part.text)
              .join("\n")
              .slice(0, 3200);
          }
          return { sessionId, title: task.title.slice(0, 200), status, changes, reply };
        }),
      );
      getAppControlBinding(context);
      return { tasks: reports, total: tasks.length };
    },
  };
}
