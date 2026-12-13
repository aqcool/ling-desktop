// ConversationV4Gateway 的 sessions-index 集成测试（M5 ①，14-sessions-index）：
//   1. subscribeSessionsIndex：store 摘要种子 + 已加载会话 live 投影覆盖 → snapshot 帧
//   2. ingest 非流式事件 → 列表订阅者收到 session.upserted 增量帧（流式 ModelStreaming 不触发）
//   3. disposeSession → session.removed 增量帧
//   4. 无 getSessionWorkspaceId 的旧宿主 → sessions-index 路径整体 no-op，不影响 conversation
//   5. unsubscribeSessionsIndex 后不再收帧
import { describe, expect, it } from "vitest";
import type {
  EventId,
  SessionEvent,
  SessionEventType as SessionEventTypeUnion,
  SessionId,
  TraceId,
  TurnId,
} from "@ling/contracts";
import { SessionEventType } from "@ling/contracts";
import type {
  ConversationTopicFrame,
  SessionSummary,
  SessionsIndexTopicFrame,
} from "@ling/shared/ling-protocol-v4";
import { ConversationV4Gateway } from "../src/ling-protocol-v4/index.js";

type AnyFrame = ConversationTopicFrame | SessionsIndexTopicFrame;

function event(
  sessionId: string,
  seq: number,
  type: SessionEventTypeUnion,
  payload: unknown,
  turnId?: string,
): SessionEvent {
  return {
    id: `event-${sessionId}-${seq}` as EventId,
    sessionId: sessionId as SessionId,
    turnId: turnId as TurnId | undefined,
    type,
    timestamp: new Date(1_700_000_000_000 + seq * 1000),
    traceId: "trace-1" as TraceId,
    sequenceNumber: seq,
    payload,
  };
}

function storedSummary(sessionId: string): SessionSummary {
  return {
    sessionId,
    workspaceId: "ws-1",
    title: `stored-${sessionId}`,
    phase: "completedSuccess",
    sessionEnded: true,
    hasBackgroundWork: false,
    lastActivityAt: 50,
    createdAt: 10,
  };
}

interface Stub {
  frames: AnyFrame[];
  sessions: Set<string>;
  sessionWorkspace: Map<string, string>;
  stored: SessionSummary[];
  /** 模拟 record.updatedAt：每条活动事件都会 bump，摘要因此条条有变化。 */
  lastActivityAt?: number;
  drafts?: Set<string>;
  executeCommand?: ConstructorParameters<typeof ConversationV4Gateway>[0]["executeCommand"];
  loadPersistedEvents?: (sessionId: string) => Promise<{
    events: SessionEvent[];
    synthesized: boolean;
    sourceEventSeq?: number;
  }>;
  loadStored?: (workspaceId: string) => Promise<SessionSummary[]> | SessionSummary[];
}

function makeGateway(stub: Stub, opts: { withIndexHooks: boolean }) {
  return new ConversationV4Gateway(
    {
      sessionExists: (sessionId) => stub.sessions.has(sessionId),
      emitWireFrame: (wire) => {
        if (wire.kind !== "complete") {
          throw new Error("sessions-index test adapter only accepts complete wires");
        }
        stub.frames.push(wire.frame);
      },
      executeCommand: (...args) => stub.executeCommand?.(...args) ?? Promise.resolve(undefined),
      loadPersistedEvents: async (sessionId) =>
        stub.loadPersistedEvents?.(sessionId) ?? { events: [], synthesized: false },
      ...(opts.withIndexHooks
        ? {
            getSessionWorkspaceId: (sessionId: string) =>
              stub.sessionWorkspace.get(sessionId) ?? null,
            getSessionIndexMeta: () => ({
              createdAt: 10,
              lastActivityAt: stub.lastActivityAt ?? 99,
            }),
            listWorkspaceSessionIds: (workspaceId: string) =>
              [...stub.sessionWorkspace.entries()]
                .filter(([, ws]) => ws === workspaceId)
                .map(([id]) => id),
            getStoredSessionSummaries: (workspaceId: string) =>
              stub.loadStored?.(workspaceId) ?? stub.stored,
            isDraftSession: (sessionId: string) => stub.drafts?.has(sessionId) ?? false,
          }
        : {}),
    },
    { now: () => 1_700_000_999_000, createLogEpoch: () => "epoch-1" },
  );
}

function indexFrames(stub: Stub): SessionsIndexTopicFrame[] {
  return stub.frames.filter((f) =>
    f.topic.startsWith("sessions-index/"),
  ) as SessionsIndexTopicFrame[];
}

describe("ConversationV4Gateway sessions-index 集成", () => {
  it.each(["sendText", "createSession"] as const)(
    "FSV01：%s 首发提升后不等待下一条 runtime 事件发布摘要",
    async (type) => {
      const stub: Stub = {
        frames: [],
        sessions: new Set(["live-1"]),
        sessionWorkspace: new Map([["live-1", "ws-1"]]),
        stored: [],
        drafts: new Set(["live-1"]),
      };
      const gateway = makeGateway(stub, { withIndexHooks: true });
      gateway.ingest(
        "live-1",
        event("live-1", 1, SessionEventType.SessionCreated, {
          mode: "default",
          contextWindow: 200_000,
        }),
      );
      await gateway.subscribeSessionsIndex({
        topic: "sessions-index/ws-1",
        connectionId: "desktop",
        clientMode: "desktop-continuous",
      });
      gateway.ingest(
        "live-1",
        event("live-1", 2, SessionEventType.SessionTitleUpdated, {
          previousTitle: "",
          source: "first_input",
          title: "first",
        }),
      );
      expect(indexFrames(stub)).toHaveLength(0);
      stub.executeCommand = async () => {
        stub.drafts!.delete("live-1");
        return type === "createSession"
          ? { type: "createSession", sessionId: "live-1" }
          : { type: "inputAccepted", inputId: "first", delivery: "startNow" };
      };
      const command = {
        commandId: "first",
        clientId: "client",
        sessionId: type === "createSession" ? null : "live-1",
        type,
        payload:
          type === "createSession"
            ? { workspaceId: "ws-1", firstInput: { text: "first" } }
            : { text: "first" },
        issuedAt: 1,
      };
      const ack = await gateway.handleCommand(command);
      expect(ack.status).toBe("accepted");
      expect(indexFrames(stub)).toMatchObject([
        {
          payload: {
            kind: "deltas",
            deltas: [
              {
                op: "session.upserted",
                session: { sessionId: "live-1", title: "first", phase: "draft" },
              },
            ],
          },
        },
      ]);
      await gateway.handleCommand(command);
      expect(indexFrames(stub)).toHaveLength(1);
      gateway.dispose();
    },
  );

  it("saturated mobile index subscriber does not block desktop and drains only itself", async () => {
    const stub: Stub = {
      frames: [],
      sessions: new Set(["live-1"]),
      sessionWorkspace: new Map([["live-1", "ws-1"]]),
      stored: [],
    };
    const gateway = makeGateway(stub, { withIndexHooks: true });
    gateway.ingest(
      "live-1",
      event("live-1", 1, SessionEventType.SessionCreated, {
        mode: "default",
        contextWindow: 200_000,
      }),
    );
    const desktop = await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "desktop-index",
      clientMode: "desktop-continuous",
    });
    const mobile = await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "mobile-index",
      clientMode: "web-remote-replayable",
    });

    gateway.setConnectionFlowState({ connectionId: "mobile-index", state: "saturated" });
    gateway.ingest(
      "live-1",
      event("live-1", 2, SessionEventType.SessionTitleUpdated, {
        previousTitle: "",
        source: "custom",
        title: "changed-while-paused",
      }),
    );
    expect(indexFrames(stub).map((frame) => frame.subscriptionId)).toEqual([
      desktop.ack.subscriptionId,
    ]);

    gateway.setConnectionFlowState({ connectionId: "mobile-index", state: "drained" });
    expect(indexFrames(stub).map((frame) => frame.subscriptionId)).toEqual([
      desktop.ack.subscriptionId,
      mobile.ack.subscriptionId,
    ]);
  });

  it("sessions-index recovery commit 后无新 ingest 也会 flush 在途期间增量", async () => {
    const stub: Stub = {
      frames: [],
      sessions: new Set(["live-1"]),
      sessionWorkspace: new Map([["live-1", "ws-1"]]),
      stored: [],
    };
    const gateway = makeGateway(stub, { withIndexHooks: true });
    gateway.ingest(
      "live-1",
      event("live-1", 1, SessionEventType.SessionCreated, {
        mode: "default",
        contextWindow: 200_000,
      }),
    );
    const subscribed = await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "conn-1",
      clientMode: "desktop-continuous",
    });
    const recovery = gateway.resyncReserved({
      topic: "sessions-index/ws-1",
      connectionId: "conn-1",
      subscriptionId: subscribed.ack.subscriptionId,
      base: {
        logEpoch: subscribed.ack.logEpoch,
        seq: subscribed.initialFrame?.toSeq ?? 0,
      },
    });

    gateway.ingest(
      "live-1",
      event("live-1", 2, SessionEventType.SessionTitleUpdated, {
        previousTitle: "",
        source: "custom",
        title: "during-recovery",
      }),
    );
    expect(indexFrames(stub)).toEqual([]);
    expect(recovery.commit()).toBe(true);
    expect(indexFrames(stub)).toHaveLength(1);
    expect(indexFrames(stub)[0]).toMatchObject({
      payload: { kind: "deltas" },
    });
  });

  it("initial physical encode 失败会回滚 sessions-index subscription", async () => {
    const summary = storedSummary("oversized");
    summary.title = "x".repeat(17 * 1024 * 1024);
    const stub: Stub = {
      frames: [],
      sessions: new Set(),
      sessionWorkspace: new Map(),
      stored: [summary],
    };
    const gateway = makeGateway(stub, { withIndexHooks: true });
    await expect(
      gateway.subscribeSessionsIndex({
        topic: "sessions-index/ws-1",
        connectionId: "conn-1",
        clientMode: "desktop-continuous",
      }),
    ).rejects.toThrow("proto.frameAssemblyTooLarge");
    const publishers = (
      gateway as unknown as {
        state: { indexPublishers: Map<string, { hasSubscribers(): boolean }> };
      }
    ).state.indexPublishers;
    expect(publishers.get("ws-1")?.hasSubscribers()).toBe(false);
  });

  it("subscribe：store 种子 + live 覆盖 → snapshot 含两会话", async () => {
    const stub: Stub = {
      frames: [],
      sessions: new Set(["live-1"]),
      sessionWorkspace: new Map([["live-1", "ws-1"]]),
      stored: [storedSummary("cold-1")],
    };
    const gateway = makeGateway(stub, { withIndexHooks: true });
    // 先让 live-1 有 conversation 投影
    gateway.ingest(
      "live-1",
      event("live-1", 1, SessionEventType.SessionCreated, {
        mode: "default",
        contextWindow: 200_000,
      }),
    );
    const res = await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "conn-1",
      clientMode: "desktop-continuous",
    });
    expect(res.ack.mode).toBe("snapshot");
    expect(res.initialFrame?.payload.kind).toBe("snapshot");
    if (res.initialFrame?.payload.kind === "snapshot") {
      const ids = res.initialFrame.payload.snapshot.sessions.map((s) => s.sessionId).sort();
      expect(ids).toEqual(["cold-1", "live-1"]);
    }
  });

  it("异步冷种子未完成时 dispose：不得在销毁后重新注册 publisher 或完成订阅", async () => {
    let releaseLoad!: (summaries: SessionSummary[]) => void;
    const stub: Stub = {
      frames: [],
      sessions: new Set(),
      sessionWorkspace: new Map(),
      stored: [],
      loadStored: () =>
        new Promise<SessionSummary[]>((resolve) => {
          releaseLoad = resolve;
        }),
    };
    const gateway = makeGateway(stub, { withIndexHooks: true });
    const subscribing = gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "conn-disposed",
      clientMode: "desktop-continuous",
    });

    gateway.dispose();
    releaseLoad([storedSummary("late-session")]);

    await expect(subscribing).rejects.toThrow("fault.gateway.disposed");
    const publishers = (
      gateway as unknown as {
        state: { indexPublishers: { get(workspaceId: string): unknown } };
      }
    ).state.indexPublishers;
    expect(publishers.get("ws-1")).toBeUndefined();
    expect(indexFrames(stub)).toEqual([]);
  });

  it("draft（deferred 未发首条）不进列表：种子跳过 + ingest 跳过，提升后入列", async () => {
    const stub: Stub = {
      frames: [],
      sessions: new Set(["draft-1"]),
      sessionWorkspace: new Map([["draft-1", "ws-1"]]),
      stored: [],
      drafts: new Set(["draft-1"]),
    };
    const gateway = makeGateway(stub, { withIndexHooks: true });
    gateway.ingest(
      "draft-1",
      event("draft-1", 1, SessionEventType.SessionCreated, {
        mode: "default",
        contextWindow: 200_000,
      }),
    );
    // 订阅种子：draft 不出现在 snapshot。
    const res = await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "conn-1",
      clientMode: "desktop-continuous",
    });
    if (res.initialFrame?.payload.kind === "snapshot") {
      expect(res.initialFrame.payload.snapshot.sessions).toEqual([]);
    }
    // draft 期间的事件也不产列表帧。
    const framesBefore = indexFrames(stub).length;
    gateway.ingest(
      "draft-1",
      event("draft-1", 2, SessionEventType.SessionTitleUpdated, {
        previousTitle: "",
        source: "custom",
        title: "draft 期标题",
      }),
    );
    expect(indexFrames(stub).length).toBe(framesBefore);
    // 首发提升 persistence 后（draft 标记消失），事件驱动入列。
    stub.drafts?.delete("draft-1");
    gateway.ingest(
      "draft-1",
      event("draft-1", 3, SessionEventType.SessionTitleUpdated, {
        previousTitle: "draft 期标题",
        source: "custom",
        title: "已提升",
      }),
    );
    const upserts = indexFrames(stub).filter(
      (f) =>
        f.payload.kind === "deltas" &&
        f.payload.deltas.some(
          (d) => d.op === "session.upserted" && d.session.sessionId === "draft-1",
        ),
    );
    expect(upserts.length).toBeGreaterThan(0);
  });

  it("fork 暂态 publisher 在 hydration 后无后续事件也会发布 visible summary", async () => {
    const childId = "fork-child";
    const persistedEvents = [
      event(childId, 1, SessionEventType.SessionCreated, {
        mode: "default",
        contextWindow: 200_000,
      }),
      event(
        childId,
        2,
        SessionEventType.TurnStarted,
        { turnNumber: 1, input: "继承问题" },
        "turn-1",
      ),
      event(
        childId,
        3,
        SessionEventType.ModelStreaming,
        { kind: "text_delta", delta: "继承回答", done: false },
        "turn-1",
      ),
      event(
        childId,
        4,
        SessionEventType.TurnComplete,
        {
          response: "继承回答",
          tokenCount: 1,
          toolCallCount: 0,
          duration: 1,
          resultType: "success",
        },
        "turn-1",
      ),
    ];
    const stub: Stub = {
      frames: [],
      sessions: new Set([childId]),
      sessionWorkspace: new Map([[childId, "ws-1"]]),
      stored: [],
      loadPersistedEvents: async () => ({
        events: persistedEvents,
        synthesized: true,
        sourceEventSeq: persistedEvents.length,
      }),
    };
    const gateway = makeGateway(stub, { withIndexHooks: true });

    // fork resume 先建立只有 SessionCreated 的暂态 publisher；此时列表基线是 draft。
    gateway.ingest(
      childId,
      event(childId, 1, SessionEventType.SessionCreated, {
        mode: "default",
        contextWindow: 200_000,
      }),
    );
    const indexSubscription = await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "index-conn",
      clientMode: "desktop-continuous",
    });
    expect(indexSubscription.initialFrame?.payload).toMatchObject({
      kind: "snapshot",
      snapshot: {
        sessions: [expect.objectContaining({ sessionId: childId, phase: "draft" })],
      },
    });

    const framesBeforeHydration = indexFrames(stub).length;
    await gateway.subscribe({
      topic: `conversation/${childId}`,
      connectionId: "conversation-conn",
      clientMode: "desktop-continuous",
    });

    const emitted = indexFrames(stub).slice(framesBeforeHydration);
    expect(emitted).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          subscriptionId: indexSubscription.ack.subscriptionId,
          payload: {
            kind: "deltas",
            deltas: [
              expect.objectContaining({
                op: "session.upserted",
                session: expect.objectContaining({
                  sessionId: childId,
                  phase: "completedSuccess",
                }),
              }),
            ],
          },
        }),
      ]),
    );
  });

  it("ingest 非流式事件 → 列表订阅者收到 upserted 增量帧", async () => {
    const stub: Stub = {
      frames: [],
      sessions: new Set(["live-1"]),
      sessionWorkspace: new Map([["live-1", "ws-1"]]),
      stored: [],
    };
    const gateway = makeGateway(stub, { withIndexHooks: true });
    gateway.ingest(
      "live-1",
      event("live-1", 1, SessionEventType.SessionCreated, {
        mode: "default",
        contextWindow: 200_000,
      }),
    );
    await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "conn-1",
      clientMode: "desktop-continuous",
    });
    const before = indexFrames(stub).length;
    // 标题变化（非流式）→ 应产 upserted
    gateway.ingest(
      "live-1",
      event("live-1", 2, SessionEventType.SessionTitleUpdated, {
        previousTitle: "",
        source: "custom",
        title: "新标题",
      }),
    );
    const emitted = indexFrames(stub).slice(before);
    const deltaFrame = emitted.find((f) => f.payload.kind === "deltas");
    expect(deltaFrame).toBeDefined();
    if (deltaFrame?.payload.kind === "deltas") {
      expect(deltaFrame.payload.deltas[0]).toMatchObject({
        op: "session.upserted",
      });
    }
  });

  it("ModelStreaming 高频增量不触发列表帧", async () => {
    const stub: Stub = {
      frames: [],
      sessions: new Set(["live-1"]),
      sessionWorkspace: new Map([["live-1", "ws-1"]]),
      stored: [],
    };
    const gateway = makeGateway(stub, { withIndexHooks: true });
    gateway.ingest(
      "live-1",
      event("live-1", 1, SessionEventType.SessionCreated, {
        mode: "default",
        contextWindow: 200_000,
      }),
    );
    await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "conn-1",
      clientMode: "desktop-continuous",
    });
    const before = indexFrames(stub).length;
    gateway.ingest(
      "live-1",
      event("live-1", 2, SessionEventType.TurnStarted, { turnNumber: 1, input: "hi" }, "t1"),
    );
    gateway.ingest(
      "live-1",
      event(
        "live-1",
        3,
        SessionEventType.ModelStreaming,
        { kind: "text_start", delta: "", done: false },
        "t1",
      ),
    );
    gateway.ingest(
      "live-1",
      event(
        "live-1",
        4,
        SessionEventType.ModelStreaming,
        { kind: "text_delta", delta: "abc", done: false },
        "t1",
      ),
    );
    const emitted = indexFrames(stub).slice(before);
    // TurnStarted 触发一帧（phase→running），两条 ModelStreaming 不再触发
    expect(emitted.length).toBe(1);
  });

  it("关闭运行实例不发删除事件，列表仍保留持久化会话", async () => {
    const stub: Stub = {
      frames: [],
      sessions: new Set(["live-1"]),
      sessionWorkspace: new Map([["live-1", "ws-1"]]),
      stored: [],
    };
    const gateway = makeGateway(stub, { withIndexHooks: true });
    gateway.ingest(
      "live-1",
      event("live-1", 1, SessionEventType.SessionCreated, {
        mode: "default",
        contextWindow: 200_000,
      }),
    );
    await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "conn-1",
      clientMode: "desktop-continuous",
    });
    const before = indexFrames(stub).length;
    gateway.disposeSession("live-1");
    expect(indexFrames(stub).slice(before)).toEqual([]);
    const next = await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "conn-2",
      clientMode: "web-remote-replayable",
    });
    expect(next.initialFrame?.payload).toMatchObject({
      kind: "snapshot",
      snapshot: { sessions: [expect.objectContaining({ sessionId: "live-1" })] },
    });
  });

  it("disposeSession → session.removed 增量帧", async () => {
    const stub: Stub = {
      frames: [],
      sessions: new Set(["live-1"]),
      sessionWorkspace: new Map([["live-1", "ws-1"]]),
      stored: [],
    };
    const gateway = makeGateway(stub, { withIndexHooks: true });
    gateway.ingest(
      "live-1",
      event("live-1", 1, SessionEventType.SessionCreated, {
        mode: "default",
        contextWindow: 200_000,
      }),
    );
    await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "conn-1",
      clientMode: "desktop-continuous",
    });
    const before = indexFrames(stub).length;
    gateway.disposeSession("live-1", { deleted: true });
    const emitted = indexFrames(stub).slice(before);
    const removed = emitted.find(
      (f) =>
        f.payload.kind === "deltas" && f.payload.deltas.some((d) => d.op === "session.removed"),
    );
    expect(removed).toBeDefined();
  });

  it("无订阅者时 disposeSession 仍移除 index projection，重订阅 snapshot 不复活", async () => {
    const stub: Stub = {
      frames: [],
      sessions: new Set(["live-1"]),
      sessionWorkspace: new Map([["live-1", "ws-1"]]),
      stored: [],
    };
    const gateway = makeGateway(stub, { withIndexHooks: true });
    gateway.ingest(
      "live-1",
      event("live-1", 1, SessionEventType.SessionCreated, {
        mode: "default",
        contextWindow: 200_000,
      }),
    );
    const first = await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "conn-1",
      clientMode: "desktop-continuous",
    });
    gateway.unsubscribe({
      topic: "sessions-index/ws-1",
      subscriptionId: first.ack.subscriptionId,
      connectionId: "conn-1",
    });

    // disposeSession 的删除必须更新无订阅者 publisher；否则已有 publisher 会把已删除会话
    // 带进下一次 snapshot，造成任务复活。
    gateway.disposeSession("live-1", { deleted: true });

    const second = await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "conn-2",
      clientMode: "desktop-continuous",
    });
    if (second.initialFrame?.payload.kind === "snapshot") {
      expect(second.initialFrame.payload.snapshot.sessions).toEqual([]);
    } else {
      throw new Error("Expected sessions-index snapshot");
    }
  });

  it("旧宿主（无 index hooks）→ sessions-index 路径 no-op，conversation ingest 不受影响", () => {
    const stub: Stub = {
      frames: [],
      sessions: new Set(["live-1"]),
      sessionWorkspace: new Map(),
      stored: [],
    };
    const gateway = makeGateway(stub, { withIndexHooks: false });
    expect(() =>
      gateway.ingest(
        "live-1",
        event("live-1", 1, SessionEventType.SessionCreated, {
          mode: "default",
          contextWindow: 200_000,
        }),
      ),
    ).not.toThrow();
    expect(indexFrames(stub)).toHaveLength(0);
  });

  it("unsubscribeSessionsIndex 后 ingest 不再产列表帧", async () => {
    const stub: Stub = {
      frames: [],
      sessions: new Set(["live-1"]),
      sessionWorkspace: new Map([["live-1", "ws-1"]]),
      stored: [],
    };
    const gateway = makeGateway(stub, { withIndexHooks: true });
    gateway.ingest(
      "live-1",
      event("live-1", 1, SessionEventType.SessionCreated, {
        mode: "default",
        contextWindow: 200_000,
      }),
    );
    const res = await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "conn-1",
      clientMode: "desktop-continuous",
    });
    gateway.unsubscribe({
      topic: "sessions-index/ws-1",
      subscriptionId: res.ack.subscriptionId,
      connectionId: "conn-1",
    });
    const before = indexFrames(stub).length;
    gateway.ingest(
      "live-1",
      event("live-1", 2, SessionEventType.SessionTitleUpdated, {
        previousTitle: "",
        source: "custom",
        title: "退订后",
      }),
    );
    expect(indexFrames(stub).length).toBe(before);
  });

  it("无订阅者窗口仍推进 index projection，重订阅 snapshot 返回当前 phase", async () => {
    const stub: Stub = {
      frames: [],
      sessions: new Set(["live-1"]),
      sessionWorkspace: new Map([["live-1", "ws-1"]]),
      stored: [],
    };
    const gateway = makeGateway(stub, { withIndexHooks: true });
    gateway.ingest(
      "live-1",
      event("live-1", 1, SessionEventType.SessionCreated, {
        mode: "default",
        contextWindow: 200_000,
      }),
    );
    const first = await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "conn-1",
      clientMode: "desktop-continuous",
    });
    expect(first.initialFrame?.payload).toMatchObject({
      kind: "snapshot",
      snapshot: { sessions: [expect.objectContaining({ sessionId: "live-1" })] },
    });
    gateway.unsubscribe({
      topic: "sessions-index/ws-1",
      subscriptionId: first.ack.subscriptionId,
      connectionId: "conn-1",
    });

    // 退订窗口内没有任何列表消费者；修复前 publishCurrentSummaryToIndex 会直接
    // return，导致之后的 snapshot 仍停留在窗口前的 phase。
    gateway.ingest(
      "live-1",
      event("live-1", 2, SessionEventType.TurnStarted, { turnNumber: 1, input: "hi" }, "t1"),
    );

    const second = await gateway.subscribeSessionsIndex({
      topic: "sessions-index/ws-1",
      connectionId: "conn-2",
      clientMode: "desktop-continuous",
    });
    expect(second.initialFrame?.payload).toMatchObject({
      kind: "snapshot",
      snapshot: {
        sessions: [expect.objectContaining({ sessionId: "live-1", phase: "running" })],
      },
    });
  });
});

describe("sessions-index reconciliation", () => {
  it("validates and delegates a bounded read without creating a conversation runtime", async () => {
    let received: unknown;
    const gateway = new ConversationV4Gateway({
      sessionExists: () => false,
      emitWireFrame: () => {},
      executeCommand: (...args) => stub.executeCommand?.(...args) ?? Promise.resolve(undefined),
      reconcileSessions: async (params) => {
        received = params;
        return {
          sessions: [
            {
              sessionId: "deleted",
              exists: true,
              deleted: true,
              title: "removed",
              titleSource: "custom",
              createdAt: 1,
              updatedAt: 2,
              lastOutcome: "error",
            },
            { sessionId: "missing", exists: false, deleted: false },
          ],
        };
      },
    });
    expect(
      await gateway.reconcileSessions({ workspaceId: "/w", sessionIds: ["deleted", "missing"] }),
    ).toMatchObject({ sessions: [{ deleted: true }, { exists: false }] });
    expect(received).toEqual({ workspaceId: "/w", sessionIds: ["deleted", "missing"] });
    await expect(
      gateway.reconcileSessions({ workspaceId: "/w", sessionIds: Array(257).fill("s") }),
    ).rejects.toThrow();
    gateway.dispose();
  });
});
