import {
  append,
  orderAssistantBlockParts,
  appendExtension,
  decode,
  extensionTails,
  hash,
  isRecord,
  selectPath,
  type ExtensionEntry,
  type NativeMessage,
} from "./pi-projection.js";
import { PiFiles, collectRecall, detachRecall, type Recall } from "./pi-storage.js";
import { resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { SessionManager, SessionMessageEntry } from "@earendil-works/pi-coding-agent";
import {
  selectActiveConversationBranch,
  type MessageWithParts,
  type InputHistoryEntry,
  type MessageId,
  type PiHistoryTurn,
  type SessionId,
  type SessionInfo,
  type UpdateSessionInput,
  type CreateSessionInput,
} from "@ling/contracts";
import { z } from "zod";
import { getSession, touchSession } from "./repositories/sessions.js";
import { saveSessionEntry } from "./repositories/session-entries.js";

const binding = "pi/history-v1";
// 最后一条 Pi custom 记录仅保存桌面顺序、分支引用及尚无原生锚点的增量。
// 它不进入模型上下文，发布后增量由原生条目引用替代。
const manifest = "ling.desktop-index.v1";
type Snapshot = {
  identity: string;
  api: string;
  recall?: Recall;
  rows: (string | MessageWithParts)[];
};
const stateSchema = z.object({
  artifacts: z.array(z.string()).optional(),
  api: z.string(),
  digest: z.string().optional(),
  pending: z.string().optional(),
  parent: z.string().optional(),
  sources: z.record(z.string(), z.string()).optional(),
  identity: z.string(),
});
type State = z.infer<typeof stateSchema>;
const identity = (session: Pick<SessionInfo, "workspaceID" | "directory">) =>
  session.workspaceID?.trim() || session.directory;
function fileDirectory(session: SessionInfo, state: State) {
  if (state.identity !== identity(session)) throw new Error("Pi workspace mismatch");
  return session.directory;
}
interface PublishOptions {
  api?: string;
  before?: MessageId;
  nativeEntries?: string;
  expectedBranch?: string;
  turn?: PiHistoryTurn;
  change?: { revert: UpdateSessionInput["revert"]; commit: () => void };
}
const lines = (entries: unknown[]) => entries.map((e) => JSON.stringify(e)).join("\n") + "\n";
function serialize(
  manager: SessionManager,
  state: State,
  rows: MessageWithParts[],
  recall?: Recall,
  prefix?: string,
) {
  const entries = manager.getEntries();
  const references = new Map<string, string>();
  for (const entry of entries)
    if (isRecord(entry)) references.set(entry.data.fingerprint, entry.id);
  const snapshot: Snapshot = {
    identity: state.identity,
    api: state.api,
    recall,
    rows: rows.map((row) => references.get(hash(JSON.stringify(row))) ?? row),
  };
  const footer = {
    type: "custom",
    id: "ling-desktop-index",
    parentId: manager.getLeafId(),
    timestamp: manager.getHeader()!.timestamp,
    customType: manifest,
    data: snapshot,
  };
  const raw = (prefix ?? lines([manager.getHeader(), ...entries])) + lines([footer]);
  return { raw, digest: hash(raw), prefixLength: prefix?.length };
}

export class PiHistory {
  private readonly files: PiFiles;
  private readonly snapshots = new WeakMap<SessionManager, Snapshot & { prefix: string }>();
  constructor(
    private db: DatabaseSync,
    private dbPath: string,
  ) {
    this.files = new PiFiles(dbPath === ":memory:");
  }
  private path(id: string) {
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error("Invalid Pi session ID");
    return resolve(this.dbPath + ".pi-sessions", id + ".jsonl");
  }
  private state(id: SessionId) {
    const row = this.db
      .prepare("select data from session_entry where id=? and session_id=? and type=?")
      .get(binding + ":" + id, id, binding);
    return row ? stateSchema.parse(JSON.parse(String(row.data))) : undefined;
  }
  private set(id: SessionId, state: State) {
    const now = Date.now();
    saveSessionEntry(this.db, {
      sessionID: id,
      id: binding + ":" + id,
      type: binding,
      data: state,
      touchSession: false,
      time: { created: now, updated: now },
    });
  }
  // 新分支的文件与命令事实一起确认。重复的命令不能覆盖已存在的子树。
  async seed(
    child: CreateSessionInput,
    rows: MessageWithParts[],
    sources: Record<string, string> | undefined,
    commit: (attach: () => void) => SessionInfo,
  ) {
    const file = this.path(child.id);
    const result = await this.files.lock(file, async () => {
      if (getSession(this.db, child.id))
        return commit(() => {
          throw new Error("Fork session already exists");
        });
      const parent = child.parentID ? this.state(child.parentID) : undefined;
      const state: State = {
        identity: identity(child),
        api: parent?.api ?? "openai-completions",
        parent: child.parentID,
        sources: parent ? sources : undefined,
      };
      const { SessionManager } = await import("@earendil-works/pi-coding-agent");
      const manager = SessionManager.inMemory(child.directory, {
        id: child.id,
        parentSession: parent && child.parentID ? this.path(child.parentID) : undefined,
      });
      const candidate = serialize(manager, state, rows);
      // 子会话还没有目录行，候选文件在 SQL 成功前不能成为可读的分支。
      return this.files.commit(file, candidate, (digest, artifacts) => {
        let attached = false;
        const value = commit(() => {
          this.set(child.id, { ...state, pending: digest, artifacts });
          attached = true;
        });
        return { value, attached };
      });
    });
    if (this.state(result.id)?.pending) await this.publish(result.id);
    return result;
  }
  private async open(session: SessionInfo, state: State) {
    const { SessionManager, parseSessionEntries } = await import("@earendil-works/pi-coding-agent");
    const directory = fileDirectory(session, state);
    const path = this.path(session.id);
    const raw = await this.files.read(path, state.digest, state.pending);
    if (raw === undefined) {
      if (state.digest || state.pending) throw new Error("Pi session unavailable");
      return SessionManager.inMemory(directory, {
        id: session.id,
        parentSession: state.parent ? this.path(state.parent) : undefined,
      });
    }
    const digest = hash(raw);
    if (digest !== state.digest && digest !== state.pending)
      throw new Error("Pi session changed or damaged");
    const entries = parseSessionEntries(raw);
    const last = entries.at(-1);
    if (last?.type !== "custom" || last.customType !== manifest)
      throw new Error("Missing Pi session index");
    const snapshot = last.data as Snapshot;
    if (snapshot.identity !== state.identity || !Array.isArray(snapshot.rows))
      throw new Error("Invalid Pi session index");
    entries.pop();
    const header = entries[0];
    if (header?.type !== "session" || header.id !== session.id || header.cwd !== directory)
      throw new Error("Pi session identity mismatch");
    const manager = SessionManager.inMemory(directory, undefined, entries);
    // 原生分支只在 publish 中改变。增量写入直接复用末行索引之前的原始字节。
    const prefix = raw.slice(0, raw.lastIndexOf("\n", raw.length - 2) + 1);
    this.snapshots.set(manager, { ...snapshot, prefix });
    return manager;
  }
  private rows(manager: SessionManager, id: SessionId): MessageWithParts[] {
    const snapshot = this.snapshots.get(manager);
    if (snapshot) {
      const rows = snapshot.rows.map((ref) => {
        const entry = typeof ref === "string" ? manager.getEntry(ref) : undefined;
        const row =
          typeof ref === "string"
            ? entry && isRecord(entry)
              ? decode(manager, entry.data)
              : undefined
            : ref;
        if (
          !row ||
          row.info.sessionID !== id ||
          row.parts.some((p) => p.sessionID !== id || p.messageID !== row.info.id)
        )
          throw new Error("Invalid Pi projection owner");
        return row;
      });
      return rows;
    }
    return [];
  }

  private async persist(
    id: SessionId,
    state: State,
    manager: SessionManager,
    rows: MessageWithParts[],
    changed?: ReadonlySet<MessageId>,
    commit?: () => void,
    added?: InputHistoryEntry,
  ) {
    const previous = this.snapshots.get(manager);
    const recall = collectRecall(this.db, id, rows, previous?.recall, added);
    const candidate = serialize(
      manager,
      state,
      rows,
      recall,
      changed ? previous?.prefix : undefined,
    );
    if (!commit && !state.pending && candidate.digest === state.digest) return;
    await this.files.commit(this.path(id), candidate, (digest, artifacts) => {
      // 事务内不让出连接。账本和文件摘要要么全部确认，要么全部保留。
      this.db.exec("begin immediate");
      try {
        const latest = this.state(id);
        if (latest?.digest !== state.digest || latest?.pending !== state.pending)
          throw new Error("Stale Pi session commit");
        const current = getSession(this.db, id);
        if (!current || fileDirectory(current, state) !== manager.getHeader()?.cwd)
          throw new Error("Pi workspace mismatch");
        commit?.();
        this.set(id, {
          identity: state.identity,
          api: state.api,
          parent: state.parent,
          digest,
          artifacts,
        });
        if (changed?.size) touchSession(this.db, id, Date.now());
        this.db.exec("commit");
        return { value: undefined, attached: true };
      } catch (error) {
        this.db.exec("rollback");
        throw error;
      }
    });
  }

  async recall(id: SessionId, inputId: string) {
    return this.files.lock(this.path(id), async () => {
      const session = getSession(this.db, id);
      const state = this.state(id);
      if (!session || !state) return null;
      const manager = await this.open(session, state);
      const item = this.snapshots.get(manager)?.recall?.[inputId];
      if (!item) return null;
      if ("text" in item) return item;
      const row = this.rows(manager, id).find((row) => row.info.id === item.messageId);
      const part = row?.parts.find((p) => p.id === item.partId);
      return part?.type === "text"
        ? { text: part.text.trim(), attachments: item.attachments }
        : null;
    });
  }

  // 分叉的命令事实可能已确认但原生树尚未发布。首次访问先复制父树，保留来源映射。
  private async resumeFork(id: SessionId, state: State | undefined) {
    if (state?.pending && !state.digest) await this.publish(id);
  }

  async read(id: SessionId): Promise<MessageWithParts[]> {
    const binding = this.state(id);
    if (!binding) return [];
    await this.resumeFork(id, binding);
    return this.files.lock(this.path(id), async () => {
      const session = getSession(this.db, id);
      if (!session) return [];
      const state = this.state(id);
      if (!state) return [];
      const manager = await this.open(session, state);
      const rows = this.rows(manager, id);
      return rows;
    });
  }

  async mutate(
    id: SessionId,
    changed: ReadonlySet<MessageId>,
    update: (rows: MessageWithParts[]) => void | false | (() => void),
    added?: InputHistoryEntry,
  ) {
    const session = getSession(this.db, id);
    if (!session) throw new Error("Pi session unavailable");
    if (session.time.deleted !== undefined) throw new Error("Pi session no longer active");
    await this.resumeFork(id, this.state(id));
    return this.files.lock(this.path(id), async () => {
      const state: State = this.state(id) ?? {
        identity: identity(session),
        api: "openai-completions",
      };
      const manager = await this.open(session, state);
      const rows = this.rows(manager, id);
      detachRecall(this.snapshots.get(manager)?.recall, rows, changed);
      const commit = update(rows);
      if (commit === false) return;
      for (const row of rows)
        if (changed.has(row.info.id)) row.parts = orderAssistantBlockParts(row.info, row.parts);
      await this.persist(id, state, manager, rows, changed, commit || undefined, added);
    });
  }

  private async forkSource(session: SessionInfo, state: State) {
    if (!state.sources || !session.parentID || state.parent !== session.parentID) return;
    const parent = getSession(this.db, session.parentID);
    if (!parent || parent.id === session.id) throw new Error("Pi fork source unavailable");
    // 恢复也会完成上次提交的换名，因此读父树同样必须持有它的锁。
    return this.files.lock(this.path(parent.id), async () => {
      const binding = this.state(parent.id);
      if (!binding) throw new Error("Pi fork source unavailable");
      return this.open(parent, binding);
    });
  }
  async publish(id: SessionId, options: PublishOptions = {}) {
    const { api, before, nativeEntries, expectedBranch, turn, change } = options;
    if (!api && !this.state(id)) {
      if (change) change.commit();
      // 删除会话后到达的提交不能被当成已持久化，退出回调仍可安全忽略。
      if (turn && expectedBranch) throw new Error("Pi session no longer active");
      return;
    }
    const file = this.path(id);
    return this.files.lock(file, async () => {
      const session = getSession(this.db, id);
      if (!session || session.time.deleted !== undefined)
        throw new Error("Pi session no longer active");
      const state: State = this.state(id) ?? {
        api: api ?? "openai-completions",
        identity: identity(session),
      };
      const manager = await this.open(session, state);
      if (api) state.api = api;
      const rows = this.rows(manager, id);
      const revert = change ? change.revert : session.revert;
      const active = selectActiveConversationBranch(rows, {
        branchCutAfterMessageId: revert?.branchCutAfterMessageID,
        rewindCreatedMessageId: revert?.createdMessageID,
        rewindKeptMessageIds: revert?.keptMessageIDs,
        rewindTargetMessageId: revert?.targetMessageID,
      });
      // 准入先提交桌面输入。当前行由 Pi prompt 执行时生成，载入历史不能先合成它。
      const inputIndex = before ? active.findIndex((record) => record.info.id === before) : -1;
      if (before && inputIndex < 0) throw new Error("Pi input boundary missing");
      if (inputIndex >= 0) active.splice(inputIndex);
      if (expectedBranch) {
        // 回合执行中允许追加投影，不能把迟到的 SDK 结果写到已切换的分支。
        // 退出钩子没有新输入，必须连投影尾部也完全匹配。
        const branch = manager.getBranch();
        const records = branch.filter(isRecord);
        // 手动压缩会追加摘要行，仍需逐条校验压缩前的历史。
        const boundary = !turn
          ? active.length
          : "compact" in turn
            ? Math.min(active.length, records.length)
            : active.findIndex((row) => row.info.id === turn.inputId);
        if (
          hash(lines([manager.getHeader(), ...branch])) !== expectedBranch ||
          records.length !== boundary ||
          records.some((entry, i) => entry.data.fingerprint !== hash(JSON.stringify(active[i])))
        ) {
          if (turn) throw new Error("Stale Pi session commit");
          return;
        }
      }
      const n = selectPath(manager, active);
      const entries = nativeEntries
        ? (await import("@earendil-works/pi-coding-agent")).parseSessionEntries(nativeEntries)
        : [];
      const live = entries.flatMap((e) => (e.type === "message" ? [e.message] : []));
      const compactions = entries.filter((entry) => entry.type === "compaction");
      const byNativeId = new Map(
        entries.filter((entry) => entry.type === "message").map((entry) => [entry.id, entry]),
      );
      const byDesktopId = new Map<string, SessionMessageEntry>();
      for (const entry of entries) {
        if (entry.type !== "custom" || entry.customType !== "ling.desktop-reference") continue;
        const binding = z.object({ messageId: z.string(), nativeId: z.string() }).parse(entry.data);
        const native = byNativeId.get(binding.nativeId);
        if (native) byDesktopId.set(binding.messageId, native);
      }
      const keptIds = new Map<string, string>();
      // 每条扩展消息在下一条原生助手回复之前发布，冷恢复后不能把上下文移到回复之后。
      const beforeAssistant = new Map<NativeMessage, ExtensionEntry[]>();
      let pending: ExtensionEntry[] = [];
      for (const entry of entries) {
        if (entry.type === "custom_message") pending.push(entry);
        if (entry.type === "message" && entry.message.role === "assistant" && pending.length) {
          beforeAssistant.set(entry.message, pending);
          pending = [];
        }
      }
      if (n < active.length) {
        const source = (await this.forkSource(session, state)) ?? manager;
        const tails = extensionTails(source);
        const projections = new Map<string, string>(
          source
            .getEntries()
            .filter(isRecord)
            .map((e) => [e.data.record.info.id, e.id]),
        );
        for (const record of active.slice(n)) {
          const id = record.info.id;
          const original = projections.get(state.sources?.[id] ?? id);
          // 分叉复制父树原生消息，保留图片、模型签名和工具结果，再绑定子会话的桌面行 ID。
          const origin = source !== manager && original ? source.getEntry(original) : undefined;
          if (origin && isRecord(origin)) {
            const message = origin.data.native ? source.getEntry(origin.data.native) : undefined;
            if (message?.type === "message") byDesktopId.set(id, message);
            for (const resultId of origin.data.results) {
              const result = source.getEntry(resultId);
              if (result?.type === "message") live.push(result.message);
            }
            const boundary = origin.parentId ? source.getEntry(origin.parentId) : undefined;
            if (
              record.info.role === "user" &&
              record.info.semantics?.kind === "compact_summary" &&
              boundary?.type === "compaction"
            )
              compactions.push(boundary);
          }
          append(
            manager,
            record,
            state.api,
            live,
            beforeAssistant,
            compactions,
            byDesktopId,
            keptIds,
            nativeEntries !== undefined,
          );
          if (original)
            for (const entry of tails.get(original) ?? []) appendExtension(manager, entry);
        }
      }
      for (const batch of beforeAssistant.values())
        for (const entry of batch) appendExtension(manager, entry);
      for (const entry of pending) appendExtension(manager, entry);
      for (const entry of entries)
        if (entry.type === "custom" && entry.customType !== "ling.desktop-reference")
          appendExtension(manager, entry);
      await this.persist(id, state, manager, rows, undefined, change?.commit);
      if (api || nativeEntries !== undefined) {
        const branch = lines([manager.getHeader(), ...manager.getBranch()]);
        return api ? branch : hash(branch);
      }
    });
  }
  async purge(ids: SessionId[]) {
    for (const id of ids)
      if (this.state(id)) {
        const file = this.path(id);
        await this.files.purge(file);
      }
  }
}
