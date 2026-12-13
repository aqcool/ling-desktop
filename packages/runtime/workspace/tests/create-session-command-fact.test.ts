import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSqliteSessionStore } from "@ling/adapters/storage";
import {
  sessionInput,
  messageInput,
} from "../../adapters/tests/fixtures/session-transaction-race.js";
import { describe, expect, it, vi } from "vitest";
import type { SessionId, SessionInputRecord, SessionStorePort } from "@ling/contracts";
import { lookupGlobalCreateSessionCommand } from "../src/ling-protocol-v4/create-session-command-fact.js";

const sessionId = "session-created-first" as SessionId;

function record(status: SessionInputRecord["status"]): SessionInputRecord {
  return {
    id: "queue_create-command",
    sessionID: sessionId,
    kind: "sendText",
    delivery: "queue",
    payload: {
      text: "first input",
      sourceCommandType: "createSession",
      conversationInputIntent: { sourceCommandId: "create-command" },
    },
    admittedSequence: 0,
    status,
    time: { created: 1, updated: 1 },
  };
}

describe("global createSession command fact", () => {
  it.each(["promoted", "cancelled", "discarded", "failed"] as const)(
    "重启后保留 %s 的首次命令关联，清除输入内容",
    async (status) => {
      const root = await mkdtemp(join(tmpdir(), "command-fact-"));
      const dbPath = join(root, "catalog.sqlite");
      let store = await createSqliteSessionStore({ dbPath });
      try {
        await store.createSession(sessionInput(sessionId, root));
        const input = record("admitted");
        await store.saveSessionInput(input);
        const payload = {
          text: "edited",
          attachments: [{ ref: "private" }],
          conversationInputIntent: { sourceCommandId: "create-command", text: "edited" },
        };
        await store.saveSessionInput({ ...input, payload });
        if (status === "promoted") {
          const { info: message, parts } = messageInput(sessionId);
          await store.promoteSessionInput({ id: input.id, sessionID: sessionId, message, parts });
          await store.flushPiHistory(sessionId);
        } else {
          await store.settleSessionInput({
            id: input.id,
            sessionID: sessionId,
            status,
            reason: "fault.command.stopped",
          });
        }
        store.close();
        store = await createSqliteSessionStore({ dbPath });
        const fact = await lookupGlobalCreateSessionCommand(store, "create-command");
        expect(fact).toEqual({
          commandId: "create-command",
          revisionAtDecision: 0,
          ...(status === "promoted"
            ? { status: "accepted", result: { type: "createSession", sessionId } }
            : { status: "failed", reasonCode: "fault.command.stopped" }),
        });
        expect((await store.getSessionInputById(input.id))?.payload).toEqual({
          ...input.payload,
          text: "",
        });
        expect(await store.messages({ sessionID: sessionId })).toHaveLength(
          status === "promoted" ? 1 : 0,
        );
      } finally {
        store.close();
        await rm(root, { recursive: true, force: true });
      }
    },
  );

  it("restart 前仅 admitted 的 firstInput 显式 discarded，不创建第二个 session", async () => {
    const settleSessionInput = vi.fn().mockResolvedValue(undefined);
    const store = {
      getSessionInputById: vi.fn().mockResolvedValue(record("admitted")),
      settleSessionInput,
    } as unknown as SessionStorePort;

    await expect(lookupGlobalCreateSessionCommand(store, "create-command")).resolves.toMatchObject({
      commandId: "create-command",
      status: "failed",
      reasonCode: "fault.command.inputDiscardedOnRestart",
    });
    expect(settleSessionInput).toHaveBeenCalledWith({
      id: "queue_create-command",
      sessionID: sessionId,
      status: "discarded",
      reason: "session_resumed",
    });
  });

  it("普通 sendText 的同名 ledger 不能冒充 global createSession fact", async () => {
    const ordinary = record("promoted");
    ordinary.payload.sourceCommandType = "sendText";
    const store = {
      getSessionInputById: vi.fn().mockResolvedValue(ordinary),
    } as unknown as SessionStorePort;
    await expect(lookupGlobalCreateSessionCommand(store, "create-command")).resolves.toBeNull();
  });
});
