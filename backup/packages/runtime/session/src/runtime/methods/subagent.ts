import { createChildTraceContext, createSessionId, SessionEventType } from "@ling/contracts";
import type { DesktopDelegation, DelegatedResult } from "@ling/pi-runtime/contract";
import { SessionCoordinator, type SessionContext } from "../session-coordinator.js";
import type { RegularTurnLoopState } from "./turn-loop-state.js";
import { resolveSubagentSelection } from "../helpers/subagent-selection.js";

const piChildTools = ["read", "grep", "find", "ls", "bash", "edit", "write"];

export async function prepareDelegation(
  parent: SessionContext,
  security: import("@ling/shared").PiSecurity,
  state: RegularTurnLoopState,
  canUse: (name: string) => boolean,
  parentMessage: () => string | undefined,
): Promise<DesktopDelegation | undefined> {
  if (
    parent.config.taskType === "subagent_child" ||
    parent.config.subagents?.enabled === false ||
    !canUse("subagent")
  )
    return;
  // 派发可能晚于会话状态更新。子任务必须沿用本轮开始时的权限。
  const mode = parent.getMode();
  const trace = state.turnTraceContext;
  await parent.prepareAgentDefinitions({ signal: state.turnAbortSignal, traceContext: trace });
  const agents = parent.getAgentDefinitions().activeAgents;
  if (!agents.length) return;
  return {
    agents,
    async run(profile, task, parentToolCallId, toolSignal, description = task) {
      const taskId = crypto.randomUUID();
      const executionId = crypto.randomUUID();
      const childSessionId = createSessionId();
      const controller = new AbortController();
      const signal = AbortSignal.any([
        parent.shutdownSignal,
        state.turnAbortSignal,
        controller.signal,
        ...(toolSignal ? [toolSignal] : []),
      ]);
      signal.throwIfAborted();
      const context = {
        agentId: taskId,
        agentType: profile.name,
        childSessionId,
        description,
        parentToolCallId,
        parentTurnId: state.turnId,
      };
      const childTrace = createChildTraceContext(trace, {
        sessionId: childSessionId,
        rootSessionId: trace.rootSessionId ?? parent.sessionId,
        attributes: { agentId: taskId, agentType: profile.name, parentToolCallId },
      });
      const startedAt = Date.now();
      const base = { ...context, taskId, executionId, parentMessageId: parentMessage() };
      let child: SessionCoordinator | undefined;
      let spawned = false;
      let result = "Subagent failed";
      let status: DelegatedResult["status"] = "failed";
      try {
        const model = state.model;
        const { selection } = resolveSubagentSelection({
          profileSelection: profile.modelSelection,
          parentSelection: {
            providerId: model.providerId,
            modelId: model.modelId,
            options: { reasoningLevel: model.options.reasoningLevel },
          },
          resolveSelection: parent.resolveEffectiveModelSelection,
        });
        const allow = profile.tools?.map((t) => t.toLowerCase());
        const deny = profile.disallowedTools?.map((t) => t.toLowerCase());
        const tools = piChildTools.filter(
          (name) =>
            canUse(name) &&
            (!allow || allow.includes("*") || allow.includes(name)) &&
            !deny?.includes(name) &&
            !deny?.includes("*") &&
            (profile.permissionMode !== "plan" || ["read", "ls", "grep", "find"].includes(name)),
        );
        child = new SessionCoordinator(
          childSessionId,
          {
            workingDirectory: parent.workingDirectory,
            workspaceIdentity: parent.config.workspaceIdentity,
            workspaceKey: parent.config.workspaceKey,
            workspacePath: parent.config.workspacePath,
            modelSelection: selection,
            modelStreaming: parent.config.modelStreaming,
            modelContextBudgetStrategy: parent.config.modelContextBudgetStrategy,
            mode,
            planEnabled: profile.permissionMode === "plan",
            taskType: "subagent_child",
            parentSessionId: parent.sessionId,
            agentName: profile.name,
            subagentContext: { agentPrompt: profile.systemPrompt },
            toolAllowlist: tools,
            subagents: { enabled: false },
            maxTurns: profile.maxTurns ?? parent.config.subagents?.maxTurns ?? 32,
          },
          {
            readPiSecurity: async () => security,
            createPiBinding: parent.createPiBinding,
            eventStore: parent.eventStore,
            sessionStore: parent.sessionStore,
            now: parent.now,
            traceContext: childTrace,
            logger: parent.logger,
            contextSourcePort: parent.contextSourcePort,
            ...parent.createChildClientPorts(context),
            modelRequestAdmission: parent.modelRequestAdmission,
            modelFactory: profile.modelSelection ? parent.modelFactory : () => model,
            isRemoteWorkspace: parent.isRemoteWorkspace,
            appVersion: parent.appVersion,
            eventSink: {
              onSessionEvent: async (event) => {
                await parent.notifyEventSinks(event, childTrace);
              },
            },
          },
        );
        // 先落库再发布，避免监控点开新任务时还读不到子会话。
        await child.ensureSessionPersistedForExternalActivity(description, {
          traceContext: childTrace,
        });
        signal.throwIfAborted();
        parent.piChildren.set(taskId, { executionId, controller });
        const start = parent.createEvent(
          SessionEventType.SubagentSpawned,
          { ...base, status: "running", prompt: task, allowedTools: tools },
          trace,
        );
        await parent.appendEvent(start, trace);
        state.events.push(start);
        spawned = true;
        signal.throwIfAborted();
        const turn = await child.executeTurn(task, undefined, {
          abortSignal: signal,
          inputSource: "subagent",
          inputPresentation: "coordinator_input",
          traceContext: childTrace,
        });
        signal.throwIfAborted();
        result = turn.response;
        status = "completed";
      } catch (error) {
        status = signal.aborted ? "stopped" : "failed";
        result = signal.aborted ? "Subagent cancelled" : "Subagent failed";
        if (!signal.aborted)
          parent.logger?.warn("Pi subagent failed", {
            childSessionId,
            errorType: error instanceof Error ? error.name : "unknown",
          });
      } finally {
        parent.piChildren.delete(taskId);
        try {
          if (spawned) {
            const end = parent.createEvent(
              SessionEventType.SubagentStopped,
              { ...base, status, totalDurationMs: Date.now() - startedAt },
              trace,
            );
            await parent.appendEvent(end, trace);
            state.events.push(end);
          }
        } finally {
          await child?.close();
        }
      }
      return {
        taskId,
        agent: profile.name,
        task: description,
        childSessionId,
        status,
        result,
        startedAt,
        endedAt: Date.now(),
      };
    },
  };
}
