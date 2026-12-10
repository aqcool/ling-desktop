import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { createSqliteSessionStore } from "@zcode/adapters";
import type { MessageId, PartId, ProjectId, SessionId } from "@zcode/contracts";
import { importZCodeSession } from "../import-session.js";

test("imports the selected session once without changing the legacy store", async (context) => {
  const cwd = await mkdtemp(join(tmpdir(), "zcode-pi-import-"));
  context.after(() => rm(cwd, { recursive: true, force: true }));
  const dbPath = join(cwd, "legacy.sqlite");
  const sessionDir = join(cwd, "pi-sessions");
  const sessionId = "session-legacy" as SessionId;
  const messageID = "user-legacy" as MessageId;
  const abandonedID = "abandoned-input" as MessageId;
  const replyID = "active-reply" as MessageId;
  const created = Date.UTC(2026, 0, 1);
  const store = await createSqliteSessionStore({ dbPath });
  try {
    await store.createSession({
      id: sessionId,
      projectID: "global" as ProjectId,
      directory: cwd,
      slug: sessionId,
      title: "Legacy conversation",
      version: "0.18.0",
      time: { created, updated: created },
    });
    await store.saveMessage({
      id: messageID,
      sessionID: sessionId,
      agent: "main",
      role: "user",
      time: { created },
    });
    await store.savePart({
      id: "prompt-part" as PartId,
      messageID,
      sessionID: sessionId,
      type: "text",
      text: "Original prompt",
    });
    await store.savePart({
      id: "unnamed-attachment" as PartId,
      messageID,
      sessionID: sessionId,
      type: "file",
      mime: "image/png",
      url: "data:image/png;base64,PRIVATE-BINARY",
    });
    await store.saveMessage({
      id: abandonedID,
      sessionID: sessionId,
      agent: "main",
      role: "user",
      time: { created: created + 1 },
    });
    await store.savePart({
      id: "abandoned-part" as PartId,
      messageID: abandonedID,
      sessionID: sessionId,
      type: "text",
      text: "Abandoned input",
    });
    await store.saveMessage({
      id: replyID,
      sessionID: sessionId,
      agent: "main",
      role: "assistant",
      parentID: messageID,
      mode: "default",
      path: { cwd, root: cwd },
      cost: 0,
      tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
      time: { created: created + 2 },
    });
    await store.savePart({
      id: "active-reply-part" as PartId,
      messageID: replyID,
      sessionID: sessionId,
      type: "tool",
      callID: "result-1",
      tool: "Read",
      state: {
        status: "completed",
        title: "Read fixture",
        input: {},
        output: "Historical tool result",
        metadata: {},
        time: { start: created + 2, end: created + 2 },
      },
    });
    await store.setRevert({
      sessionID: sessionId,
      revert: {
        messageID: abandonedID,
        targetMessageID: abandonedID,
        branchCutAfterMessageID: abandonedID,
        keptMessageIDs: [messageID],
        scope: "conversation",
        kind: "conversation_rewind",
      },
    });
  } finally {
    store.close();
  }

  const source = await readFile(dbPath);
  const input = { cwd, dbPath, sessionDir, sessionId };
  await assert.rejects(importZCodeSession({ ...input, cwd: tmpdir() }), /different workspace/);
  const [first, second] = await Promise.all([importZCodeSession(input), importZCodeSession(input)]);
  assert.deepEqual([first.status, second.status].sort(), ["already-imported", "imported"]);
  assert.equal(first.path, second.path);
  assert.deepEqual(await readFile(dbPath), source);

  const restored = SessionManager.open(first.path, sessionDir);
  assert.equal(restored.getSessionId(), sessionId);
  assert.equal(restored.getSessionName(), "Legacy conversation");
  assert.ok(
    restored
      .getBranch()
      .some(
        (entry) =>
          entry.type === "message" &&
          entry.message.role === "user" &&
          entry.message.content === "Original prompt\n\n[Attached file: attachment]" &&
          entry.message.timestamp === created,
      ),
  );
  const target = await readFile(first.path, "utf8");
  assert.match(target, /Historical tool result/);
  assert.doesNotMatch(target, /Abandoned input|PRIVATE-BINARY/);

  // 从不同源导入同 ID 时，保留先前的目标文件。
  const copiedDbPath = join(cwd, "copied-source.sqlite");
  await writeFile(copiedDbPath, source);
  await assert.rejects(importZCodeSession({ ...input, dbPath: copiedDbPath }), /already occupies/);
  assert.equal(await readFile(first.path, "utf8"), target);
});
