import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import {
  SessionEventType,
  CoreErrorType,
  createModelId,
  createModelProviderId,
  createSessionEvent,
  createSessionId,
  createTurnId,
  type ExecutionPort,
  type SessionEvent,
} from "@ling/contracts";

import { createTestAgentRuntime } from "./test-agent-runtime.js";
import { InMemoryRuntimeTaskRegistry } from "../src/runtime-task/registry.js";
import { BackgroundTaskTracker } from "../src/tool/executor/background-tasks.js";
import { updateRuntimeBackgroundTask } from "../src/tool/executor/background-task-registry.js";
import { createSubagentPort } from "../src/subagent/runner.js";
import { taskStopToolEntry } from "../src/tool/handlers/task-stop.js";
import { createTestSessionEventStore } from "./test-event-store.js";
import { createTestModelFactory } from "./test-runtime-model.js";

function deferred<T = void>(): {
  promise: Promise<T>;
  reject: (error: unknown) => void;
  resolve: (value: T) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((innerResolve, innerReject) => {
    resolve = innerResolve;
    reject = innerReject;
  });
  return { promise, reject, resolve };
}

async function waitForCondition(predicate: () => boolean | Promise<boolean>): Promise<void> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 1_000) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error("Timed out waiting for condition");
}

describe("background task control", () => {
  it("stops running local Bash tasks through the runtime registry dispatcher", async () => {
    const sessionId = createSessionId("background-control-bash");
    const eventStore = createTestSessionEventStore();
    const runtimeTaskRegistry = new InMemoryRuntimeTaskRegistry();
    const startedAt = new Date(0);
    const completedAt = new Date(1);
    const cancelledTaskIds: string[] = [];
    const executionPort: ExecutionPort = {
      async run() {
        throw new Error("run should not be called");
      },
      async cancelBackgroundTask(taskId) {
        cancelledTaskIds.push(taskId);
        return {
          taskId,
          status: "cancelled",
          startedAt,
          completedAt,
          stdoutTail: "cancelled",
        };
      },
    };
    runtimeTaskRegistry.register({
      agentId: "bash_bg",
      agentType: "local_bash",
      command: "npm run dev",
      description: "npm run dev",
      isBackgrounded: true,
      startedAt,
      status: "running",
      taskId: "bash_bg",
      taskType: "local_bash",
      type: "local_bash",
    } as never);
    await eventStore.append(
      createSessionEvent(SessionEventType.BackgroundTaskStarted, sessionId, {
        cancellable: true,
        command: "npm run dev",
        startedAt,
        status: "running",
        taskId: "bash_bg",
        terminalId: "bash_bg",
        toolCallId: "tool_bash",
        toolName: "Bash",
      }),
    );
    const runtime = createTestAgentRuntime(
      sessionId,
      { mode: "build" },
      { eventStore, executionPort, runtimeTaskRegistry },
    );

    const result = await runtime.cancelBackgroundTask("bash_bg");
    const events = await eventStore.getEvents(sessionId);

    expect(cancelledTaskIds).toEqual(["bash_bg"]);
    expect(result).toMatchObject({
      cancelled: true,
      status: "cancelled",
      taskId: "bash_bg",
    });
    expect(
      events.filter((event) => event.type === SessionEventType.BackgroundTaskUpdated),
    ).toHaveLength(1);
    expect(
      events.filter((event) => event.type === SessionEventType.BackgroundTaskCompleted),
    ).toHaveLength(0);
  });

  it("does not ask the execution port to stop an unknown UI-control task", async () => {
    const sessionId = createSessionId("background-control-missing-ui");
    const eventStore = createTestSessionEventStore();
    let cancelCalled = false;
    const runtime = createTestAgentRuntime(
      sessionId,
      { mode: "build" },
      {
        eventStore,
        executionPort: {
          async run() {
            throw new Error("run should not be called");
          },
          async cancelBackgroundTask() {
            cancelCalled = true;
            return undefined;
          },
        },
      },
    );

    const result = await runtime.cancelBackgroundTask("missing_bg");

    expect(cancelCalled).toBe(false);
    expect(result).toMatchObject({
      cancelled: false,
      reason: "background_task_not_found",
      status: "lost",
      taskId: "missing_bg",
    });
  });

  it("marks a registry-backed local Bash task lost when the execution adapter no longer has it", async () => {
    const sessionId = createSessionId("background-control-bash-lost-adapter");
    const eventStore = createTestSessionEventStore();
    const runtimeTaskRegistry = new InMemoryRuntimeTaskRegistry();
    const startedAt = new Date(0);
    const executionPort: ExecutionPort = {
      async run() {
        throw new Error("run should not be called");
      },
      async cancelBackgroundTask() {
        return undefined;
      },
    };
    runtimeTaskRegistry.register({
      agentId: "bash_lost_adapter",
      agentType: "local_bash",
      command: "sleep 999",
      description: "sleep 999",
      isBackgrounded: true,
      startedAt,
      status: "running",
      taskId: "bash_lost_adapter",
      taskType: "local_bash",
      type: "local_bash",
    } as never);
    const runtime = createTestAgentRuntime(
      sessionId,
      { mode: "build" },
      { eventStore, executionPort, runtimeTaskRegistry },
    );

    const result = await runtime.cancelBackgroundTask("bash_lost_adapter");
    const events = await eventStore.getEvents(sessionId);

    expect(result).toMatchObject({
      cancelled: false,
      reason: "background_task_not_found",
      status: "lost",
      taskId: "bash_lost_adapter",
    });
    expect(runtimeTaskRegistry.get("bash_lost_adapter")).toMatchObject({
      status: "lost",
    });
    expect(
      events.filter((event) => event.type === SessionEventType.BackgroundTaskCompleted),
    ).toHaveLength(1);
  });

  it("returns strict not-found and not-running results for model-tool callers", async () => {
    const sessionId = createSessionId("background-control-strict");
    const eventStore = createTestSessionEventStore();
    const runtimeTaskRegistry = new InMemoryRuntimeTaskRegistry();
    runtimeTaskRegistry.register({
      agentId: "terminal_bg",
      agentType: "local_bash",
      description: "finished",
      isBackgrounded: true,
      startedAt: new Date(0),
      status: "completed",
      taskId: "terminal_bg",
      taskType: "local_bash",
      type: "local_bash",
    } as never);
    const runtime = createTestAgentRuntime(
      sessionId,
      { mode: "build" },
      {
        eventStore,
        runtimeTaskRegistry,
        executionPort: {
          async run() {
            throw new Error("run should not be called");
          },
        },
      },
    );

    await expect(
      (runtime as any).stopBackgroundTask("missing_bg", {
        strict: true,
      }),
    ).resolves.toMatchObject({
      ok: false,
      reason: "background_task_not_found",
      taskId: "missing_bg",
    });
    await expect(
      (runtime as any).stopBackgroundTask("terminal_bg", {
        strict: true,
      }),
    ).resolves.toMatchObject({
      ok: false,
      reason: "background_task_not_running",
      status: "completed",
      taskId: "terminal_bg",
      type: "local_bash",
    });
  });

  it("treats stopped runtime task results as successful cancellation", async () => {
    const sessionId = createSessionId("background-control-stopped-status");
    const eventStore = createTestSessionEventStore();
    const runtimeTaskRegistry = new InMemoryRuntimeTaskRegistry();
    runtimeTaskRegistry.register({
      agentId: "agent_stopped",
      agentType: "general-purpose",
      description: "stoppable agent",
      isBackgrounded: true,
      outputFile: "/tmp/agent_stopped/output.txt",
      parentToolCallId: "tool_agent_stopped",
      startedAt: new Date(0),
      status: "running",
      taskId: "agent_stopped",
      taskType: "local_agent",
      type: "local_agent",
    } as never);
    const runtime = createTestAgentRuntime(
      sessionId,
      { mode: "build" },
      {
        eventStore,
        runtimeTaskRegistry,
        subagentPort: {
          async launch() {
            throw new Error("launch should not be called");
          },
          async run() {
            throw new Error("run should not be called");
          },
          async stopTask(taskId) {
            return {
              agentId: taskId,
              agentType: "general-purpose",
              childSessionId: "child_stopped" as never,
              description: "stoppable agent",
              isBackgrounded: true,
              outputFile: "/tmp/agent_stopped/output.txt",
              parentToolCallId: "tool_agent_stopped",
              parentSessionId: sessionId,
              prompt: "stop",
              startedAt: new Date(0),
              status: "stopped",
              taskId,
              taskType: "local_agent",
              type: "local_agent",
            } as never;
          },
        },
      },
    );

    await expect(runtime.cancelBackgroundTask("agent_stopped")).resolves.toMatchObject({
      cancelled: true,
      status: "cancelled",
      taskId: "agent_stopped",
    });
  });

  it("returns unsupported for runtime task types without a stop handler", async () => {
    const sessionId = createSessionId("background-control-unsupported");
    const eventStore = createTestSessionEventStore();
    const runtimeTaskRegistry = new InMemoryRuntimeTaskRegistry();
    runtimeTaskRegistry.register({
      agentId: "unsupported_bg",
      agentType: "unsupported_task",
      description: "unsupported",
      isBackgrounded: true,
      startedAt: new Date(0),
      status: "running",
      taskId: "unsupported_bg",
      taskType: "unsupported_task",
      type: "unsupported_task",
    } as never);
    const runtime = createTestAgentRuntime(
      sessionId,
      { mode: "build" },
      { eventStore, runtimeTaskRegistry },
    );

    await expect((runtime as any).stopBackgroundTask("unsupported_bg", {})).resolves.toMatchObject({
      ok: false,
      reason: "background_task_cancel_not_supported",
      taskId: "unsupported_bg",
      type: "unsupported_task",
    });
  });

  it("stops running local Agent tasks through the subagent port", async () => {
    const sessionId = createSessionId("background-control-agent");
    const eventStore = createTestSessionEventStore();
    const runtimeTaskRegistry = new InMemoryRuntimeTaskRegistry();
    const stoppedTaskIds: string[] = [];
    runtimeTaskRegistry.register({
      agentId: "agent_bg",
      agentType: "general-purpose",
      description: "research",
      isBackgrounded: true,
      outputFile: "/tmp/agent_bg/output.txt",
      parentToolCallId: "tool_agent",
      startedAt: new Date(0),
      status: "running",
      taskId: "agent_bg",
      taskType: "local_agent",
      type: "local_agent",
    } as never);
    const runtime = createTestAgentRuntime(
      sessionId,
      { mode: "build" },
      {
        eventStore,
        runtimeTaskRegistry,
        subagentPort: {
          async launch() {
            throw new Error("launch should not be called");
          },
          async run() {
            throw new Error("run should not be called");
          },
          async stopTask(taskId, options) {
            stoppedTaskIds.push(`${taskId}:${options?.initiator}`);
            return {
              agentId: taskId,
              agentType: "general-purpose",
              description: "research",
              outputFile: "/tmp/agent_bg/output.txt",
              startedAt: new Date(0),
              status: "killed",
              taskId,
            };
          },
        },
      },
    );

    const result = await runtime.cancelBackgroundTask("agent_bg");

    // GUI 入口是用户的停止：停止者随 stopTask 传给 subagent，终态通知据此写 "was stopped by user"。
    expect(stoppedTaskIds).toEqual(["agent_bg:user"]);
    expect(result).toMatchObject({
      cancelled: true,
      status: "cancelled",
      taskId: "agent_bg",
    });
  });

  it("uses the local Agent description as the TaskStop command", async () => {
    const sessionId = createSessionId("background-control-agent-command");
    const eventStore = createTestSessionEventStore();
    const runtimeTaskRegistry = new InMemoryRuntimeTaskRegistry();
    const prompt = "Read every source and return a complete multi-section report.";
    runtimeTaskRegistry.register({
      agentId: "agent_command",
      agentType: "general-purpose",
      description: "Research the current odds",
      isBackgrounded: true,
      prompt,
      startedAt: new Date(0),
      status: "running",
      taskId: "agent_command",
      taskType: "local_agent",
      type: "local_agent",
    } as never);
    await eventStore.append(
      createSessionEvent(SessionEventType.BackgroundTaskStarted, sessionId, {
        cancellable: true,
        command: prompt,
        description: "Research the current odds",
        startedAt: new Date(0),
        status: "running",
        taskId: "agent_command",
        terminalId: "agent_command",
        toolCallId: "tool_agent_command",
        toolName: "Agent",
      }),
    );
    const runtime = createTestAgentRuntime(
      sessionId,
      { mode: "build" },
      {
        eventStore,
        runtimeTaskRegistry,
        subagentPort: {
          async launch() {
            throw new Error("launch should not be called");
          },
          async run() {
            throw new Error("run should not be called");
          },
          async stopTask(taskId) {
            return {
              agentId: taskId,
              agentType: "general-purpose",
              description: "Research the current odds",
              startedAt: new Date(0),
              status: "killed",
              taskId,
            };
          },
        },
      },
    );

    await expect(
      (runtime as any).stopBackgroundTask("agent_command", { strict: true }),
    ).resolves.toMatchObject({
      command: "Research the current odds",
      ok: true,
      status: "killed",
      taskId: "agent_command",
      type: "local_agent",
    });
  });

  it("aborts a running background subagent and enqueues one stopped notification", async () => {
    const sessionId = createSessionId("background-control-agent-port");
    const turnId = createTurnId("turn_background_control_agent_port");
    const outputRootDir = await mkdtemp(join(tmpdir(), "ling-background-control-agent-port-"));
    const aborted = deferred();
    let abortObserved = false;
    const notifications: string[] = [];
    const notificationOriginMetas: unknown[] = [];
    const notificationArtifactStates: Array<{ exists: boolean; content: string }> = [];
    const emittedEvents: Array<{ type: SessionEventType; payload: unknown }> = [];
    const backgroundCompletedAbortStates: boolean[] = [];
    const registry = new InMemoryRuntimeTaskRegistry();
    const port = createSubagentPort({
      createAgentId: () => "agent_stop",
      emitParentEvent: async (event) => {
        if (event.type === SessionEventType.BackgroundTaskCompleted) {
          backgroundCompletedAbortStates.push(abortObserved);
        }
        emittedEvents.push({ type: event.type, payload: event.payload });
      },
      enqueueParentTaskNotification: (notification) => {
        const outputFile = notification.text.match(/<output-file>([^<]+)<\/output-file>/u)?.[1];
        notificationArtifactStates.push({
          exists: outputFile ? existsSync(outputFile) : false,
          content: outputFile && existsSync(outputFile) ? readFileSync(outputFile, "utf8") : "",
        });
        notifications.push(notification.text);
        notificationOriginMetas.push(notification.originMeta);
      },
      outputRootDir,
      runtimeTaskRegistry: registry,
      async runSubagent(request, options) {
        await request.onSessionReady?.();
        return await new Promise((_, reject) => {
          options?.signal?.addEventListener(
            "abort",
            () => {
              abortObserved = true;
              aborted.resolve();
              reject(options.signal?.reason ?? new Error("aborted"));
            },
            { once: true },
          );
        });
      },
    });

    try {
      await port.start?.({
        agentType: "general-purpose",
        description: "Stop me",
        parentToolCallId: "tool_agent_stop",
        prompt: "Wait until stopped",
        sessionId,
        trace: {
          traceId: "trace_background_control_agent_port",
          spanId: "span_background_control_agent_port",
          sessionId,
          turnId,
        },
        turnId,
        workingDirectory: outputRootDir,
        workspaceRoot: outputRootDir,
      });

      const stopped = await port.stopTask?.("agent_stop", { initiator: "model" });
      await aborted.promise;

      expect(stopped).toMatchObject({
        status: "killed",
        taskId: "agent_stop",
      });
      expect(registry.get("agent_stop")).toMatchObject({
        notified: true,
        status: "killed",
      });
      expect(notifications).toHaveLength(1);
      expect(notifications[0]).toContain("<status>killed</status>");
      // TaskStop 传入的停止者进入通知；killed 通知不带 usage。
      expect(notifications[0]).toContain('<summary>Agent "Stop me" was stopped by Ling</summary>');
      expect(notifications[0]).not.toContain("<usage>");
      // 终态随 originMeta 结构化下发；killed 不带 error。
      expect(notificationOriginMetas).toEqual([
        {
          backgroundSource: "subagent",
          title: "Stop me",
          workId: "agent_stop",
          subagentResult: { status: "killed" },
        },
      ]);
      expect(notificationArtifactStates).toEqual([
        expect.objectContaining({
          exists: true,
          content: expect.stringContaining("Background agent task stopped."),
        }),
      ]);
      expect(backgroundCompletedAbortStates).toEqual([true]);
      expect(
        emittedEvents.filter((event) => event.type === SessionEventType.BackgroundTaskCompleted),
      ).toHaveLength(1);
    } finally {
      await rm(outputRootDir, { force: true, recursive: true });
    }
  });

  // 停止者全链路：停止入口 → runtime.stopBackgroundTask → subagent stopTask → killed 通知 summary。
  it.each([
    { initiator: "model", summary: "was stopped by Ling" },
    { initiator: "user", summary: "was stopped by user" },
  ])(
    "carries the $initiator stop initiator from the stop entry into the killed notification",
    async ({ initiator, summary }) => {
      const sessionId = createSessionId(`background-control-agent-initiator-${initiator}`);
      const turnId = createTurnId(`turn_background_control_agent_initiator_${initiator}`);
      const outputRootDir = await mkdtemp(
        join(tmpdir(), "ling-background-control-agent-initiator-"),
      );
      const aborted = deferred();
      const notifications: string[] = [];
      const registry = new InMemoryRuntimeTaskRegistry();
      const port = createSubagentPort({
        createAgentId: () => "agent_initiator",
        emitParentEvent: async () => {},
        enqueueParentTaskNotification: (notification) => {
          notifications.push(notification.text);
        },
        outputRootDir,
        runtimeTaskRegistry: registry,
        async runSubagent(request, options) {
          await request.onSessionReady?.();
          return await new Promise((_, reject) => {
            options?.signal?.addEventListener(
              "abort",
              () => {
                aborted.resolve();
                reject(options.signal?.reason ?? new Error("aborted"));
              },
              { once: true },
            );
          });
        },
      });
      const runtime = createTestAgentRuntime(
        sessionId,
        { mode: "build" },
        {
          eventStore: createTestSessionEventStore(),
          runtimeTaskRegistry: registry,
          subagentPort: port,
        },
      );

      try {
        await port.start?.({
          agentType: "general-purpose",
          description: "Stop me",
          parentToolCallId: "tool_agent_initiator",
          prompt: "Wait until stopped",
          sessionId,
          trace: {
            traceId: "trace_background_control_agent_initiator",
            spanId: "span_background_control_agent_initiator",
            sessionId,
            turnId,
          },
          turnId,
          workingDirectory: outputRootDir,
          workspaceRoot: outputRootDir,
        });

        if (initiator === "model") {
          // 模型入口：TaskStop 用 runtime 交给工具执行上下文的同一个绑定。
          await taskStopToolEntry.handler({ task_id: "agent_initiator" }, {
            backgroundTaskControlPort: {
              stopBackgroundTask: runtime.stopBackgroundTask.bind(runtime),
            },
            toolCallId: "tool_task_stop",
          } as never);
        } else {
          // App 入口：v4 cancelBackgroundWork 调 cancelBackgroundTask。
          await runtime.cancelBackgroundTask("agent_initiator");
        }
        await aborted.promise;

        expect(registry.get("agent_initiator")).toMatchObject({ status: "killed" });
        expect(notifications).toHaveLength(1);
        expect(notifications[0]).toContain(`<summary>Agent "Stop me" ${summary}</summary>`);
      } finally {
        await rm(outputRootDir, { force: true, recursive: true });
      }
    },
  );

  it("cleans up a background subagent when startup event emission fails before run starts", async () => {
    const sessionId = createSessionId("background-control-agent-startup-failure");
    const turnId = createTurnId("turn_background_control_agent_startup_failure");
    const outputRootDir = await mkdtemp(
      join(tmpdir(), "ling-background-control-agent-startup-failure-"),
    );
    const registry = new InMemoryRuntimeTaskRegistry();
    let runCalled = false;
    const port = createSubagentPort({
      createAgentId: () => "agent_startup_fail",
      emitParentEvent: async (event) => {
        if (event.type === SessionEventType.SubagentSpawned) {
          throw new Error("spawn event failed");
        }
      },
      enqueueParentTaskNotification: () => {},
      outputRootDir,
      runtimeTaskRegistry: registry,
      async runSubagent(request) {
        runCalled = true;
        await request.onSessionReady?.();
        throw new Error("run should not be called");
      },
    });

    try {
      await expect(
        port.start?.({
          agentType: "general-purpose",
          description: "Fail before run",
          parentToolCallId: "tool_agent_startup_fail",
          prompt: "This should not start",
          sessionId,
          trace: {
            traceId: "trace_background_control_agent_startup_failure",
            spanId: "span_background_control_agent_startup_failure",
            sessionId,
            turnId,
          },
          turnId,
          workingDirectory: outputRootDir,
          workspaceRoot: outputRootDir,
        }),
      ).rejects.toThrow("spawn event failed");

      expect(runCalled).toBe(true);
      expect(registry.get("agent_startup_fail")).toBeUndefined();
    } finally {
      await rm(outputRootDir, { force: true, recursive: true });
    }
  });

  it("keeps a stopped background subagent terminal even when notification enqueue fails", async () => {
    const sessionId = createSessionId("background-control-agent-stop-finalize-failure");
    const turnId = createTurnId("turn_background_control_agent_stop_final_failure");
    const outputRootDir = await mkdtemp(
      join(tmpdir(), "ling-background-control-agent-stop-finalize-failure-"),
    );
    const aborted = deferred();
    let abortObserved = false;
    const registry = new InMemoryRuntimeTaskRegistry();
    const events: SessionEvent[] = [];
    const port = createSubagentPort({
      createAgentId: () => "agent_stop_finalize_fail",
      emitParentEvent: async (event) => {
        events.push(event);
      },
      enqueueParentTaskNotification: () => {
        throw new Error("enqueue failed");
      },
      outputRootDir,
      runtimeTaskRegistry: registry,
      async runSubagent(request, options) {
        await request.onSessionReady?.();
        return await new Promise((_, reject) => {
          options?.signal?.addEventListener(
            "abort",
            () => {
              abortObserved = true;
              aborted.resolve();
              reject(options.signal?.reason ?? new Error("aborted"));
            },
            { once: true },
          );
        });
      },
    });

    try {
      await port.start?.({
        agentType: "general-purpose",
        description: "Stop finalize failure",
        parentToolCallId: "tool_agent_stop_finalize_fail",
        prompt: "Wait until stopped",
        sessionId,
        trace: {
          traceId: "trace_background_control_agent_stop_final_failure",
          spanId: "span_background_control_agent_stop_final_failure",
          sessionId,
          turnId,
        },
        turnId,
        workingDirectory: outputRootDir,
        workspaceRoot: outputRootDir,
      });

      await expect(port.stopTask?.("agent_stop_finalize_fail")).rejects.toThrow(
        "stopped notification was not enqueued",
      );

      expect(abortObserved).toBe(true);
      expect(registry.get("agent_stop_finalize_fail")).toMatchObject({
        status: "killed",
      });
      expect(
        events.filter((event) => event.type === SessionEventType.BackgroundTaskCompleted),
      ).toHaveLength(1);
      expect(events.filter((event) => event.type === SessionEventType.SubagentStopped)).toEqual([
        expect.objectContaining({
          payload: expect.objectContaining({
            executionId: registry.get("agent_stop_finalize_fail")?.executionId,
            status: "stopped",
          }),
        }),
      ]);
    } finally {
      await rm(outputRootDir, { force: true, recursive: true });
    }
  });

  it.each([
    { background: false, blockedArtifact: "output.txt" },
    { background: false, blockedArtifact: "metadata.json" },
    { background: true, blockedArtifact: "output.txt" },
    { background: true, blockedArtifact: "metadata.json" },
  ])(
    "publishes stopped lifecycle after $blockedArtifact write failure (background=$background)",
    async ({ background, blockedArtifact }) => {
      const sessionId = createSessionId("agent-stop-artifact-failure");
      const turnId = createTurnId("turn_agent_stop_artifact_failure");
      const outputRootDir = await mkdtemp(join(tmpdir(), "ling-agent-stop-artifact-failure-"));
      const registry = new InMemoryRuntimeTaskRegistry();
      const events: SessionEvent[] = [];
      const notifications: string[] = [];
      let abortObserved = false;
      const port = createSubagentPort({
        createAgentId: () => "agent_stop_artifact_failure",
        emitParentEvent: async (event) => {
          events.push(event);
        },
        enqueueParentTaskNotification: (notification) => {
          notifications.push(notification.text);
        },
        outputRootDir,
        runtimeTaskRegistry: registry,
        async runSubagent(request, options) {
          await request.onSessionReady?.();
          return await new Promise((_, reject) => {
            const onAbort = () => {
              abortObserved = true;
              reject(options?.signal?.reason);
            };
            if (options?.signal?.aborted) onAbort();
            else options?.signal?.addEventListener("abort", onAbort, { once: true });
          });
        },
      });
      try {
        const request = {
          agentType: "general-purpose",
          description: "Stop with failed artifact write",
          parentToolCallId: "tool_stop_artifact_failure",
          prompt: "Wait until stopped",
          sessionId,
          trace: {
            traceId: "trace_stop_artifact_failure",
            spanId: "span_stop_artifact_failure",
            sessionId,
            turnId,
          },
          turnId,
          workingDirectory: outputRootDir,
          workspaceRoot: outputRootDir,
        };
        const running = background ? undefined : port.run(request);
        const foregroundResult = running?.catch((error: unknown) => error);
        if (background) await port.start?.(request);
        else
          await waitForCondition(() =>
            events.some((event) => event.type === SessionEventType.SubagentSpawned),
          );
        const task = registry.get("agent_stop_artifact_failure")!;
        const blockedPath = join(dirname(task.outputFile!), blockedArtifact);
        await rm(blockedPath, { force: true });
        await mkdir(blockedPath);
        await expect(
          port.stopTask?.(task.taskId, {
            expectedExecutionId: task.executionId,
            initiator: "user",
          }),
        ).rejects.toMatchObject({ path: blockedPath });
        expect(abortObserved).toBe(true);
        expect(registry.get(task.taskId)?.status).toBe("killed");
        expect(events.filter((event) => event.type === SessionEventType.SubagentStopped)).toEqual([
          expect.objectContaining({
            payload: expect.objectContaining({
              childSessionId: task.childSessionId,
              executionId: task.executionId,
              status: "stopped",
            }),
          }),
        ]);
        expect(
          events.filter((event) => event.type === SessionEventType.BackgroundTaskCompleted),
        ).toHaveLength(background ? 1 : 0);
        expect(notifications).toHaveLength(background ? 1 : 0);
        if (foregroundResult)
          expect(await foregroundResult).toMatchObject({ type: CoreErrorType.ToolCancelled });
        const eventCount = events.length;
        await expect(
          port.stopTask?.(task.taskId, { expectedExecutionId: task.executionId }),
        ).resolves.toBeUndefined();
        expect(events).toHaveLength(eventCount);
      } finally {
        await port.close?.();
        await rm(outputRootDir, { force: true, recursive: true });
      }
    },
  );

  it("aborts a SendMessage-resumed background subagent when it is stopped", async () => {
    const sessionId = createSessionId("background-control-agent-resume");
    const turnId = createTurnId("turn_background_control_agent_resume");
    const childSessionId = createSessionId("subagent_agent_resume");
    const outputRootDir = await mkdtemp(join(tmpdir(), "ling-background-control-agent-resume-"));
    const agentOutputDir = join(outputRootDir, sessionId, "agent_resume");
    const aborted = deferred();
    const parentEvents: SessionEvent[] = [];
    const registry = new InMemoryRuntimeTaskRegistry();
    registry.register({
      agentId: "agent_resume",
      agentType: "general-purpose",
      childSessionId,
      description: "Resume me",
      isBackgrounded: true,
      parentSessionId: sessionId,
      parentToolCallId: "tool_agent_resume",
      prompt: "Original prompt",
      startedAt: new Date(0),
      status: "completed",
      taskId: "agent_resume",
      taskType: "local_agent",
      traceContext: {
        traceId: "trace_background_control_agent_resume",
        spanId: "span_background_control_agent_resume",
        sessionId,
        turnId,
      },
      turnId,
      type: "local_agent",
    } as never);
    const port = createSubagentPort({
      createAgentId: () => "unused_agent_id",
      emitParentEvent: async (event) => {
        parentEvents.push(event);
      },
      enqueueParentTaskNotification: () => {},
      outputRootDir,
      runtimeTaskRegistry: registry,
      async runSubagent(request, options) {
        await request.onSessionReady?.();
        return await new Promise((_, reject) => {
          options?.signal?.addEventListener(
            "abort",
            () => {
              aborted.resolve();
              reject(options.signal?.reason ?? new Error("aborted"));
            },
            { once: true },
          );
        });
      },
    });

    try {
      const result = await port.sendMessage?.({
        message: "Continue in background",
        parentToolCallId: "tool_agent_resume_send",
        sessionId,
        summary: "Continue resumed work",
        to: "agent_resume",
        trace: {
          traceId: "trace_background_control_agent_resume_send",
          spanId: "span_background_control_agent_resume_send",
          sessionId,
          turnId,
        },
        turnId,
        workingDirectory: outputRootDir,
        workspaceRoot: outputRootDir,
      });

      expect(result).toMatchObject({
        agentId: "agent_resume",
        delivery: "resumed_background",
        message: `Agent "agent_resume" was stopped (completed); resumed it in the background with your message. You'll be notified when it finishes. Output: ${join(agentOutputDir, "output.txt")}`,
        outputFile: join(agentOutputDir, "output.txt"),
        status: "success",
        taskId: "agent_resume",
      });
      const resumedStartEvents = parentEvents.filter(
        (event) =>
          event.type === SessionEventType.SubagentSpawned ||
          event.type === SessionEventType.BackgroundTaskStarted,
      );
      expect(resumedStartEvents.map((event) => event.type)).toEqual([
        SessionEventType.SubagentSpawned,
      ]);
      expect(resumedStartEvents[0]?.payload).toMatchObject({
        agentId: "agent_resume",
        background: true,
        childSessionId,
        resumed: true,
        status: "running",
      });

      const stopped = await port.stopTask?.("agent_resume");
      await Promise.race([
        aborted.promise,
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("resumed subagent was not aborted")), 100),
        ),
      ]);

      expect(stopped).toMatchObject({
        status: "killed",
        taskId: "agent_resume",
      });
      expect(registry.get("agent_resume")).toMatchObject({
        status: "killed",
      });
    } finally {
      await rm(outputRootDir, { force: true, recursive: true });
    }
  });

  it("rejects a stale execution token after SendMessage resumes the same taskId", async () => {
    const sessionId = createSessionId("background-control-agent-stale-stop");
    const turnId = createTurnId("turn_background_control_agent_stale_stop");
    const outputRootDir = await mkdtemp(join(tmpdir(), "ling-agent-stale-stop-"));
    const registry = new InMemoryRuntimeTaskRegistry();
    const notifications: string[] = [];
    const events: SessionEvent[] = [];
    const port = createSubagentPort({
      createAgentId: () => "agent_stale_stop",
      emitParentEvent: async (event) => {
        events.push(event);
      },
      enqueueParentTaskNotification: (notification) => {
        notifications.push(notification.text);
      },
      outputRootDir,
      runtimeTaskRegistry: registry,
      async runSubagent(request, options) {
        await request.onSessionReady?.();
        return await new Promise((_, reject) => {
          options?.signal?.addEventListener("abort", () => reject(options.signal?.reason), {
            once: true,
          });
        });
      },
    });
    const trace = {
      traceId: "trace_agent_stale_stop",
      spanId: "span_agent_stale_stop",
      sessionId,
      turnId,
    };
    try {
      await port.start?.({
        agentType: "general-purpose",
        description: "Stop old generation",
        parentToolCallId: "tool_stale",
        prompt: "Wait",
        sessionId,
        trace,
        turnId,
        workingDirectory: outputRootDir,
        workspaceRoot: outputRootDir,
      });
      const firstExecutionId = (
        registry.get("agent_stale_stop") as { executionId?: string } | undefined
      )?.executionId;
      expect(firstExecutionId).toBeTruthy();
      await port.stopTask?.("agent_stale_stop", { expectedExecutionId: firstExecutionId });
      await waitForCondition(() => registry.get("agent_stale_stop")?.status === "killed");
      const sent = await port.sendMessage?.({
        to: "agent_stale_stop",
        message: "Continue",
        parentToolCallId: "tool_resume",
        sessionId,
        trace,
        turnId,
        workingDirectory: outputRootDir,
        workspaceRoot: outputRootDir,
      });
      expect(sent?.delivery).toBe("resumed_background");
      const secondExecutionId = (
        registry.get("agent_stale_stop") as { executionId?: string } | undefined
      )?.executionId;
      expect(secondExecutionId).toBeTruthy();
      expect(secondExecutionId).not.toBe(firstExecutionId);
      const oldStop = await port.stopTask?.("agent_stale_stop", {
        expectedExecutionId: firstExecutionId,
      });
      expect(oldStop).toBeUndefined();
      expect(registry.get("agent_stale_stop")?.status).toBe("running");
      expect(notifications).toHaveLength(1);
      await port.stopTask?.("agent_stale_stop", { expectedExecutionId: secondExecutionId });
      await waitForCondition(() => registry.get("agent_stale_stop")?.status === "killed");
      expect(notifications).toHaveLength(2);
      expect(
        events.filter((event) => event.type === SessionEventType.SubagentSpawned),
      ).toHaveLength(2);
    } finally {
      await port.close?.();
      await rm(outputRootDir, { force: true, recursive: true });
    }
  });

  it("stops a foreground child without a background notification or failed overwrite", async () => {
    const sessionId = createSessionId("foreground-control-agent-stop");
    const turnId = createTurnId("turn_foreground_control_agent_stop");
    const outputRootDir = await mkdtemp(join(tmpdir(), "ling-foreground-control-agent-"));
    const registry = new InMemoryRuntimeTaskRegistry();
    const notifications: string[] = [];
    const events: SessionEvent[] = [];
    const port = createSubagentPort({
      createAgentId: () => "agent_foreground_stop",
      emitParentEvent: async (event) => {
        events.push(event);
      },
      enqueueParentTaskNotification: (notification) => {
        notifications.push(notification.text);
      },
      outputRootDir,
      runtimeTaskRegistry: registry,
      async runSubagent(request, options) {
        await request.onSessionReady?.();
        return await new Promise((_, reject) => {
          options?.signal?.addEventListener("abort", () => reject(options.signal?.reason), {
            once: true,
          });
        });
      },
    });
    const trace = {
      traceId: "trace_foreground_stop",
      spanId: "span_foreground_stop",
      sessionId,
      turnId,
    };
    try {
      const running = port.run({
        agentType: "general-purpose",
        description: "Stop foreground",
        parentToolCallId: "tool_foreground",
        prompt: "Wait",
        sessionId,
        trace,
        turnId,
        workingDirectory: outputRootDir,
        workspaceRoot: outputRootDir,
      });
      await waitForCondition(() =>
        events.some((event) => event.type === SessionEventType.SubagentSpawned),
      );
      const executionId = (
        registry.get("agent_foreground_stop") as { executionId?: string } | undefined
      )?.executionId;
      expect(executionId).toBeTruthy();
      await port.stopTask?.("agent_foreground_stop", { expectedExecutionId: executionId });
      await expect(running).rejects.toMatchObject({ type: CoreErrorType.ToolCancelled });
      expect(registry.get("agent_foreground_stop")?.status).toBe("killed");
      expect(notifications).toEqual([]);
      expect(
        events.filter((event) => event.type === SessionEventType.SubagentStopped),
      ).toHaveLength(1);
    } finally {
      await port.close?.();
      await rm(outputRootDir, { force: true, recursive: true });
    }
  });

  it("lets the parent turn continue after a foreground Agent tool is stopped", async () => {
    const sessionId = createSessionId("foreground-stop-parent-continues");
    const outputRootDir = await mkdtemp(join(tmpdir(), "ling-foreground-stop-turn-"));
    const registry = new InMemoryRuntimeTaskRegistry();
    const events: SessionEvent[] = [];
    let parentRequests = 0;
    const port = createSubagentPort({
      createAgentId: () => "agent_parent_continues",
      emitParentEvent: async (event) => {
        events.push(event);
      },
      outputRootDir,
      runtimeTaskRegistry: registry,
      async runSubagent(request, options) {
        await request.onSessionReady?.();
        return await new Promise((_, reject) => {
          options?.signal?.addEventListener("abort", () => reject(options.signal?.reason), {
            once: true,
          });
        });
      },
    });
    const runtime = createTestAgentRuntime(
      sessionId,
      {
        mode: "yolo",
        modelSelection: {
          providerId: createModelProviderId("provider-test"),
          modelId: createModelId("parent-model"),
        },
        workingDirectory: outputRootDir,
        // 这个用例停的是前台 Agent，关闭「Agent 总在后台」开关（07-subagent.md「Ling 当前实现」）。
        subagents: { alwaysBackground: false },
      },
      {
        eventStore: createTestSessionEventStore(),
        runtimeTaskRegistry: registry,
        subagentPort: port,
        modelFactory: createTestModelFactory({
          async generateText() {
            parentRequests++;
            return parentRequests === 1
              ? {
                  finishReason: "tool-calls",
                  text: "",
                  toolCalls: [
                    {
                      id: "call_parent_agent_stop",
                      name: "Agent",
                      input: {
                        description: "Stop child only",
                        prompt: "Wait for stop",
                        subagent_type: "general-purpose",
                      },
                    },
                  ],
                  usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
                }
              : {
                  finishReason: "stop",
                  text: "Parent continued",
                  usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
                };
          },
        } as never),
      },
    );
    try {
      const turn = runtime.executeTurn("Stop this child, then continue");
      await waitForCondition(() =>
        events.some((event) => event.type === SessionEventType.SubagentSpawned),
      );
      const executionId = registry.get("agent_parent_continues")?.executionId;
      expect(executionId).toBeTruthy();
      await runtime.stopBackgroundTask("agent_parent_continues", {
        expectedExecutionId: executionId,
        initiator: "user",
        strict: true,
      });
      const result = await turn;
      expect(result).toMatchObject({ response: "Parent continued" });
      expect(parentRequests).toBe(2);
      expect(registry.get("agent_parent_continues")?.status).toBe("killed");
      expect(
        events.filter((event) => event.type === SessionEventType.SubagentStopped),
      ).toHaveLength(1);
    } finally {
      await port.close?.();
      await rm(outputRootDir, { force: true, recursive: true });
    }
  });

  it("keeps the first terminal decision when background completion races with stop", async () => {
    const sessionId = createSessionId("background-stop-completion-race");
    const turnId = createTurnId("turn_background_stop_completion_race");
    const outputRootDir = await mkdtemp(join(tmpdir(), "ling-stop-completion-race-"));
    const releaseCompletion = deferred<{
      response: string;
      traceId: string;
      events: SessionEvent[];
    }>();
    const registry = new InMemoryRuntimeTaskRegistry();
    const notifications: string[] = [];
    const events: SessionEvent[] = [];
    const port = createSubagentPort({
      createAgentId: () => "agent_completion_race",
      emitParentEvent: async (event) => {
        events.push(event);
      },
      enqueueParentTaskNotification: (notification) => {
        notifications.push(notification.text);
      },
      outputRootDir,
      runtimeTaskRegistry: registry,
      async runSubagent(request) {
        await request.onSessionReady?.();
        return releaseCompletion.promise;
      },
    });
    try {
      await port.start?.({
        agentType: "general-purpose",
        description: "Stop completion race",
        parentToolCallId: "tool_completion_race",
        prompt: "Wait",
        sessionId,
        trace: {
          traceId: "trace_completion_race",
          spanId: "span_completion_race",
          sessionId,
          turnId,
        },
        turnId,
        workingDirectory: outputRootDir,
        workspaceRoot: outputRootDir,
      });
      const executionId = registry.get("agent_completion_race")?.executionId;
      await port.stopTask?.("agent_completion_race", { expectedExecutionId: executionId });
      releaseCompletion.resolve({
        response: "late success",
        traceId: "trace_completion_race",
        events: [],
      });
      await port.close?.();
      expect(registry.get("agent_completion_race")?.status).toBe("killed");
      expect(notifications).toHaveLength(1);
      expect(
        events.filter((event) => event.type === SessionEventType.SubagentStopped),
      ).toHaveLength(1);
    } finally {
      releaseCompletion.resolve({
        response: "late success",
        traceId: "trace_completion_race",
        events: [],
      });
      await port.close?.();
      await rm(outputRootDir, { force: true, recursive: true });
    }
  });

  it("does not overwrite a terminal runtime task when a late tracker snapshot arrives", () => {
    const runtimeTaskRegistry = new InMemoryRuntimeTaskRegistry();
    runtimeTaskRegistry.register({
      agentId: "bash_race",
      agentType: "local_bash",
      description: "sleep 30",
      isBackgrounded: true,
      startedAt: new Date(0),
      status: "killed",
      taskId: "bash_race",
      taskType: "local_bash",
      type: "local_bash",
    } as never);

    updateRuntimeBackgroundTask(
      { runtimeTaskRegistry } as never,
      {
        id: "tool_bash_race",
        input: { command: "sleep 30" },
        name: "Bash",
      } as never,
      "bash_race",
      "completed",
      {
        taskId: "bash_race",
        status: "completed",
        startedAt: new Date(0),
        completedAt: new Date(1),
        stdoutTail: "done",
      },
    );

    expect(runtimeTaskRegistry.get("bash_race")).toMatchObject({
      status: "killed",
    });
    expect(runtimeTaskRegistry.get("bash_race")).not.toHaveProperty("stdoutTail");
  });

  it("emits non-cancellable terminal background task events", async () => {
    const sessionId = createSessionId("background-control-terminal-cancellable");
    const turnId = createTurnId("turn_background_control_terminal_cancellable");
    const events: Array<{ type: SessionEventType; payload: unknown }> = [];
    const tracker = new BackgroundTaskTracker({
      emitEvent: async (event) => {
        events.push({ type: event.type, payload: event.payload });
      },
      executionPort: {
        async run() {
          throw new Error("run should not be called");
        },
        async cancelBackgroundTask() {
          throw new Error("cancelBackgroundTask should not be called");
        },
        async waitForBackgroundTask() {
          return {
            taskId: "bash_terminal_cancellable",
            status: "completed",
            startedAt: new Date(0),
            completedAt: new Date(1),
            stdoutTail: "done",
          };
        },
      },
      getWorkingDirectory: () => "/tmp",
      getWorkspaceRoot: () => "/tmp",
      readFileState: new Map(),
      runtimeScope: "main",
      sessionId,
    } as never);

    await tracker.trackBackgroundTask(
      {
        id: "tool_bash_terminal_cancellable",
        input: { command: "echo done" },
        name: "Bash",
      } as never,
      {
        backgroundTaskId: "bash_terminal_cancellable",
        status: "backgrounded",
      },
      {
        traceId: "trace_background_control_terminal_cancellable",
        spanId: "span_background_control_terminal_cancellable",
        sessionId,
        turnId,
      },
      turnId,
    );

    await waitForCondition(() =>
      events.some((event) => event.type === SessionEventType.BackgroundTaskCompleted),
    );

    const completed = events.find(
      (event) => event.type === SessionEventType.BackgroundTaskCompleted,
    );
    expect(completed?.payload).toMatchObject({
      cancellable: false,
      status: "completed",
      taskId: "bash_terminal_cancellable",
    });
  });

  it("logs pid, exit code and duration of a background Bash process with its toolCallId", async () => {
    const sessionId = createSessionId("background-control-terminal-log");
    const turnId = createTurnId("turn_background_control_terminal_log");
    const logs: Array<{ message: string; context: Record<string, unknown> }> = [];
    const tracker = new BackgroundTaskTracker({
      emitEvent: async () => {},
      executionPort: {
        async run() {
          throw new Error("run should not be called");
        },
        async waitForBackgroundTask() {
          return {
            taskId: "bash_terminal_log",
            status: "failed",
            startedAt: new Date(0),
            completedAt: new Date(2_000),
            pid: 5824,
            result: {
              status: "failed",
              exitCode: 137,
              signal: "SIGKILL",
              durationMs: 2_000,
              pid: 5824,
            },
          };
        },
      },
      getWorkingDirectory: () => "/tmp",
      getWorkspaceRoot: () => "/tmp",
      logger: {
        info: (message: string, context?: Record<string, unknown>) =>
          logs.push({ message, context: context ?? {} }),
      },
      readFileState: new Map(),
      runtimeScope: "main",
      sessionId,
    } as never);

    await tracker.trackBackgroundTask(
      { id: "tool_bash_terminal_log", input: { command: "python big.py" }, name: "Bash" } as never,
      { backgroundTaskId: "bash_terminal_log", status: "backgrounded" },
      { traceId: "trace_terminal_log", spanId: "span_terminal_log", sessionId, turnId },
      turnId,
    );

    await waitForCondition(() =>
      logs.some((entry) => entry.context.event === "background_task.tracking.terminal"),
    );
    expect(
      logs.find((entry) => entry.context.event === "background_task.tracking.terminal")?.context,
    ).toMatchObject({
      durationMs: 2_000,
      exitCode: 137,
      pid: 5824,
      signal: "SIGKILL",
      taskId: "bash_terminal_log",
      toolCallId: "tool_bash_terminal_log",
    });
  });

  it.each([
    { settledBeforeTracking: true, expected: [] },
    { settledBeforeTracking: false, expected: [SessionEventType.BackgroundTaskStarted] },
  ])(
    "writes BackgroundTaskStarted for an Agent launch only while the runner has not settled it (settled first: $settledBeforeTracking)",
    async ({ settledBeforeTracking, expected }) => {
      const sessionId = createSessionId(
        `background-control-agent-settled-${settledBeforeTracking}`,
      );
      const turnId = createTurnId(`turn_background_control_agent_settled_${settledBeforeTracking}`);
      const runtimeTaskRegistry = new InMemoryRuntimeTaskRegistry();
      runtimeTaskRegistry.register({
        agentId: "agent_settled",
        agentType: "general-purpose",
        description: "research",
        isBackgrounded: true,
        outputFile: "/tmp/agent_settled/output.txt",
        parentToolCallId: "tool_agent_settled",
        startedAt: new Date(0),
        status: "running",
        taskId: "agent_settled",
        taskType: "local_agent",
        type: "local_agent",
      } as never);
      // runner 收口：改成终态并发出通知（它自己的 BackgroundTaskCompleted 不经 tracker）。
      const settle = () =>
        runtimeTaskRegistry.update("agent_settled", (task) => ({
          ...task,
          completedAt: new Date(1),
          notified: true,
          status: "completed",
        }));
      // 转后台与 child 结束几乎同时发生：tracker 开始追踪前 runner 已收口。
      if (settledBeforeTracking) settle();
      const events: SessionEventType[] = [];
      const tracker = new BackgroundTaskTracker({
        emitEvent: async (event) => {
          events.push(event.type);
          // 正常顺序：Started 写入之后 runner 才收口。
          if (event.type === SessionEventType.BackgroundTaskStarted) settle();
        },
        getWorkingDirectory: () => "/tmp",
        getWorkspaceRoot: () => "/tmp",
        readFileState: new Map(),
        runtimeScope: "main",
        runtimeTaskRegistry,
        sessionId,
        subagentPort: {
          getTask: async (taskId: string) => runtimeTaskRegistry.get(taskId),
        },
      } as never);

      await tracker.trackBackgroundTask(
        {
          id: "tool_agent_settled",
          input: { description: "research", prompt: "research" },
          name: "Agent",
        } as never,
        { agentId: "agent_settled", status: "async_launched" },
        {
          traceId: "trace_background_control_agent_settled",
          spanId: "span_background_control_agent_settled",
          sessionId,
          turnId,
        },
        turnId,
      );

      // 两种顺序下完成事件与通知都只由 runner 发；tracker 读到已通知的终态即停止，不补写任何事件。
      expect(events).toEqual(expected);
    },
  );

  it("does not write BackgroundTaskStarted after a run_in_background Agent whose child already finished", async () => {
    const sessionId = createSessionId("background-control-agent-finished-before-tracking");
    const eventStore = createTestSessionEventStore();
    const settled = deferred();
    // Agent 的 ToolCallResult 写入等到 runner 写完 BackgroundTaskCompleted 才返回：child 在 tracker 开始追踪前结束。
    const gatedEventStore = new Proxy(eventStore, {
      get(target, property, receiver) {
        if (property === "append") {
          return async (event: SessionEvent) => {
            const stored = await target.append(event);
            if (event.type === SessionEventType.BackgroundTaskCompleted) settled.resolve();
            if (
              event.type === SessionEventType.ToolCallResult &&
              (event.payload as { toolCallId?: string }).toolCallId === "call_background_agent"
            )
              await settled.promise;
            return stored;
          };
        }
        const value = Reflect.get(target, property, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as typeof eventStore;
    let parentCalls = 0;
    const runtime = createTestAgentRuntime(
      sessionId,
      {
        mode: "yolo",
        modelSelection: {
          providerId: createModelProviderId("provider-test"),
          modelId: createModelId("parent-model"),
        },
        titleGeneration: { enabled: false },
        workingDirectory: "/workspace/project",
      },
      {
        eventStore: gatedEventStore,
        modelFactory: createTestModelFactory({
          async generateText(request: any) {
            const usage = { inputTokens: 1, outputTokens: 1, totalTokens: 2 };
            if (!(request.tools ?? []).some((tool: any) => tool.name === "Agent"))
              return { finishReason: "stop", text: "child finished fast", usage };
            parentCalls += 1;
            if (parentCalls > 1) return { finishReason: "stop", text: "parent reply", usage };
            return {
              finishReason: "tool-calls",
              text: "",
              toolCalls: [
                {
                  id: "call_background_agent",
                  name: "Agent",
                  input: {
                    description: "Fast background child",
                    prompt: "Finish at once.",
                    run_in_background: true,
                    subagent_type: "general-purpose",
                  },
                },
              ],
              usage,
            };
          },
        } as never),
      },
    );
    try {
      await runtime.executeTurn("Launch one background agent.");
      await waitForCondition(async () =>
        (await eventStore.getEvents(sessionId)).some(
          (event) => event.type === SessionEventType.BackgroundTaskCompleted,
        ),
      );
      const lifecycle = (await eventStore.getEvents(sessionId))
        .filter(
          (event) =>
            event.type === SessionEventType.BackgroundTaskStarted ||
            event.type === SessionEventType.BackgroundTaskCompleted,
        )
        .map((event) => event.type);
      // 后台工作的最后一条生命周期事件是完成，面板不会停在运行中。
      expect(lifecycle).toEqual([SessionEventType.BackgroundTaskCompleted]);
    } finally {
      await runtime.close();
    }
  });
});

describe("background task per-tool provider lookup", () => {
  it("Bash 的展示名仍是 input.description 优先于快照，缺席时为 undefined", async () => {
    async function trackBash(
      input: Record<string, unknown>,
    ): Promise<{ payload: Record<string, unknown>; type: string }[]> {
      const sessionId = createSessionId("bash-description-pin");
      const turnId = createTurnId("bash-description-pin");
      const events: { payload: Record<string, unknown>; type: string }[] = [];
      const tracker = new BackgroundTaskTracker({
        emitEvent: async (event) => {
          events.push({ payload: event.payload as Record<string, unknown>, type: event.type });
        },
        executionPort: {
          async run() {
            throw new Error("run should not be called");
          },
          async waitForBackgroundTask() {
            return {
              taskId: "bash_description",
              status: "completed",
              description: "snapshot description",
              startedAt: new Date(0),
              completedAt: new Date(1),
              stdoutTail: "done",
            };
          },
        },
        getWorkingDirectory: () => "/tmp",
        getWorkspaceRoot: () => "/tmp",
        readFileState: new Map(),
        runtimeScope: "main",
        sessionId,
      } as never);

      await tracker.trackBackgroundTask(
        { id: "tool_bash_description", input, name: "Bash" } as never,
        { backgroundTaskId: "bash_description", status: "backgrounded" },
        { traceId: "trace_bash_description", spanId: "span_bash_description", sessionId, turnId },
        turnId,
      );
      await waitForCondition(() =>
        events.some((event) => event.type === SessionEventType.BackgroundTaskCompleted),
      );
      return events;
    }

    const withDescription = await trackBash({ command: "npm run dev", description: "dev server" });
    // started 没有快照，只能来自 input；completed 有快照，input 仍然优先。
    expect(
      withDescription.find((event) => event.type === SessionEventType.BackgroundTaskStarted)
        ?.payload.description,
    ).toBe("dev server");
    expect(
      withDescription.find((event) => event.type === SessionEventType.BackgroundTaskCompleted)
        ?.payload.description,
    ).toBe("dev server");

    const withoutDescription = await trackBash({ command: "npm run dev" });
    expect(
      withoutDescription.find((event) => event.type === SessionEventType.BackgroundTaskStarted)
        ?.payload.description,
    ).toBeUndefined();
    expect(
      withoutDescription.find((event) => event.type === SessionEventType.BackgroundTaskCompleted)
        ?.payload.description,
    ).toBe("snapshot description");
  });
});
