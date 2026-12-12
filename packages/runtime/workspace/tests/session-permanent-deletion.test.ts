import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import type { SessionId } from "@ling/contracts";
import { SqliteSessionStore } from "../../adapters/src/storage/session-store/sqlite-session-store.js";
import { createNodeSessionDataFiles } from "../../adapters/src/storage/session-data-files/index.js";
import { NodeToolArtifactStore } from "../../adapters/src/storage/index.js";
import {
  v4SessionDeletionPreviewBatchParamsSchema,
  v4SessionDeletionPreviewBatchResultSchema,
} from "@ling/shared/ling-protocol-v4";
import {
  previewSessionDeletionWith,
  previewSessionDeletionsWith,
  executeSessionDeletionWith,
  type SessionDeletionHost,
} from "../src/ling-protocol/session-data/permanent-deletion.js";
function refPart(url: string, id = "p") {
  return {
    id: id as never,
    sessionID: "fork" as SessionId,
    messageID: "m" as never,
    type: "file" as const,
    mime: "text/plain",
    url,
  };
}
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});
const params = { sessionId: "root", workspace: { workspacePath: "/work/example" } };
async function setup() {
  const root = await mkdtemp(join(tmpdir(), "permanent-deletion-runtime-"));
  const dbPath = join(root, "db.sqlite");
  const store = await SqliteSessionStore.open({ dbPath });
  const db = new DatabaseSync(dbPath);
  cleanups.push(async () => {
    db.close();
    store.close();
    await rm(root, { recursive: true, force: true });
  });
  for (const [id, parentID, taskType] of [
    ["root", undefined, "interactive"],
    ["child", "root", "subagent_child"],
    ["fork", "root", "interactive"],
  ] as const)
    await store.createSession({
      id: id as SessionId,
      projectID: "project" as never,
      slug: id,
      directory: params.workspace.workspacePath,
      title: id,
      version: "1",
      parentID: parentID as SessionId | undefined,
      taskType,
    });
  const sessionID = "fork" as SessionId;
  await store.saveMessage({
    id: "m" as never,
    sessionID,
    role: "user",
    agent: "build",
    time: { created: 1 },
  });
  await store.savePart(refPart("ling-artifact://root/shared"));
  const dir = join(root, "artifacts", "root");
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "shared.png"), "shared");
  await writeFile(join(dir, "private.txt"), "private");
  const files = createNodeSessionDataFiles({
    cliStorageRoot: root,
    memoryRoot: () => join(root, "memories", "projects", "unused", "memory"),
  });
  const busy = new Set<string>();
  const host: SessionDeletionHost = {
    store,
    files,
    busy: (id) => busy.has(id),
    release: async () => {},
    forget: () => {},
  };
  const execute = async (revision: string) =>
    executeSessionDeletionWith(host, { ...params, revision, operationId: "op" });
  return { root, dbPath, db, store, dir, host, busy, execute };
}
describe("归档永久删除执行面", () => {
  it("保留 fork 和引用文件，物理删除正文，重复请求返回已完成", async () => {
    const { root, host, store, dir, execute, db } = await setup();
    for (const id of ["root", "child"]) {
      const sessionID = id as SessionId;
      const messageID = (id + "-message") as never;
      await store.saveMessage({
        id: messageID,
        sessionID,
        role: "user",
        agent: "build",
        time: { created: 1 },
      });
      await store.savePart({
        id: (id + "-part") as never,
        sessionID,
        messageID,
        type: "text",
        text: "E2E_PRIVATE_BODY",
      });
    }
    await store.recordInputHistory({
      projectID: "project" as never,
      sessionID: "root" as SessionId,
      text: "E2E_PRIVATE_INPUT",
      kind: "prompt",
    });
    await writeFile(join(root, "workspace-file.txt"), "E2E_KEEP_WORKSPACE");
    const preview = await previewSessionDeletionWith(host, params);
    expect(preview.forks.map((f) => f.sessionId)).toEqual(["fork"]);
    expect(preview.retainedArtifacts[0]?.fileName).toBe("shared.png");
    expect(preview.deletedFiles).toBe(1);
    expect((await execute(preview.revision)).status).toBe("deleted");
    expect(await store.getSession("root" as SessionId)).toBeNull();
    expect(await store.getSession("fork" as SessionId)).not.toBeNull();
    expect(await readFile(join(dir, "shared.png"), "utf8")).toBe("shared");
    const artifacts = new NodeToolArtifactStore({
      rootDir: join(root, "artifacts"),
      imageCacheRootDir: join(root, "image-cache"),
      videoCacheRootDir: join(root, "video-cache"),
    });
    expect(
      Buffer.from(
        (await artifacts.readToolResultBinaryArtifact({ uri: "ling-artifact://root/shared" }))
          .bytes,
      ).toString(),
    ).toBe("shared");
    await expect(readFile(join(dir, "private.txt"))).rejects.toThrow();
    expect(db.prepare("SELECT 1 FROM session WHERE id IN ('root','child')").get()).toBeUndefined();
    expect(
      db.prepare("select 1 from input_history where session_id in ('root','child')").get(),
    ).toBeUndefined();
    for (const id of ["root", "child"]) {
      await expect(
        readFile(join(root, "db.sqlite.pi-sessions", id + ".jsonl")),
      ).rejects.toMatchObject({ code: "ENOENT" });
    }
    expect(await readFile(join(root, "workspace-file.txt"), "utf8")).toBe("E2E_KEEP_WORKSPACE");
    expect((await execute(preview.revision)).status).toBe("deleted");
  });
  it("其他会话的待执行输入引用也保留附件", async () => {
    const { host, store } = await setup();
    await store.removePart({
      sessionID: "fork" as SessionId,
      messageID: "m" as never,
      partID: "p" as never,
    });
    await store.saveSessionInput({
      id: "ref",
      sessionID: "fork" as SessionId,
      kind: "sendText",
      delivery: "queue",
      payload: { text: "ling-artifact://root/shared" },
    });
    expect(
      (await previewSessionDeletionWith(host, params)).retainedArtifacts.map(
        (file) => file.fileName,
      ),
    ).toEqual(["shared.png"]);
  });
  it("运行中的 owned child 阻止整棵删除", async () => {
    const { host, busy, execute, store } = await setup();
    const preview = await previewSessionDeletionWith(host, params);
    busy.add("child");
    expect(await execute(preview.revision)).toMatchObject({ status: "blocked", reason: "running" });
    expect(await store.getSession("root" as SessionId)).not.toBeNull();
  });
  it("预检后新增文件要求重新确认", async () => {
    const { host, dir, execute, store } = await setup();
    const preview = await previewSessionDeletionWith(host, params);
    await writeFile(join(dir, "new.txt"), "new");
    expect(await execute(preview.revision)).toMatchObject({ status: "blocked", reason: "changed" });
    expect(await store.getSession("root" as SessionId)).not.toBeNull();
  });
  it("预检后新增外部引用要求重查，准入后拒绝迟到引用", async () => {
    const { host, db, store, execute } = await setup();
    const preview = await previewSessionDeletionWith(host, params);
    await store.savePart(refPart("ling-artifact://root/private"));
    expect(await execute(preview.revision)).toMatchObject({ status: "blocked", reason: "changed" });
    expect(db.prepare("SELECT 1 FROM session_purge").get()).toBeUndefined();
    const fresh = await store.inspectSessionDeletion("root" as SessionId);
    await store.beginSessionDeletion("root" as SessionId, fresh.revision, "op", []);
    await expect(store.savePart(refPart("ling-artifact://root/shared"))).rejects.toThrow(
      "session-data.deleting",
    );
    await expect(
      store.saveSessionInput({
        id: "late",
        sessionID: "root" as SessionId,
        kind: "sendText",
        delivery: "queue",
        payload: { text: "late" },
      }),
    ).rejects.toThrow("session-data.deleting");
  });
  it("文件清理后数据库失败，新存储连接凭持久凭据续删", async () => {
    const { host, store, dir, dbPath, execute } = await setup();
    const preview = await previewSessionDeletionWith(host, params);
    host.store = {
      inspectSessionDeletions: store.inspectSessionDeletions.bind(store),
      beginSessionDeletion: store.beginSessionDeletion.bind(store),
      completeSessionDeletion: async () => {
        throw new Error("injected SQL failure");
      },
    };
    expect((await execute(preview.revision)).status).toBe("incomplete");
    await expect(readFile(join(dir, "private.txt"))).rejects.toThrow();
    const reopened = await SqliteSessionStore.open({ dbPath });
    try {
      expect(await reopened.getSession("root" as SessionId)).toBeNull();
      expect((await reopened.inspectSessionDeletion("root" as SessionId)).deleting).toBe(true);
      host.store = reopened;
      expect((await execute(preview.revision)).status).toBe("deleted");
      expect(await readFile(join(dir, "shared.png"), "utf8")).toBe("shared");
    } finally {
      reopened.close();
    }
  });
  it("部分失败留下写屏障，重试只完成余项", async () => {
    const { host, execute, store, db } = await setup();
    const preview = await previewSessionDeletionWith(host, params);
    const remove = host.files.removeSession;
    host.files.removeSession = async () => {
      throw Object.assign(new Error("locked"), { code: "EBUSY" });
    };
    expect((await execute(preview.revision)).status).toBe("incomplete");
    expect(await store.getSession("root" as SessionId)).toBeNull();
    expect(db.prepare("SELECT 1 FROM session WHERE id='root'").get()).toBeDefined();
    await expect(
      store.saveMessage({
        id: "late" as never,
        sessionID: "root" as SessionId,
        role: "user",
        agent: "build",
        time: { created: 1 },
      }),
    ).rejects.toThrow("session-data.deleting");
    host.files.removeSession = remove;
    expect((await execute(preview.revision)).status).toBe("deleted");
  });
  it("跨连接运行态互斥且拒绝错误目录身份", async () => {
    const { host, store, dbPath, execute } = await setup();
    const other = await SqliteSessionStore.open({ dbPath });
    try {
      const preview = await previewSessionDeletionWith(host, params);
      await other.registerSessionRuntime("root" as SessionId);
      expect(await execute(preview.revision)).toMatchObject({
        status: "blocked",
        reason: "in-use",
      });
      await other.unregisterSessionRuntime("root" as SessionId);
      await expect(
        previewSessionDeletionWith(host, { ...params, workspace: { workspacePath: "/other" } }),
      ).rejects.toThrow("identity-mismatch");
      expect(await store.getSession("root" as SessionId)).not.toBeNull();
    } finally {
      other.close();
    }
  });
});

describe("归档永久删除批量预检", () => {
  async function withSecondRoot() {
    const context = await setup();
    // other 没有任何产物文件，但库里留有指向它的引用（文件已丢）。
    await context.store.createSession({
      id: "other" as SessionId,
      projectID: "project" as never,
      slug: "other",
      directory: params.workspace.workspacePath,
      title: "other",
      version: "1",
      taskType: "interactive",
    });
    await context.store.savePart(refPart("ling-artifact://other/lost", "p-lost"));
    const scans: Array<{ sessionId: string; scanArtifactReferences?: boolean }> = [];
    const inspect = context.store.inspectSessionDeletions.bind(context.store);
    context.host.store = {
      inspectSessionDeletions: async (targets) => {
        scans.push(...targets);
        return inspect(targets);
      },
      beginSessionDeletion: context.store.beginSessionDeletion.bind(context.store),
      completeSessionDeletion: context.store.completeSessionDeletion.bind(context.store),
    };
    return { ...context, scans };
  }
  const other = { sessionId: "other", workspace: params.workspace };

  it("参数严格校验：至少 1 项、至多 100 项、拒绝多余字段与非法会话 ID", () => {
    const parse = (value: unknown) => v4SessionDeletionPreviewBatchParamsSchema.safeParse(value);
    expect(parse({ items: [params] }).success).toBe(true);
    expect(parse({ items: [] }).success).toBe(false);
    expect(parse({ items: Array.from({ length: 101 }, () => params) }).success).toBe(false);
    expect(parse({ items: [params], extra: 1 }).success).toBe(false);
    expect(parse({ items: [{ ...params, sessionId: "../x" }] }).success).toBe(false);
    expect(parse({ items: [{ ...params, revision: "r" }] }).success).toBe(false);
  });

  it("结果按顺序逐项返回，与单项预检一致；单项错误不影响其他项", async () => {
    const { host } = await withSecondRoot();
    const items = [
      params,
      { ...params, workspace: { workspacePath: "/other" } },
      other,
      { sessionId: "ghost", workspace: params.workspace },
    ];
    const batch = await previewSessionDeletionsWith(host, { items });
    expect(v4SessionDeletionPreviewBatchResultSchema.parse(batch)).toEqual(batch);
    expect(batch.results).toEqual([
      { preview: await previewSessionDeletionWith(host, params) },
      { error: { code: "session-data.identity-mismatch" } },
      { preview: await previewSessionDeletionWith(host, other) },
      { preview: await previewSessionDeletionWith(host, items[3]!) },
    ]);
    expect(batch.results[3]).toMatchObject({ preview: { blockedReason: "not-found" } });
  });

  it("某个根的存储异常只记为该项错误，同批其他根照常返回", async () => {
    const { host, db } = await withSecondRoot();
    const expected = await previewSessionDeletionWith(host, params);
    // other 的删除凭据损坏：整批存储调用会抛错，应逐根重查，只让 other 失败。
    db.prepare(
      "INSERT INTO session_purge(session_id,root_id,operation_id,retained_artifacts,workspace_path,workspace_identity,state) VALUES('other','other','op-bad','not-json',?,NULL,'deleting')",
    ).run(params.workspace.workspacePath);
    const batch = await previewSessionDeletionsWith(host, { items: [params, other] });
    expect(batch.results[0]).toEqual({ preview: expected });
    expect(batch.results[1]).toHaveProperty("error.code");
  });

  it("只对有产物文件的根做引用扫描；无产物根的悬空引用不列为保留附件", async () => {
    const { host, scans } = await withSecondRoot();
    const batch = await previewSessionDeletionsWith(host, { items: [params, other] });
    // 首轮整批按无产物检查；root 有 artifact 文件，第二轮只为它扫描引用。
    expect(scans).toEqual([
      { sessionId: "root", scanArtifactReferences: false },
      { sessionId: "other", scanArtifactReferences: false },
      { sessionId: "root", scanArtifactReferences: true },
    ]);
    const [rootResult, otherResult] = batch.results;
    expect(rootResult).toMatchObject({
      preview: { retainedArtifacts: [{ fileName: "shared.png" }] },
    });
    expect(otherResult).toMatchObject({ preview: { retainedArtifacts: [], deletedFiles: 0 } });
  });

  it("批量预检的 revision 可直接执行；执行阶段仍拒绝运行中与变化", async () => {
    const { host, busy, store, dir } = await withSecondRoot();
    const [rootResult, otherResult] = (
      await previewSessionDeletionsWith(host, { items: [params, other] })
    ).results;
    if (!rootResult || !("preview" in rootResult) || !otherResult || !("preview" in otherResult))
      throw new Error("preview missing");
    busy.add("child");
    expect(
      await executeSessionDeletionWith(host, {
        ...params,
        revision: rootResult.preview.revision,
        operationId: "op-root",
      }),
    ).toMatchObject({ status: "blocked", reason: "running" });
    busy.delete("child");
    await writeFile(join(dir, "late.txt"), "late");
    expect(
      await executeSessionDeletionWith(host, {
        ...params,
        revision: rootResult.preview.revision,
        operationId: "op-root",
      }),
    ).toMatchObject({ status: "blocked", reason: "changed" });
    expect(await store.getSession("root" as SessionId)).not.toBeNull();
    // 无产物根：预检与写锁内复检都跳过引用扫描，revision 一致，删除成功。
    expect(
      await executeSessionDeletionWith(host, {
        ...other,
        revision: otherResult.preview.revision,
        operationId: "op-other",
      }),
    ).toMatchObject({ status: "deleted", retainedArtifacts: 0 });
    expect(await store.getSession("other" as SessionId)).toBeNull();
  });
});
