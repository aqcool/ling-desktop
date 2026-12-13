// v4 transcript 锚点写入测试（M2，docs/v4-refactor/07-persistence「无迁移」清单）：
// persistUserPrompt / persistAssistantMessage / persistSyntheticUserNoticeForSession
// 必须把 traceContext.turnId 与 v4 origin 词表落进 message.anchor（additive JSON）。
import { describe, expect, it } from "vitest";
import type { MessageInfo, MessageCommitBundle, TraceContext } from "@ling/contracts";
import { createMessageId, createTraceId, createTurnId } from "@ling/contracts";
import {
  persistAssistantMessage,
  persistSyntheticUserNoticeForSession,
  persistUserPrompt,
} from "../src/runtime/methods/message-persistence.js";

function createHarness() {
  const saved: MessageInfo[] = [];
  const bundles: MessageCommitBundle[] = [];
  const fakeRuntime = {
    latestConversationMessageId: null as string | null,
    latestAssistantMessageId: null as string | null,
    latestAssistantTurnId: null as string | null,
    sessionId: "session-anchor",
    sessionStore: {
      async commitMessageBundle(bundle: MessageCommitBundle) {
        bundles.push(bundle);
        saved.push(...bundle.messages.map((m) => m.info));
      },
    },
    workingDirectory: "/tmp/w",
    workspaceRoot: "/tmp/w",
    config: { systemPrompt: "sys", envInfo: undefined },
    getSessionModelSelection: () => ({
      providerId: "prov",
      modelId: "model",
      options: { reasoningLevel: "high" },
    }),
    getTools: () => [],
    getPlanEnabled: () => false,
    async persistMessage(input: MessageInfo) {
      saved.push(input);
    },
    logger: undefined,
  };
  return { saved, fakeRuntime, bundles };
}

function trace(turnId?: ReturnType<typeof createTurnId>): TraceContext {
  return { traceId: createTraceId(), turnId };
}

describe("v4 transcript 锚点（additive JSON）", () => {
  it("persistUserPrompt：anchor 带 turnId + origin=realUser", async () => {
    const { saved, fakeRuntime, bundles } = createHarness();
    const turnId = createTurnId();
    await persistUserPrompt.call(
      fakeRuntime as never,
      createMessageId(),
      "hello",
      undefined,
      trace(turnId),
    );
    expect(bundles).toHaveLength(1);
    expect(bundles[0]?.messages).toMatchObject([
      { info: saved[0], parts: [{ type: "text", text: "hello" }] },
    ]);
    expect(saved[0]?.role).toBe("user");
    expect(saved[0]?.anchor).toEqual({ turnId, origin: "realUser" });
  });

  it("整条输入提交失败时直接返回存储错误，不拆分重写", async () => {
    const { saved, fakeRuntime } = createHarness();
    fakeRuntime.sessionStore.commitMessageBundle = async () => {
      throw new Error("commit failed");
    };
    await expect(
      persistUserPrompt.call(fakeRuntime as never, createMessageId(), "plain", undefined, trace()),
    ).rejects.toThrow("commit failed");
    expect(saved).toEqual([]);
  });

  it("persistAssistantMessage：anchor 带 turnId；无 turnId 时不写空对象", async () => {
    const { saved, fakeRuntime } = createHarness();
    const turnId = createTurnId();
    const parentId = createMessageId();
    await persistAssistantMessage.call(
      fakeRuntime as never,
      createMessageId(),
      parentId,
      Date.now(),
      undefined,
      trace(turnId),
    );
    expect(saved[0]?.anchor).toEqual({ turnId, origin: undefined });
    expect(saved[0]).toMatchObject({ providerId: "prov", modelId: "model" });
    expect(saved[0]).not.toHaveProperty("variant");

    await persistAssistantMessage.call(
      fakeRuntime as never,
      createMessageId(),
      parentId,
      Date.now(),
      undefined,
      trace(),
    );
    expect(saved[1]?.anchor).toBeUndefined();
  });

  it("synthetic notice：旧 source 映射到 v4 origin 词表", async () => {
    const cases = [
      { source: "background_task", origin: "backgroundResult" },
      { source: "subagent", origin: "backgroundResult" },
      { source: "goal-continuation", origin: "goalContinuation" },
      { source: "fork", origin: "synthetic" },
      { source: "rewind", origin: "synthetic" },
    ] as const;
    for (const { source, origin } of cases) {
      const { saved, fakeRuntime } = createHarness();
      const turnId = createTurnId();
      await persistSyntheticUserNoticeForSession.call(fakeRuntime as never, {
        messageID: createMessageId(),
        sessionId: "session-anchor",
        source,
        text: "notice",
        traceContext: trace(turnId),
      });
      expect(saved[0]?.anchor).toEqual({ turnId, origin });
    }
  });

  it("synthetic notice：fork 默认写成 model-only provider context", async () => {
    const { saved, fakeRuntime } = createHarness();
    await persistSyntheticUserNoticeForSession.call(fakeRuntime as never, {
      messageID: createMessageId(),
      sessionId: "session-anchor",
      source: "fork",
      text: "fork notice",
      traceContext: trace(createTurnId()),
    });

    expect(saved[0]).toMatchObject({
      role: "user",
      source: "fork",
      synthetic: true,
      visibility: "model-only",
      semantics: {
        kind: "fork_notice",
        origin: "agent_runtime",
        providerVisibility: "visible",
        transcriptVisibility: "hidden",
        uiVisibility: "hidden",
      },
    });
  });
});
