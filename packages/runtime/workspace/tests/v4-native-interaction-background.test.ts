// L2：权限/后台命令组（resolveInteraction / cancelBackgroundWork）+ broker 竞速接线。
// 08-phasing M4 完成定义的 L2 层：
// - resolveInteraction 正路径（登记表命中投递）+ 晚到幂等（未命中不抛错）；
// - cancelBackgroundWork 正路径（直驱 core 可选能力）+ 能力不支持结构化错误；
// - broker race：v4 应答先到 → 悬空反向 RPC 被取消、返回映射结果；RPC 先到 → 登记注销；
//   permission 的 allowAlways 映射必须携带 permissionUpdates（持久化规则不丢）。
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CommandEnvelope } from "@ling/shared/ling-protocol-v4";
import { V4CommandExecutor } from "../src/ling-protocol-v4/commands/executor.js";
import { V4CapabilityUnsupportedError } from "../src/ling-protocol-v4/commands/handlers/interaction-background.js";
import { V4InteractionRegistry } from "../src/ling-protocol-v4/interaction-registry.js";
import { createProtocolInteractionBroker } from "../src/ling-protocol/interaction-broker.js";
import { PERMISSION_DENIED_BY_USER_CONTENT } from "../src/permission-options.js";
import type { LingProtocolAgentServerContext } from "../src/ling-protocol/server-types.js";
import type {
  V4CommandCoreHost,
  V4SessionRecordView,
} from "../src/ling-protocol-v4/commands/types.js";

function envelope(type: string, payload: unknown): CommandEnvelope {
  return {
    type,
    payload,
    sessionId: "s1",
    commandId: "cmd-1",
    baseRevision: 0,
  } as unknown as CommandEnvelope;
}

function makeHost(overrides: Partial<V4CommandCoreHost> = {}): V4CommandCoreHost {
  return {
    getRecord: () => undefined,
    ...overrides,
  };
}

describe("v4 原生 resolveInteraction", () => {
  it("正路径：登记表命中，应答投递给等待中的 deferred", async () => {
    const registry = new V4InteractionRegistry();
    const resolve = vi.fn();
    registry.register("perm_1", resolve);
    const host = makeHost({ interactions: registry });

    await new V4CommandExecutor(host).execute(
      envelope("resolveInteraction", {
        interactionId: "perm_1",
        answer: { optionId: "allowOnce" },
      }),
    );

    expect(resolve).toHaveBeenCalledWith({ optionId: "allowOnce" });
    // 投递后即摘除：同一 id 二次应答按未命中处理。
    expect(registry.has("perm_1")).toBe(false);
  });

  it("晚到幂等：未命中（已应答/未知 id）不抛错，静默成功收口", async () => {
    const host = makeHost({ interactions: new V4InteractionRegistry() });
    await expect(
      new V4CommandExecutor(host).execute(
        envelope("resolveInteraction", {
          interactionId: "perm_gone",
          answer: { optionId: "deny" },
        }),
      ),
    ).resolves.toBeUndefined();
  });

  it("registry 未注入（测试夹具形态）：同样按未命中幂等收口", async () => {
    await expect(
      new V4CommandExecutor(makeHost()).execute(
        envelope("resolveInteraction", {
          interactionId: "perm_x",
          answer: {},
        }),
      ),
    ).resolves.toBeUndefined();
  });

  it("snoozeInteractionAutoResolution 通过同一 registry 幂等暂停", async () => {
    const registry = new V4InteractionRegistry();
    const updates = vi.fn();
    const unregister = registry.register("ask-snooze", vi.fn(), {
      kind: "askUserQuestion",
      sessionId: "s1",
      onAutoResolutionUpdated: updates,
    });
    const host = makeHost({ interactions: registry });

    await new V4CommandExecutor(host).execute(
      envelope("snoozeInteractionAutoResolution", {
        interactionId: "ask-snooze",
      }),
    );
    await expect(
      new V4CommandExecutor(host).execute(
        envelope("snoozeInteractionAutoResolution", {
          interactionId: "ask-snooze",
        }),
      ),
    ).resolves.toBeUndefined();

    expect(updates).toHaveBeenLastCalledWith(expect.objectContaining({ state: "snoozed" }));
    unregister();
  });
});

describe("V4InteractionRegistry", () => {
  it("注销函数幂等清理；重注册覆盖旧回调（reannounce 指向最新等待）", () => {
    const registry = new V4InteractionRegistry();
    const first = vi.fn();
    const second = vi.fn();
    const unregisterFirst = registry.register("i1", first);
    registry.register("i1", second);

    expect(registry.resolve("i1", { optionId: "deny" })).toBe(true);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith({ optionId: "deny" });

    // 旧注销函数晚到不影响（条目已被 resolve 摘除）。
    unregisterFirst();
    expect(registry.resolve("i1", { optionId: "deny" })).toBe(false);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("only starts the five-minute window for the head interaction", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-13T00:00:00.000Z"));
    const registry = new V4InteractionRegistry();
    const permissionResolve = vi.fn();
    const askResolve = vi.fn();
    const updates = vi.fn();

    registry.register("permission-first", permissionResolve, {
      kind: "other",
      sessionId: "s1",
    });
    registry.register("ask-second", askResolve, {
      kind: "askUserQuestion",
      sessionId: "s1",
      onAutoResolutionUpdated: updates,
    });

    expect(updates).not.toHaveBeenCalled();
    registry.resolve("permission-first", { optionId: "allowOnce" });
    expect(updates).toHaveBeenLastCalledWith({
      state: "hiddenGrace",
      startedAt: Date.parse("2026-07-13T00:00:00.000Z"),
      visibleAt: Date.parse("2026-07-13T00:01:00.000Z"),
      deadlineAt: Date.parse("2026-07-13T00:05:00.000Z"),
    });

    await vi.advanceTimersByTimeAsync(60_000);
    expect(updates).toHaveBeenLastCalledWith({
      state: "visibleCountdown",
      startedAt: Date.parse("2026-07-13T00:00:00.000Z"),
      visibleAt: Date.parse("2026-07-13T00:01:00.000Z"),
      deadlineAt: Date.parse("2026-07-13T00:05:00.000Z"),
    });
    await vi.advanceTimersByTimeAsync(240_000);
    expect(askResolve).toHaveBeenCalledOnce();
    expect(askResolve).toHaveBeenCalledWith({
      action: "accept",
      content: { answers: {} },
    });
  });

  it("permanently snoozes the active ask interaction and treats repeats as noop", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-13T00:00:00.000Z"));
    const registry = new V4InteractionRegistry();
    const resolve = vi.fn();
    const updates = vi.fn();
    registry.register("ask", resolve, {
      kind: "askUserQuestion",
      sessionId: "s1",
      onAutoResolutionUpdated: updates,
    });

    await vi.advanceTimersByTimeAsync(299_000);
    await expect(registry.snoozeAutoResolution("ask")).resolves.toBe(true);
    await expect(registry.snoozeAutoResolution("ask")).resolves.toBe(false);
    expect(updates).toHaveBeenLastCalledWith({
      state: "snoozed",
      startedAt: Date.parse("2026-07-13T00:00:00.000Z"),
      snoozedAt: Date.parse("2026-07-13T00:04:59.000Z"),
    });

    await vi.advanceTimersByTimeAsync(60_000);
    expect(resolve).not.toHaveBeenCalled();
    expect(registry.has("ask")).toBe(true);
  });

  it("re-registers against the original absolute deadline instead of restarting five minutes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-13T00:00:00.000Z"));
    const registry = new V4InteractionRegistry();
    const firstResolve = vi.fn();
    registry.register("ask-restore", firstResolve, {
      kind: "askUserQuestion",
      sessionId: "s1",
    });
    await vi.advanceTimersByTimeAsync(180_000);

    const restoredResolve = vi.fn();
    registry.register("ask-restore", restoredResolve, {
      kind: "askUserQuestion",
      sessionId: "s1",
    });
    await vi.advanceTimersByTimeAsync(119_999);
    expect(restoredResolve).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(firstResolve).not.toHaveBeenCalled();
    expect(restoredResolve).toHaveBeenCalledWith({
      action: "accept",
      content: { answers: {} },
    });
  });

  it("restores a persisted snooze without recreating a deadline", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-13T00:04:00.000Z"));
    const registry = new V4InteractionRegistry();
    const resolve = vi.fn();
    const updates = vi.fn();
    registry.register("ask-snoozed-restore", resolve, {
      kind: "askUserQuestion",
      sessionId: "s1",
      initialAutoResolution: {
        state: "snoozed",
        startedAt: Date.parse("2026-07-13T00:00:00.000Z"),
        snoozedAt: Date.parse("2026-07-13T00:00:30.000Z"),
      },
      onAutoResolutionUpdated: updates,
    });

    expect(updates).toHaveBeenCalledWith(expect.objectContaining({ state: "snoozed" }));
    await vi.advanceTimersByTimeAsync(600_000);
    expect(resolve).not.toHaveBeenCalled();
  });

  it("gives each queued AskUserQuestion a full window only after it reaches the head", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-13T00:00:00.000Z"));
    const registry = new V4InteractionRegistry();
    const firstResolve = vi.fn();
    const secondResolve = vi.fn();
    const secondUpdates = vi.fn();
    registry.register("ask-first", firstResolve, {
      kind: "askUserQuestion",
      sessionId: "s1",
    });
    registry.register("ask-second", secondResolve, {
      kind: "askUserQuestion",
      sessionId: "s1",
      onAutoResolutionUpdated: secondUpdates,
    });

    await vi.advanceTimersByTimeAsync(299_000);
    expect(secondUpdates).not.toHaveBeenCalled();
    registry.resolve("ask-first", {
      action: "accept",
      content: { answers: { q: "a" } },
    });
    expect(secondUpdates).toHaveBeenCalledWith(
      expect.objectContaining({
        state: "hiddenGrace",
        startedAt: Date.parse("2026-07-13T00:04:59.000Z"),
        deadlineAt: Date.parse("2026-07-13T00:09:59.000Z"),
      }),
    );

    await vi.advanceTimersByTimeAsync(299_999);
    expect(secondResolve).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(secondResolve).toHaveBeenCalledWith({
      action: "accept",
      content: { answers: {} },
    });
  });

  it("clears auto-resolution timers when the owning turn unregisters", async () => {
    vi.useFakeTimers();
    const registry = new V4InteractionRegistry();
    const resolve = vi.fn();
    const unregister = registry.register("ask-stopped", resolve, {
      kind: "askUserQuestion",
      sessionId: "s1",
    });

    unregister();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(resolve).not.toHaveBeenCalled();
    expect(registry.has("ask-stopped")).toBe(false);
  });

  it("keeps newly registered AskUserQuestion pending while auto-resolution is disabled", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-13T00:00:00.000Z"));
    const registry = new V4InteractionRegistry();
    const askResolve = vi.fn();
    const askUpdates = vi.fn();
    const permissionResolve = vi.fn();

    await expect(registry.setAskUserQuestionAutoResolutionEnabled(false)).resolves.toBe(0);
    registry.register("ask-disabled", askResolve, {
      kind: "askUserQuestion",
      sessionId: "s1",
      onAutoResolutionUpdated: askUpdates,
    });
    registry.register("permission", permissionResolve, {
      kind: "other",
      sessionId: "s2",
    });

    await vi.advanceTimersByTimeAsync(600_000);
    expect(askResolve).not.toHaveBeenCalled();
    expect(askUpdates).not.toHaveBeenCalled();
    expect(registry.has("ask-disabled")).toBe(true);
    expect(registry.resolve("permission", { optionId: "allowOnce" })).toBe(true);
    expect(permissionResolve).toHaveBeenCalledWith({ optionId: "allowOnce" });
  });

  it("supports an injected runtime clock window for desktop GUI candidates", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-13T00:00:00.000Z"));
    const registry = new V4InteractionRegistry({
      hiddenGraceMs: 10,
      autoResolutionMs: 50,
    });
    const resolve = vi.fn();
    registry.register("ask-fast-clock", resolve, {
      kind: "askUserQuestion",
      sessionId: "s1",
    });

    await vi.advanceTimersByTimeAsync(49);
    expect(resolve).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(resolve).toHaveBeenCalledOnce();
  });

  it("does not let a stale session startup preference override an explicit setting command", async () => {
    vi.useFakeTimers();
    const registry = new V4InteractionRegistry();
    await registry.setAskUserQuestionAutoResolutionEnabled(false);
    await registry.initializeAskUserQuestionAutoResolutionEnabled(true);
    const resolve = vi.fn();
    registry.register("ask-after-stale-startup", resolve, {
      kind: "askUserQuestion",
      sessionId: "s1",
    });

    await vi.advanceTimersByTimeAsync(600_000);
    expect(resolve).not.toHaveBeenCalled();
  });

  it("disabling snoozes the active AskUserQuestion and permanently disqualifies queued ones", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-13T00:00:00.000Z"));
    const registry = new V4InteractionRegistry();
    const firstResolve = vi.fn();
    const firstUpdates = vi.fn().mockResolvedValue(undefined);
    const secondResolve = vi.fn();
    const secondUpdates = vi.fn().mockResolvedValue(undefined);
    const otherSessionResolve = vi.fn();
    const otherSessionUpdates = vi.fn().mockResolvedValue(undefined);

    registry.register("ask-first", firstResolve, {
      kind: "askUserQuestion",
      sessionId: "s1",
      onAutoResolutionUpdated: firstUpdates,
    });
    registry.register("ask-second", secondResolve, {
      kind: "askUserQuestion",
      sessionId: "s1",
      onAutoResolutionUpdated: secondUpdates,
    });
    registry.register("ask-other-session", otherSessionResolve, {
      kind: "askUserQuestion",
      sessionId: "s3",
      onAutoResolutionUpdated: otherSessionUpdates,
    });
    await vi.advanceTimersByTimeAsync(59_000);

    await expect(registry.setAskUserQuestionAutoResolutionEnabled(false)).resolves.toBe(2);
    expect(firstUpdates).toHaveBeenLastCalledWith({
      state: "snoozed",
      startedAt: Date.parse("2026-07-13T00:00:00.000Z"),
      snoozedAt: Date.parse("2026-07-13T00:00:59.000Z"),
    });
    expect(otherSessionUpdates).toHaveBeenLastCalledWith(
      expect.objectContaining({
        state: "snoozed",
        snoozedAt: Date.parse("2026-07-13T00:00:59.000Z"),
      }),
    );

    await expect(registry.setAskUserQuestionAutoResolutionEnabled(false)).resolves.toBe(0);
    await expect(registry.setAskUserQuestionAutoResolutionEnabled(true)).resolves.toBe(0);
    registry.resolve("ask-first", {
      action: "accept",
      content: { answers: { first: "answered" } },
    });
    await vi.advanceTimersByTimeAsync(600_000);
    expect(secondUpdates).not.toHaveBeenCalled();
    expect(secondResolve).not.toHaveBeenCalled();
    expect(otherSessionResolve).not.toHaveBeenCalled();

    const newResolve = vi.fn();
    registry.register("ask-new", newResolve, {
      kind: "askUserQuestion",
      sessionId: "s2",
    });
    await vi.advanceTimersByTimeAsync(300_000);
    expect(newResolve).toHaveBeenCalledWith({
      action: "accept",
      content: { answers: {} },
    });
  });

  it("disabling at the last second wins before the deadline callback and awaits persistence", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-13T00:00:00.000Z"));
    const registry = new V4InteractionRegistry();
    const resolve = vi.fn();
    let releasePersistence: (() => void) | undefined;
    const persisted = new Promise<void>((resolvePersistence) => {
      releasePersistence = resolvePersistence;
    });
    const updates = vi.fn(() => persisted);

    registry.register("ask-last-second", resolve, {
      kind: "askUserQuestion",
      sessionId: "s1",
      onAutoResolutionUpdated: updates,
    });
    await vi.advanceTimersByTimeAsync(299_999);

    let acknowledged = false;
    const disabling = registry.setAskUserQuestionAutoResolutionEnabled(false).then((count) => {
      acknowledged = true;
      return count;
    });
    await Promise.resolve();
    expect(acknowledged).toBe(false);

    releasePersistence?.();
    await expect(disabling).resolves.toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(resolve).not.toHaveBeenCalled();
    expect(registry.has("ask-last-second")).toBe(true);
  });
});

describe("v4 原生 Workspace Hook review commands", () => {
  const target = {
    sessionId: "s1",
    workspaceIdentity: "workspace:1",
    bundleDigest: "a".repeat(64),
    reviewFlowId: "flow-1",
    generation: 1,
    interactionId: "interaction-1",
  };

  function record(app: Record<string, unknown>): V4SessionRecordView {
    return {
      app: { sessionId: "s1", ...app },
      traceContext: {} as never,
      workspace: { workspacePath: "/w" },
      persistence: "immediate",
    } as unknown as V4SessionRecordView;
  }

  it("三条命令只调用 record.app 的受限 Workspace Hook API", async () => {
    const respondWorkspaceHookReview = vi
      .fn()
      .mockResolvedValue({ accepted: true, reviewItemIds: ["item-1"] });
    const toggleWorkspaceHookReviewItem = vi
      .fn()
      .mockResolvedValue({ accepted: true, reviewItemIds: ["item-1"] });
    const revokeWorkspaceHookTrust = vi
      .fn()
      .mockResolvedValue({ accepted: true, reviewItemIds: ["item-1"] });
    const value = record({
      respondWorkspaceHookReview,
      toggleWorkspaceHookReviewItem,
      revokeWorkspaceHookTrust,
    });
    const executor = new V4CommandExecutor(makeHost({ getRecord: () => value }));

    await executor.execute(
      envelope("respondWorkspaceHookReview", {
        ...target,
        decision: { action: "trust_selected", reviewItemIds: ["item-1"] },
      }),
    );
    await executor.execute(
      envelope("toggleWorkspaceHookReviewItem", {
        ...target,
        reviewItemId: "item-1",
        enabled: false,
      }),
    );
    await executor.execute(
      envelope("revokeWorkspaceHookTrust", {
        ...target,
        reviewItemIds: ["item-1"],
      }),
    );
    await executor.execute(
      envelope("revokeWorkspaceHookTrust", {
        sessionId: "s1",
        workspaceIdentity: "workspace:1",
        bundleDigest: "a".repeat(64),
        hookDeclarationDigests: ["b".repeat(64)],
      }),
    );

    expect(respondWorkspaceHookReview).toHaveBeenCalledWith({
      ...target,
      decision: { action: "trust_selected", reviewItemIds: ["item-1"] },
    });
    expect(toggleWorkspaceHookReviewItem).toHaveBeenCalledWith({
      ...target,
      reviewItemId: "item-1",
      enabled: false,
    });
    expect(revokeWorkspaceHookTrust).toHaveBeenCalledWith({
      ...target,
      reviewItemIds: ["item-1"],
    });
    expect(revokeWorkspaceHookTrust).toHaveBeenCalledWith({
      sessionId: "s1",
      workspaceIdentity: "workspace:1",
      bundleDigest: "a".repeat(64),
      hookDeclarationDigests: ["b".repeat(64)],
    });
  });

  it("payload/envelope session mismatch 与 Runtime rejection 都保留稳定 reasonCode", async () => {
    const value = record({
      respondWorkspaceHookReview: vi.fn().mockResolvedValue({
        accepted: false,
        reasonCode: "workspace_hooks_review_superseded",
      }),
    });
    const executor = new V4CommandExecutor(makeHost({ getRecord: () => value }));

    await expect(
      executor.execute(
        envelope("respondWorkspaceHookReview", {
          ...target,
          sessionId: "other",
          decision: { action: "trust_selected", reviewItemIds: ["item-1"] },
        }),
      ),
    ).rejects.toMatchObject({
      reasonCode: "workspace_hooks_snapshot_mismatch",
    });
    await expect(
      executor.execute(
        envelope("respondWorkspaceHookReview", {
          ...target,
          decision: { action: "trust_selected", reviewItemIds: ["item-1"] },
        }),
      ),
    ).rejects.toMatchObject({
      reasonCode: "workspace_hooks_review_superseded",
    });
  });

  it("requestWorkspaceHookReview 调用 record.app.requestWorkspaceHookReview", async () => {
    const requestWorkspaceHookReview = vi
      .fn()
      .mockResolvedValue({ accepted: true, reviewItemIds: [] });
    const value = record({ requestWorkspaceHookReview });
    const executor = new V4CommandExecutor(makeHost({ getRecord: () => value }));

    await executor.execute(
      envelope("requestWorkspaceHookReview", {
        sessionId: "s1",
        workspaceIdentity: "workspace:1",
        bundleDigest: "a".repeat(64),
      }),
    );

    expect(requestWorkspaceHookReview).toHaveBeenCalledWith({
      workspaceIdentity: "workspace:1",
      bundleDigest: "a".repeat(64),
    });
  });

  it("requestWorkspaceHookReview rejection 保留稳定 reasonCode", async () => {
    const value = record({
      requestWorkspaceHookReview: vi.fn().mockResolvedValue({
        accepted: false,
        reasonCode: "workspace_hooks_snapshot_mismatch",
      }),
    });
    const executor = new V4CommandExecutor(makeHost({ getRecord: () => value }));

    await expect(
      executor.execute(
        envelope("requestWorkspaceHookReview", {
          sessionId: "s1",
          workspaceIdentity: "workspace:1",
          bundleDigest: "a".repeat(64),
        }),
      ),
    ).rejects.toMatchObject({
      reasonCode: "workspace_hooks_snapshot_mismatch",
    });
  });

  it("requestWorkspaceHookReview 在 payload/envelope session 不一致时拒绝", async () => {
    const requestWorkspaceHookReview = vi
      .fn()
      .mockResolvedValue({ accepted: true, reviewItemIds: [] });
    const value = record({ requestWorkspaceHookReview });
    const executor = new V4CommandExecutor(makeHost({ getRecord: () => value }));

    await expect(
      executor.execute(
        envelope("requestWorkspaceHookReview", {
          sessionId: "other",
          workspaceIdentity: "workspace:1",
          bundleDigest: "a".repeat(64),
        }),
      ),
    ).rejects.toMatchObject({
      reasonCode: "workspace_hooks_snapshot_mismatch",
    });
    expect(requestWorkspaceHookReview).not.toHaveBeenCalled();
  });
});

describe("v4 原生 stopSubagent", () => {
  function record(app: Record<string, unknown>): V4SessionRecordView {
    return {
      app,
      workspace: { workspacePath: "/w" },
      persistence: "immediate",
    } as unknown as V4SessionRecordView;
  }

  it("uses the parent session runtime and rejects a stale execution token", async () => {
    const stopBackgroundTask = vi
      .fn()
      .mockResolvedValue({ ok: false, reason: "background_task_not_running", taskId: "agent-1" });
    const parent = record({ sessionId: "s1", runtime: { stopBackgroundTask } });
    const other = record({ sessionId: "s2", runtime: { stopBackgroundTask: vi.fn() } });
    const host = makeHost({
      getRecord: (id) => (id === "s1" ? parent : id === "s2" ? other : undefined),
    });
    const execute = new V4CommandExecutor(host).execute(
      envelope("stopSubagent", { taskId: "agent-1", executionId: "old-execution" }),
    );
    await expect(execute).rejects.toMatchObject({
      reasonCode: expect.stringContaining("not_running"),
    });
    expect(stopBackgroundTask).toHaveBeenCalledWith(
      "agent-1",
      expect.objectContaining({ expectedExecutionId: "old-execution", strict: true }),
    );
  });
});

describe("v4 原生 cancelBackgroundWork", () => {
  function makeRecord(app: Record<string, unknown>): V4SessionRecordView {
    return {
      app,
      workspace: { workspacePath: "/w" },
      persistence: "immediate",
    } as unknown as V4SessionRecordView;
  }

  it("正路径：workId ≡ taskId 直传 core（经 app 调用保 this 绑定）", async () => {
    const cancelBackgroundTask = vi.fn().mockResolvedValue(undefined);
    const record = makeRecord({ sessionId: "s1", cancelBackgroundTask });
    const host = makeHost({
      getRecord: (id) => (id === "s1" ? record : undefined),
    });

    await new V4CommandExecutor(host).execute(
      envelope("cancelBackgroundWork", { workId: "task-9" }),
    );
    expect(cancelBackgroundTask).toHaveBeenCalledWith("task-9");
  });

  it("能力不支持：runtime 无 cancelBackgroundTask → 结构化 reasonCode 错误", async () => {
    const record = makeRecord({ sessionId: "s1" });
    const host = makeHost({
      getRecord: (id) => (id === "s1" ? record : undefined),
    });

    const run = new V4CommandExecutor(host).execute(
      envelope("cancelBackgroundWork", { workId: "task-9" }),
    );
    await expect(run).rejects.toThrow(V4CapabilityUnsupportedError);
    await expect(run).rejects.toMatchObject({
      reasonCode: "fault.command.capabilityUnsupported",
    });
  });

  // 修复原因（2026-09-15）：core 回「没有取消任何东西」时旧 handler 照样 accepted，UI 点了没反应。
  it.each([
    ["background_task_not_found", "not_found"],
    ["background_task_not_running", "not_running"],
    ["background_task_cancel_not_supported", "cancel_not_supported"],
  ])(
    "core 回 reason %s → fault.command.backgroundWorkCancelRejected.%s",
    async (reason, suffix) => {
      const cancelBackgroundTask = vi
        .fn()
        .mockResolvedValue({ cancelled: false, reason, status: "lost", taskId: "dwfrun-stale" });
      const record = makeRecord({ sessionId: "s1", cancelBackgroundTask });
      const host = makeHost({ getRecord: (id) => (id === "s1" ? record : undefined) });

      const run = new V4CommandExecutor(host).execute(
        envelope("cancelBackgroundWork", { workId: "dwfrun-stale" }),
      );
      await expect(run).rejects.toMatchObject({
        reasonCode: `fault.command.backgroundWorkCancelRejected.${suffix}`,
      });
    },
  );

  it("真取消了（无 reason）→ accepted", async () => {
    const cancelBackgroundTask = vi
      .fn()
      .mockResolvedValue({ cancelled: true, status: "cancelled", taskId: "task-9" });
    const record = makeRecord({ sessionId: "s1", cancelBackgroundTask });
    const host = makeHost({ getRecord: (id) => (id === "s1" ? record : undefined) });

    await expect(
      new V4CommandExecutor(host).execute(envelope("cancelBackgroundWork", { workId: "task-9" })),
    ).resolves.toBeUndefined();
  });
});

// ── broker 竞速接线（interaction-broker × V4InteractionRegistry）──────────────

/** requestClient 假实现：挂起直到 signal abort（模拟悬空反向 RPC），或按脚本应答。 */
function makeBrokerContext(options?: {
  respond?: (method: string) => Promise<unknown>;
  sessionEntries?: () => Promise<unknown[]>;
}) {
  const registry = new V4InteractionRegistry();
  const requestClient = vi.fn(
    (method: string, _params: unknown, _schema: unknown, reqOptions?: { signal?: AbortSignal }) => {
      if (options?.respond) {
        return options.respond(method);
      }
      return new Promise((_resolve, reject) => {
        reqOptions?.signal?.addEventListener("abort", () =>
          reject(new Error("client request aborted")),
        );
      });
    },
  );
  const context = {
    deps: {
      sessionStore: options?.sessionEntries
        ? { sessionEntries: options.sessionEntries }
        : undefined,
    },
    requestClient,
    v4Interactions: registry,
  } as unknown as LingProtocolAgentServerContext;
  return {
    broker: createProtocolInteractionBroker(context),
    registry,
    requestClient,
  };
}

function permissionRequest(overrides: Record<string, unknown> = {}) {
  return {
    requestId: "perm_race",
    sessionId: "s1",
    traceId: "t1",
    toolCallId: "tc1",
    toolName: "Bash",
    input: { command: "ls" },
    mode: "default",
    ruleId: "r1",
    reason: "approval needed",
    riskLevel: "medium",
    requestedAt: new Date(),
    ...overrides,
    // 结构对齐 @ling/contracts PermissionBrokerRequest（品牌类型字段用宽松断言）。
  } as never;
}

describe("broker × v4 竞速", () => {
  it("v4 allowOnce 先到：取消悬空 RPC，映射为 allow", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(permissionRequest());
    // 等 broker 完成登记（requestClient 已被调用即已注册）。
    await new Promise((r) => setTimeout(r, 0));

    expect(registry.has("perm_race")).toBe(true);
    registry.resolve("perm_race", { optionId: "allowOnce" });

    const result = await pending;
    expect(result.decision).toBe("allow");
    // finally 已注销：登记表干净。
    expect(registry.has("perm_race")).toBe(false);
  });

  it("v4 allowAlways 先到：携带 permissionUpdates（持久化规则不丢）", async () => {
    const { broker, registry } = makeBrokerContext();
    const suggestedPermissionUpdates = [
      {
        behavior: "allow",
        rules: [{ ruleContent: "pnpm run lint:*", toolName: "Bash" }],
        type: "addRules",
      },
    ];
    const pending = broker.requestPermission(permissionRequest({ suggestedPermissionUpdates }));
    await new Promise((r) => setTimeout(r, 0));

    registry.resolve("perm_race", {
      optionId: "allowAlways",
      freeText: "这段文字不应改变项目级 allow",
    });
    const result = await pending;
    expect(result.decision).toBe("allow");
    expect(result.permissionUpdates).toEqual(suggestedPermissionUpdates);
  });

  it("v4 deny/未知 optionId 先到：落 deny（权限语义宁拒勿放）", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(permissionRequest());
    await new Promise((r) => setTimeout(r, 0));

    registry.resolve("perm_race", { optionId: "mystery" });
    await expect(pending).resolves.toMatchObject({
      decision: "deny",
      reason: PERMISSION_DENIED_BY_USER_CONTENT,
    });
  });

  it("v4 deny/未知 optionId 携带反馈：仍落 deny 并保留反馈", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(permissionRequest());
    await new Promise((r) => setTimeout(r, 0));

    registry.resolve("perm_race", { optionId: "mystery", freeText: "请先说明只读替代方案" });
    await expect(pending).resolves.toMatchObject({
      decision: "deny",
      preserveReasonFormatting: true,
      reason:
        "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). STOP what you are doing and wait for the user to tell you how to proceed. To tell you how to proceed, the user said:\n请先说明只读替代方案",
    });
  });

  it("v4 缺少 optionId 携带反馈：仍 fail-closed 为 deny", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(permissionRequest());
    await new Promise((r) => setTimeout(r, 0));

    registry.resolve("perm_race", { freeText: "请先说明只读替代方案" });
    await expect(pending).resolves.toMatchObject({
      decision: "deny",
      reason:
        "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). STOP what you are doing and wait for the user to tell you how to proceed. To tell you how to proceed, the user said:\n请先说明只读替代方案",
    });
  });

  it("v4 deny 携带反馈：反馈进入同一个拒绝 tool_result 文案", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(permissionRequest());
    await new Promise((r) => setTimeout(r, 0));

    registry.resolve("perm_race", {
      optionId: "deny",
      freeText: "请先说明只读替代方案",
    });

    await expect(pending).resolves.toMatchObject({
      decision: "deny",
      preserveReasonFormatting: true,
      reason:
        "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). STOP what you are doing and wait for the user to tell you how to proceed. To tell you how to proceed, the user said:\n请先说明只读替代方案",
    });
  });

  it("v4 deny 空白反馈：回退稳定拒绝文案", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(permissionRequest());
    await new Promise((r) => setTimeout(r, 0));

    registry.resolve("perm_race", { optionId: "deny", freeText: "  \n\t" });

    await expect(pending).resolves.toMatchObject({
      decision: "deny",
      reason:
        "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). STOP what you are doing and wait for the user to tell you how to proceed.",
    });
  });

  it("v4 allow 携带反馈：保持 allow response，不把反馈误作 deny", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(permissionRequest());
    await new Promise((r) => setTimeout(r, 0));

    registry.resolve("perm_race", {
      optionId: "allowOnce",
      freeText: "这段文字不应改变 allow",
    });

    await expect(pending).resolves.toMatchObject({
      decision: "allow",
      reason: "Approved once",
    });
  });

  it("legacy RPC 先到：v4 登记在 finally 注销（晚到 v4 应答按未命中幂等）", async () => {
    const { broker, registry } = makeBrokerContext({
      respond: async () => ({ decision: "allow" }),
    });
    const result = await broker.requestPermission(permissionRequest());
    expect(result.decision).toBe("allow");
    expect(registry.has("perm_race")).toBe(false);
    expect(registry.resolve("perm_race", { optionId: "deny" })).toBe(false);
  });

  it("legacy RPC Deny 缺少 reason 时使用稳定拒绝文案", async () => {
    const { broker } = makeBrokerContext({
      respond: async () => ({ decision: "deny" }),
    });

    await expect(broker.requestPermission(permissionRequest())).resolves.toMatchObject({
      decision: "deny",
      reason:
        "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). STOP what you are doing and wait for the user to tell you how to proceed.",
    });
  });

  it("外层 signal 取消：原样抛出（不误吞为 v4 应答）", async () => {
    const { broker } = makeBrokerContext();
    const outer = new AbortController();
    const pending = broker.requestPermission(permissionRequest(), {
      signal: outer.signal,
    });
    await new Promise((r) => setTimeout(r, 0));
    outer.abort();
    await expect(pending).rejects.toThrow("client request aborted");
  });

  it("AskUserQuestion：v4 freeText 先到 → accept 落单题 answer 槽位", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(
      permissionRequest({
        requestId: "ask_race",
        toolName: "AskUserQuestion",
        input: {
          questions: [
            {
              header: "口味",
              question: "要哪种？",
              multiSelect: false,
              options: [
                { label: "A", description: "a" },
                { label: "B", description: "b" },
              ],
            },
          ],
        },
      }),
    );
    await new Promise((r) => setTimeout(r, 0));

    registry.resolve("ask_race", { freeText: "B 口味" });
    const result = await pending;
    // accept + content.answer → decision=modify，答案并入 modifiedInput.answers。
    expect(result.decision).toBe("modify");
    expect(result.modifiedInput).toMatchObject({
      answers: { "要哪种？": "B 口味" },
    });
  });

  it("AskUserQuestion：五分钟无操作自动提交空 answers 并继续", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-13T00:00:00.000Z"));
    try {
      const { broker } = makeBrokerContext();
      const pending = broker.requestPermission(
        permissionRequest({
          requestId: "ask_timeout",
          toolName: "AskUserQuestion",
          input: {
            questions: [
              {
                header: "口味",
                question: "要哪种？",
                multiSelect: false,
                options: [
                  { label: "A", description: "a" },
                  { label: "B", description: "b" },
                ],
              },
            ],
          },
        }),
      );
      await vi.advanceTimersByTimeAsync(300_000);

      await expect(pending).resolves.toMatchObject({
        decision: "modify",
        modifiedInput: { answers: {} },
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("AskUserQuestion：进程恢复沿用持久化绝对 deadline，不重新获得五分钟", async () => {
    vi.useFakeTimers();
    const startedAt = Date.parse("2026-07-13T00:00:00.000Z");
    vi.setSystemTime(new Date(startedAt + 180_000));
    try {
      const { broker, registry } = makeBrokerContext({
        sessionEntries: async () => [
          {
            id: "user-input-auto-resolution:ask-restored",
            sessionID: "s1",
            type: "runtime/user_input_auto_resolution",
            time: { created: startedAt, updated: startedAt + 60_000 },
            data: {
              interactionId: "ask-restored",
              toolCallId: "tc1",
              autoResolution: {
                state: "visibleCountdown",
                startedAt,
                visibleAt: startedAt + 60_000,
                deadlineAt: startedAt + 300_000,
              },
            },
          },
        ],
      });
      const pending = broker.requestPermission(
        permissionRequest({
          requestId: "ask-restored",
          toolName: "AskUserQuestion",
          input: {
            questions: [
              {
                header: "口味",
                question: "要哪种？",
                multiSelect: false,
                options: [
                  { label: "A", description: "a" },
                  { label: "B", description: "b" },
                ],
              },
            ],
          },
        }),
      );
      for (let attempt = 0; attempt < 20 && !registry.has("ask-restored"); attempt += 1) {
        await Promise.resolve();
      }
      expect(registry.has("ask-restored")).toBe(true);
      await vi.advanceTimersByTimeAsync(119_999);
      expect(registry.has("ask-restored")).toBe(true);

      await vi.advanceTimersByTimeAsync(1);
      await expect(pending).resolves.toMatchObject({
        decision: "modify",
        modifiedInput: { answers: {} },
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("AskUserQuestion：v4 action/content 先到 → 多题答案无损直传（M5 ③-2 additive）", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(
      permissionRequest({
        requestId: "ask_multi",
        toolName: "AskUserQuestion",
        input: {
          questions: [
            {
              header: "口味",
              question: "要哪种？",
              multiSelect: false,
              options: [
                { label: "A", description: "a" },
                { label: "B", description: "b" },
              ],
            },
            {
              header: "数量",
              question: "要几份？",
              multiSelect: false,
              options: [
                { label: "1", description: "one" },
                { label: "2", description: "two" },
              ],
            },
          ],
        },
      }),
    );
    await new Promise((r) => setTimeout(r, 0));

    // host adapter respondElicitation 收敛路径：action=accept + content.answers 多题直传。
    registry.resolve("ask_multi", {
      action: "accept",
      content: { answers: { "要哪种？": "B", "要几份？": "2" } },
    });
    const result = await pending;
    expect(result.decision).toBe("modify");
    expect(result.modifiedInput).toMatchObject({
      answers: { "要哪种？": "B", "要几份？": "2" },
    });
  });

  it("AskUserQuestion：丢弃旧客户端提交的 blank 答案", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(
      permissionRequest({
        requestId: "ask_partial_blank",
        toolName: "AskUserQuestion",
        input: {
          questions: [
            {
              header: "口味",
              question: "要哪种？",
              multiSelect: false,
              options: [
                { label: "A", description: "a" },
                { label: "B", description: "b" },
              ],
            },
            {
              header: "数量",
              question: "要几份？",
              multiSelect: false,
              options: [
                { label: "1", description: "one" },
                { label: "2", description: "two" },
              ],
            },
          ],
        },
      }),
    );
    await new Promise((r) => setTimeout(r, 0));

    registry.resolve("ask_partial_blank", {
      action: "accept",
      content: { answers: { "要哪种？": " B ", "要几份？": "   " } },
    });
    await expect(pending).resolves.toMatchObject({
      decision: "modify",
      modifiedInput: { answers: { "要哪种？": "B" } },
    });
  });

  it("AskUserQuestion：v4 action=decline 先到 → 拒绝（不再回落 optionId 路径）", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(
      permissionRequest({
        requestId: "ask_decline",
        toolName: "AskUserQuestion",
        input: {
          questions: [
            {
              header: "口味",
              question: "要哪种？",
              multiSelect: false,
              options: [{ label: "A", description: "a" }],
            },
          ],
        },
      }),
    );
    await new Promise((r) => setTimeout(r, 0));

    registry.resolve("ask_decline", { action: "decline" });
    await expect(pending).resolves.toMatchObject({ decision: "deny" });
  });

  it("ExitPlanMode：v4 action=accept + content.answer=approve → 批准（allow）", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(
      permissionRequest({ requestId: "plan_action", toolName: "ExitPlanMode" }),
    );
    await new Promise((r) => setTimeout(r, 0));

    registry.resolve("plan_action", {
      action: "accept",
      content: { answer: "approve" },
    });
    await expect(pending).resolves.toMatchObject({ decision: "allow" });
  });

  it("ExitPlanMode：v4 action=accept + content 反馈 → 计划反馈（deny + plan_approval_feedback）", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(
      permissionRequest({
        requestId: "plan_action_fb",
        toolName: "ExitPlanMode",
      }),
    );
    await new Promise((r) => setTimeout(r, 0));

    registry.resolve("plan_action_fb", {
      action: "accept",
      content: { answer: "先补测试再实现" },
    });
    await expect(pending).resolves.toMatchObject({
      decision: "deny",
      reason: "先补测试再实现",
      reasonSource: "plan_approval_feedback",
    });
  });

  it("ExitPlanMode：v4 allowOnce 先到 → 批准（allow）", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(
      permissionRequest({ requestId: "plan_race", toolName: "ExitPlanMode" }),
    );
    await new Promise((r) => setTimeout(r, 0));

    registry.resolve("plan_race", { optionId: "allowOnce" });
    await expect(pending).resolves.toMatchObject({ decision: "allow" });
  });

  it("ExitPlanMode：v4 freeText 先到 → 计划反馈（deny + plan_approval_feedback）", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(
      permissionRequest({ requestId: "plan_fb", toolName: "ExitPlanMode" }),
    );
    await new Promise((r) => setTimeout(r, 0));

    registry.resolve("plan_fb", { freeText: "先补测试再实现" });
    await expect(pending).resolves.toMatchObject({
      decision: "deny",
      reason: "先补测试再实现",
      reasonSource: "plan_approval_feedback",
    });
  });

  // ── 会话免确认（docs/dynamic-workflow/launch.md「Always allow in this session」）──
  // 会话语义在应答侧合成：wire 上的 option response 不能带 permissionUpdates（strict schema），
  // broker 精确命中 allow_session 后把 sessionPermissionUpdates 交给 core（纯内存，不落项目规则）。

  it("非会话策略的工具伪造 allowSession → 未知 optionId 按 deny 兜底", async () => {
    const { broker, registry } = makeBrokerContext();
    const pending = broker.requestPermission(
      permissionRequest({ requestId: "wf_session_spoof", toolName: "Bash" }),
    );
    await new Promise((r) => setTimeout(r, 0));

    registry.resolve("wf_session_spoof", { optionId: "allowSession" });
    const result = await pending;
    expect(result.decision).toBe("deny");
    expect(result).not.toHaveProperty("sessionPermissionUpdates");
  });

  // ── workflow Refine（docs/dynamic-workflow/launch.md「Refine」）──
  // Refine 选项只在 v4 投影合成，broker 在精确匹配前按 toolName+optionId+freeText 特判。
});
