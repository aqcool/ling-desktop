import { DatabaseSync } from "node:sqlite";
import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { createMessageId, createPartId } from "@ling/contracts";
import { afterEach, beforeEach, expect, it } from "vitest";
import { SqliteSessionStore } from "../src/storage/session-store/sqlite-session-store.js";

import {
  sessionInput,
  messageInput,
  SURVIVOR_ID as sessionID,
  HISTORY_MARKER,
} from "./fixtures/session-transaction-race.js";

let root: string, dbPath: string, file: string;
let store: SqliteSessionStore;
let db: DatabaseSync;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "pi-only-"));
  dbPath = join(root, "sessions.sqlite");
  file = join(dbPath + ".pi-sessions", sessionID + ".jsonl");
  store = await SqliteSessionStore.open({ dbPath });
  await store.createSession(sessionInput(sessionID, root));
  db = new DatabaseSync(dbPath);
});
afterEach(async () => {
  db.close();
  store.close();
  await rm(root, { recursive: true, force: true });
});
async function restart() {
  const previous = store;
  store = await SqliteSessionStore.open({ dbPath });
  previous.close();
}
function noSqlHistory() {
  expect(
    db
      .prepare(
        "select name from sqlite_schema where name in ('message','part','permission','session_task_link') or name glob 'workflow_*' or name glob 'dwf_*'",
      )
      .all(),
  ).toEqual([]);
  expect(
    db
      .prepare("pragma table_info(input_history)")
      .all()
      .map((row) => row.name),
  ).toEqual(["id", "project_id", "session_id", "kind", "time_created"]);
  for (const table of ["session_input", "session_entry", "input_history"]) {
    expect(
      JSON.stringify(db.prepare("select * from " + table + " where session_id=?").all(sessionID)),
    ).not.toContain(HISTORY_MARKER);
  }
}
async function enqueue(n: number) {
  const id = "input-" + n;
  const messageID = createMessageId(id);
  const text = HISTORY_MARKER + n;
  await store.saveSessionInput({
    id,
    sessionID,
    kind: "sendText",
    delivery: "queue",
    payload: { text, intent: { text } },
  });
  const row = messageInput();
  return {
    id,
    sessionID,
    message: { ...row.info, id: messageID },
    parts: [{ ...row.parts[0]!, id: createPartId(id), messageID, type: "text" as const, text }],
  };
}

it("每次准入只提交一份正文，重启恢复队列，重复投递不改写已消费输入", async () => {
  const { projectID } = sessionInput(sessionID, root);
  for (const n of [1, 2]) {
    const item = await enqueue(n);
    await store.recordInputHistory({
      projectID,
      sessionID,
      text: item.parts[0]!.text,
      kind: "prompt",
    });
    await restart();
    expect((await store.getSessionInputById(item.id))?.payload.text).toBe(item.parts[0]!.text);
    await store.promoteSessionInput(item);
    await store.preparePiHistory(sessionID, item.message.id, "openai-completions");
    await store.flushPiHistory(sessionID);
    await store.promoteSessionInput(item);
    await store.saveSessionInput({
      id: item.id,
      sessionID,
      kind: "sendText",
      delivery: "queue",
      payload: { text: HISTORY_MARKER },
    });
    expect(await store.getSessionInputById(item.id)).toMatchObject({
      status: "promoted",
      promotedSequence: n - 1,
    });
    expect((await store.recallPreviousInputHistory({ projectID }))?.text).toEqual(
      item.parts[0]!.text,
    );
    noSqlHistory();
  }
  await restart();
  expect(SessionManager.open(file).buildSessionContext().messages).toHaveLength(2);
  expect(await store.messages({ sessionID })).toHaveLength(2);
  noSqlHistory();
});

it("账本拒绝时保留队列和旧分支，提交后换名中断只接受已确认摘要", async () => {
  const item = await enqueue(1);
  db.exec(
    "create trigger fail before update on session_input begin select raise(abort,'rollback'); end",
  );
  await expect(store.promoteSessionInput(item)).rejects.toThrow("rollback");
  expect((await store.getSessionInputById(item.id))?.status).toBe("admitted");
  expect(await store.messages({ sessionID })).toEqual([]);
  db.exec("drop trigger fail");
  await store.promoteSessionInput(item);
  const previous = await readFile(file);
  await store.flushPiHistory(sessionID);
  await rename(file, file + ".next");
  await writeFile(file, previous);
  await restart();
  expect(await store.messages({ sessionID })).toHaveLength(1);
  expect(SessionManager.open(file).buildSessionContext().messages).toHaveLength(1);
  await writeFile(file, "corrupt");
  await writeFile(file + ".next", "uncommitted");
  await expect(store.messages({ sessionID })).rejects.toThrow(/Pi/);
  noSqlHistory();
});

it("真正删除会话时移除 Pi 文件，其他会话的附件引用仍阻止误删", async () => {
  const row = messageInput();
  await store.commitMessageBundle({
    sessionID,
    messages: [
      { ...row, parts: [{ ...row.parts[0]!, type: "text", text: "ling-artifact://source/asset" }] },
    ],
  });
  expect((await store.listArtifactReferrers(["source" as never])).get("source" as never)).toEqual([
    sessionID,
  ]);
  const preview = await store.inspectSessionDeletion(sessionID);
  await store.beginSessionDeletion(sessionID, preview.revision, "delete", []);
  await store.completeSessionDeletion(sessionID);
  await expect(readFile(file)).rejects.toMatchObject({ code: "ENOENT" });
});

it("已提交后才写入的输入召回也只保存引用，更新和重开后仍能取回原始输入", async () => {
  const { projectID } = sessionInput(sessionID, root);
  const row = messageInput();
  await store.commitMessageBundle({ sessionID, messages: [row] });
  await store.flushPiHistory(sessionID);
  await store.recordInputHistory({ projectID, sessionID, kind: "prompt", text: HISTORY_MARKER });
  noSqlHistory();
  expect((await readFile(file, "utf8")).split(HISTORY_MARKER)).toHaveLength(2);
  await store.savePart({ ...row.parts[0]!, type: "text", text: "modified" });
  await restart();
  expect(await store.recallPreviousInputHistory({ projectID })).toMatchObject({
    text: HISTORY_MARKER,
  });
});

it("并发窗口的同一条命令只提升一次，撤销后拒绝迟到的提升", async () => {
  const item = await enqueue(1);
  const other = await SqliteSessionStore.open({ dbPath });
  try {
    await Promise.all([store.promoteSessionInput(item), other.promoteSessionInput(item)]);
    expect(await other.messages({ sessionID })).toHaveLength(1);
    expect(await store.getSessionInputById(item.id)).toMatchObject({ promotedSequence: 0 });
    const cancelled = await enqueue(2);
    await store.settleSessionInput({ id: cancelled.id, sessionID, status: "cancelled" });
    await expect(other.promoteSessionInput(cancelled)).rejects.toThrow(/admitted/);
    expect(await store.messages({ sessionID })).toHaveLength(1);
  } finally {
    other.close();
  }
});

it("共享上下文与提升在同一提交边界内生效", async () => {
  const original = messageInput();
  const info = {
    ...original.info,
    metadata: { contextId: "share", sharedContextStatus: "pending" },
  };
  await store.commitMessageBundle({ sessionID, messages: [{ ...original, info }] });
  await store.saveSessionEntry({
    sessionID,
    id: "share-entry",
    type: "v4/shared_context_import",
    data: { contextId: "share", status: "pending" },
    time: { created: 1, updated: 1 },
  });
  const item = await enqueue(1);
  await store.promoteSessionInput({
    ...item,
    message: {
      ...item.message,
      metadata: {
        inputIntent: {
          sharedContextRefs: [{ kind: "shared_context_import", context_id: "share" }],
        },
      },
    },
  });
  await restart();
  expect((await store.messages({ sessionID }))[0]?.info.metadata).toMatchObject({
    sharedContextStatus: "attached",
  });
  expect(
    (await store.sessionEntries({ sessionID, type: "v4/shared_context_import" }))[0]?.data,
  ).toMatchObject({ status: "attached", attachedMessageId: item.message.id });
  noSqlHistory();
});

it("回退提交失败时游标和文件都指向原分支", async () => {
  for (const n of [1, 2]) await store.promoteSessionInput(await enqueue(n));
  await store.flushPiHistory(sessionID);
  const before = await readFile(file, "utf8");
  const [first, last] = await store.messages({ sessionID });
  const revert = {
    messageID: last!.info.id,
    kind: "conversation_rewind" as const,
    targetMessageID: last!.info.id,
    branchCutAfterMessageID: last!.info.id,
    keptMessageIDs: [first!.info.id],
  };
  db.exec(
    "create trigger abort_branch before update on session_entry when new.type='pi/history-v1' begin select raise(abort,'rollback branch');end",
  );
  await expect(store.setRevert({ sessionID, revert })).rejects.toThrow("rollback branch");
  expect((await store.getSession(sessionID))?.revert).toBeUndefined();
  expect(await readFile(file, "utf8")).toBe(before);
  db.exec("drop trigger abort_branch");
  await store.setRevert({ sessionID, revert });
  expect(SessionManager.open(file).buildSessionContext().messages).toHaveLength(1);
  await store.clearRevert(sessionID);
  expect(SessionManager.open(file).buildSessionContext().messages).toHaveLength(2);
});

it("相同的输入意图引用 Pi 文本，冷恢复无损还原两种命令形态", async () => {
  const item = await enqueue(1);
  const metadata = {
    inputIntent: { text: item.parts[0]!.text },
    conversationInputIntent: { text: item.parts[0]!.text, kind: "sendText" },
  };
  await store.promoteSessionInput({ ...item, message: { ...item.message, metadata } });
  await store.flushPiHistory(sessionID);
  await restart();
  expect((await store.messages({ sessionID }))[0]!.info.metadata).toEqual(metadata);
  expect((await readFile(file, "utf8")).split(HISTORY_MARKER)).toHaveLength(2);
  noSqlHistory();
});

it("远端会话同样只有 Pi 正文，工作区身份不符时拒绝读取", async () => {
  const { buildServerRemoteWorkspaceIdentity } = await import("@ling/shared");
  const remote = (serverId: string) =>
    buildServerRemoteWorkspaceIdentity({ serverId, workspacePath: root });
  const bind = (serverId: string) =>
    db.prepare("update session set workspace_id=? where id=?").run(remote(serverId), sessionID);
  bind("one");
  await store.promoteSessionInput(await enqueue(1));
  await store.flushPiHistory(sessionID);
  await restart();
  expect(await store.messages({ sessionID })).toHaveLength(1);
  expect(await readFile(file, "utf8")).toContain(HISTORY_MARKER);
  noSqlHistory();
  bind("two");
  await expect(store.messages({ sessionID })).rejects.toThrow("Pi workspace mismatch");
});

it("内存会话也走 Pi 树，关闭即丢弃", async () => {
  const memory = await SqliteSessionStore.open({ dbPath: ":memory:" });
  try {
    await memory.createSession(sessionInput(sessionID, root));
    await memory.commitMessageBundle({ sessionID, messages: [messageInput()] });
    const history = await memory.preparePiHistory(sessionID, undefined, "openai-completions");
    expect(history).toContain(HISTORY_MARKER);
    expect(await memory.messages({ sessionID })).toEqual([
      expect.objectContaining({ info: expect.objectContaining({ sessionID }) }),
    ]);
  } finally {
    memory.close();
  }
});

it("丢失已确认的文件时拒绝读写，不生成替代历史", async () => {
  await store.promoteSessionInput(await enqueue(1));
  await store.flushPiHistory(sessionID);
  await rm(file);
  await restart();
  await expect(store.messages({ sessionID })).rejects.toThrow("Pi session unavailable");
  await expect(store.preparePiHistory(sessionID, undefined, "openai-completions")).rejects.toThrow(
    "Pi session unavailable",
  );
  await expect(readFile(file)).rejects.toMatchObject({ code: "ENOENT" });
  noSqlHistory();
});

it("更新投影时原生分支字节不变，变长和缩短后均可重启", async () => {
  const item = await enqueue(1);
  await store.promoteSessionInput(item);
  await store.flushPiHistory(sessionID);
  const raw = await readFile(file, "utf8");
  const prefix = raw.slice(0, raw.lastIndexOf("\n", raw.length - 2) + 1);
  expect(prefix).toContain(HISTORY_MARKER);
  for (const text of ["多字节🌲".repeat(500), "短"]) {
    const part = { ...item.parts[0]!, text };
    await store.savePart(part);
    const next = await readFile(file, "utf8");
    expect(next.startsWith(prefix)).toBe(true);
    expect(next.slice(prefix.length).trim().split("\n")).toHaveLength(1);
    await restart();
    expect((await store.messages({ sessionID }))[0]?.parts).toEqual([part]);
  }
});

it("Pi 展开首段时，仅另存不同的展示文本，其余内容引用原生块", async () => {
  const { info, parts } = messageInput();
  const unchanged = "UNCHANGED_NATIVE_BLOCK";
  const message = {
    info,
    parts: [
      ...parts,
      { ...parts[0]!, id: createPartId("second"), type: "text" as const, text: unchanged },
    ],
  };
  await store.commitMessageBundle({ sessionID, messages: [message] });
  const manager = SessionManager.inMemory(root, { id: sessionID });
  manager.appendMessage({
    role: "user",
    timestamp: 1,
    content: [
      { type: "text", text: "expanded prompt" },
      { type: "text", text: unchanged },
    ],
  });
  const native =
    [manager.getHeader(), ...manager.getEntries()].map((e) => JSON.stringify(e)).join("\n") + "\n";
  await store.flushPiHistory(sessionID, native);
  await restart();
  expect(await store.messages({ sessionID })).toEqual([message]);
  expect((await readFile(file, "utf8")).split(unchanged)).toHaveLength(2);
});
