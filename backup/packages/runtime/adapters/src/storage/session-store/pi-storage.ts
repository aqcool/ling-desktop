import { appendFile, constants, copyFile, readFile, truncate, rename, rm } from "node:fs/promises";
import type { DatabaseSync } from "node:sqlite";
import type {
  InputHistoryAttachment,
  InputHistoryEntry,
  MessageWithParts,
  SessionId,
} from "@ling/contracts";
import { atomicWritePrivateTextFile, withFileLock } from "@ling/shared/node";
import { hash } from "./pi-projection.js";

export class PiFiles {
  private readonly memory?: Map<string, string>;
  private readonly queues = new Map<string, Promise<void>>();
  constructor(inMemory: boolean) {
    if (inMemory) this.memory = new Map();
  }

  async lock<T>(file: string, run: () => Promise<T>): Promise<T> {
    if (!this.memory) return withFileLock(file, run);
    const previous = this.queues.get(file);
    const { promise, resolve } = Promise.withResolvers<void>();
    this.queues.set(file, promise);
    await previous;
    try {
      return await run();
    } finally {
      resolve();
      if (this.queues.get(file) === promise) this.queues.delete(file);
    }
  }

  async purge(file: string) {
    await this.lock(file, async () => {
      if (this.memory) {
        this.memory.delete(file);
        return;
      }
      await rm(file + ".next", { force: true });
      await rm(file, { force: true });
    });
  }

  async commit<T>(
    file: string,
    { raw, digest, prefixLength }: { raw: string; digest: string; prefixLength?: number },
    confirm: (digest: string, artifacts: string[]) => { attached: boolean; value: T },
  ): Promise<T> {
    const candidate = file + ".next";
    const artifacts = [...new Set(raw.match(/ling-artifact:\/\/[^/"\\\s]+\/[^"\\\s/?#]+/g) ?? [])];
    if (this.memory) {
      const { attached, value } = confirm(digest, artifacts);
      if (attached) this.memory.set(file, raw);
      return value;
    }
    let committed = false;
    try {
      if (prefixLength) {
        // 保持候选文件与原文件隔离。支持写时复制的文件系统只需落盘新的索引尾部。
        await copyFile(file, candidate, constants.COPYFILE_FICLONE | constants.COPYFILE_EXCL);
        await truncate(candidate, Buffer.byteLength(raw.slice(0, prefixLength)));
        await appendFile(candidate, raw.slice(prefixLength), { flush: true });
      } else {
        await atomicWritePrivateTextFile(candidate, raw);
      }
      const { attached, value } = confirm(digest, artifacts);
      committed = attached;
      if (attached) await rename(candidate, file);
      return value;
    } finally {
      // 提交后若进程在换名前退出，候选是唯一已确认的版本，必须留给恢复路径。
      if (!committed) await rm(candidate, { force: true });
    }
  }

  async read(file: string, digest?: string, pending?: string) {
    if (this.memory) return this.memory.get(file);
    const candidate = file + ".next";
    if (digest || pending) {
      const next = await readIfPresent(candidate);
      if (next !== undefined) {
        const actual = hash(next);
        if (actual === digest || actual === pending) {
          await rename(candidate, file);
          return next;
        }
        await rm(candidate, { force: true });
      }
    }
    return readIfPresent(file);
  }
}

async function readIfPresent(path: string) {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

export type Recall = Record<
  string,
  { attachments?: InputHistoryAttachment[] } & (
    | { text: string }
    | { messageId: string; partId: string }
  )
>;

// 编辑或移除消息前解除旧引用，防止召回记录跟着被改写。
export function detachRecall(
  recall: Recall | undefined,
  rows: MessageWithParts[],
  changed: ReadonlySet<string>,
) {
  if (!recall || !changed.size) return;
  for (const [key, item] of Object.entries(recall)) {
    if ("text" in item || !changed.has(item.messageId)) continue;
    const row = rows.find((row) => row.info.id === item.messageId);
    const part = row?.parts.find((part) => part.id === item.partId);
    if (part?.type === "text")
      recall[key] = { text: part.text.trim(), attachments: item.attachments };
  }
}

// UI 按项目取最近输入。索引只保留排序和 ID，优先引用正式消息。命令展开时保留原始输入。
export function collectRecall(
  db: DatabaseSync,
  id: SessionId,
  rows: MessageWithParts[],
  previous?: Recall,
  added?: InputHistoryEntry,
) {
  const entries = db.prepare("select id from input_history where session_id=?").all(id);
  const recall: Recall = {};
  const parts = new Map<string, { messageId: string; partId: string }>();
  const byId = new Map<string, string>();
  if (entries.length || added) {
    for (const row of rows) {
      if (row.info.role !== "user") continue;
      for (const p of row.parts) {
        if (p.type !== "text") continue;
        parts.set(p.text.trim(), { messageId: row.info.id, partId: p.id });
        byId.set(p.id, p.text.trim());
      }
    }
  }
  for (const entry of entries) {
    const key = String(entry.id);
    const old = previous?.[key];
    if (!old) continue;
    const text = "text" in old ? old.text : byId.get(old.partId);
    if (text) recall[key] = { ...(parts.get(text) ?? { text }), attachments: old.attachments };
  }
  if (added)
    recall[added.id] = {
      ...(parts.get(added.text) ?? { text: added.text }),
      attachments: added.attachments,
    };
  return Object.keys(recall).length ? recall : undefined;
}
