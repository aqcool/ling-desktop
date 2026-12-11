import { createHash } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type {
  SessionManager,
  SessionEntry,
  SessionMessageEntry,
} from "@earendil-works/pi-coding-agent";
import {
  selectActiveConversationBranch,
  type MessageWithParts,
  type MessageId,
  type SessionId,
  type SessionInfo,
} from "@zcode/contracts";
import { getConversationMessageProjectionPolicy, isRemoteWorkspaceIdentity } from "@zcode/shared";
import { atomicWritePrivateTextFile, withFileLock } from "@zcode/shared/node";
import { z } from "zod";
import * as messages from "./repositories/messages.js";
import { getSession } from "./repositories/sessions.js";
import { saveSessionEntry } from "./repositories/session-entries.js";

const binding = "pi/history-v1";
const projection = "zcode.message.v1";
const stateSchema = z.object({
  staged: z.record(z.string(), z.literal(1)).optional(),
  api: z.string(),
  digest: z.string().optional(),
  pending: z.string().optional(),
  parent: z.string().optional(),
  sources: z.record(z.string(), z.string()).optional(),
  identity: z.string(),
});
type State = z.infer<typeof stateSchema>;
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const identity = (session: SessionInfo) => session.workspaceID?.trim() || session.directory;
const lines = (entries: unknown[]) => entries.map((e) => JSON.stringify(e)).join("\n") + "\n";
type Metadata = {
  record: MessageWithParts;
  fingerprint: string;
  native?: string;
  embeddedProjection?: true;
  results: string[];
};
function isRecord(
  entry: SessionEntry,
): entry is Extract<SessionEntry, { type: "custom" }> & { data: Metadata } {
  return entry.type === "custom" && entry.customType === projection;
}

// 正文只放在 Pi 原生块里，custom 保留 V4 锚点、附件、工具状态和桌面特有的时间线。
type NativeMessage = SessionMessageEntry["message"];
type Assistant = Extract<NativeMessage, { role: "assistant" }>;
function append(
  manager: SessionManager,
  source: MessageWithParts,
  api: string,
  live: NativeMessage[],
  beforeAssistant: Map<NativeMessage, ExtensionEntry[]>,
  compactions: Extract<SessionEntry, { type: "compaction" }>[],
  byDesktopId: ReadonlyMap<string, SessionMessageEntry>,
  keptIds: Map<string, string>,
  hasNativeRun: boolean,
) {
  const record = structuredClone(source);
  const { info, parts } = record;
  const data: Metadata = { record, fingerprint: hash(JSON.stringify(source)), results: [] };
  const policy = getConversationMessageProjectionPolicy(source);
  const timestamp = info.time.created;
  const text = (part: { text: string }) => {
    const value = part.text;
    part.text = "";
    return value;
  };
  const boundary = parts.find((p) => p.type === "compaction")?.compactBoundary;
  if (info.role === "user" && info.semantics?.kind === "compact_summary" && boundary) {
    const summary = info.summary?.body;
    if (!summary?.trim()) throw new Error("Missing Pi compaction summary");
    const segment = boundary.preservedSegment;
    let firstKept: string | undefined;
    if (segment) {
      const path = manager.getBranch().filter(isRecord);
      const start = path.findIndex((e) => e.data.record.info.id === segment.headMessageId);
      const end = path.findIndex((e) => e.data.record.info.id === segment.tailMessageId);
      if (start < 0 || end < start) throw new Error("Invalid Pi compaction boundary");
      firstKept = path.slice(start, end + 1).find((e) => e.data.native)?.data.native;
    }
    const native = compactions.find((entry) => entry.summary === summary);
    if (native) compactions.splice(compactions.indexOf(native), 1);
    const nativeBoundary = native?.firstKeptEntryId;
    const retained = nativeBoundary
      ? (keptIds.get(nativeBoundary) ??
        (manager.getEntry(nativeBoundary) ? nativeBoundary : undefined))
      : undefined;
    manager.appendCompaction(
      summary,
      retained ?? firstKept ?? null,
      boundary.preCompactTokenCount,
      native?.details,
      native?.fromHook,
      native?.usage,
    );
  } else if (info.role === "user" && info.source === "fork") {
    const content = parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n");
    if (content) manager.appendCustomMessageEntry("zcode.fork", content, false);
  } else if (
    info.role === "user" &&
    (policy === "realUserInput" || info.source === "shared_context")
  ) {
    const content = parts.flatMap((p) =>
      p.type === "text" && !p.ignored ? [{ type: "text" as const, text: text(p) }] : [],
    );
    const entry = byDesktopId.get(info.id);
    const submitted =
      entry?.message.role === "user"
        ? entry.message
        : live.find((message) => message.role === "user");
    if (submitted) {
      const index = live.indexOf(submitted);
      if (index >= 0) live.splice(index, 1);
      data.native = manager.appendMessage(submitted);
      if (entry) keptIds.set(entry.id, data.native);
      // Pi 可展开 Skill 或改写输入。桌面回放仍用用户实际提交的内容。
      return void manager.appendCustomEntry(projection, {
        ...data,
        record: source,
        embeddedProjection: true,
      });
    }
    if (hasNativeRun) {
      // 扩展本地命令会产生桌面输入行，Pi 没有接收 user message。
      return void manager.appendCustomEntry(projection, {
        ...data,
        record: source,
        native: undefined,
      });
    }
    for (const part of parts)
      if (part.type === "file") content.push({ type: "text", text: part.filename ?? part.mime });
    data.native = manager.appendMessage({ role: "user", timestamp, content });
  } else if (
    info.role === "assistant" &&
    (policy === "visibleAssistant" || info.semantics?.kind === "assistant_response")
  ) {
    const { input, output, cache, total } = info.tokens;
    const content: Assistant["content"] = [];
    for (const p of parts) {
      if (p.type === "text") content.push({ type: "text", text: text(p) });
      if (p.type === "reasoning") content.push({ type: "thinking", thinking: text(p) });
      if (p.type === "tool") {
        content.push({
          type: "toolCall",
          id: p.callID,
          name: p.tool,
          arguments: z.record(z.string(), z.json()).parse(p.state.input),
        });
        p.state.input = {};
      }
    }
    const cost = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: info.cost };
    const entry = byDesktopId.get(info.id);
    const actual =
      entry?.message.role === "assistant"
        ? entry.message
        : live.find(
            (m): m is Assistant =>
              m.role === "assistant" &&
              m.content.length === content.length &&
              m.content.every((block, i) => {
                const part = content[i];
                if (block.type === "text") return part?.type === "text" && part.text === block.text;
                if (block.type === "thinking")
                  return part?.type === "thinking" && part.thinking === block.thinking;
                return (
                  part?.type === "toolCall" &&
                  part.id === block.id &&
                  part.name === block.name &&
                  JSON.stringify(block.arguments) === JSON.stringify(part.arguments)
                );
              }),
          );
    if (actual) {
      const index = live.indexOf(actual);
      if (index >= 0) live.splice(index, 1);
      for (const entry of beforeAssistant.get(actual) ?? []) appendExtension(manager, entry);
      beforeAssistant.delete(actual);
    }
    data.native = manager.appendMessage(
      actual ?? {
        role: "assistant",
        timestamp,
        api,
        model: info.modelId ?? "unknown",
        provider: "desktop-" + (info.providerId ?? "unknown"),
        content,
        usage: {
          input,
          output,
          cacheRead: cache.read,
          cacheWrite: cache.write,
          totalTokens: total ?? input + output + cache.read + cache.write,
          cost,
        },
        stopReason: info.error
          ? "error"
          : content.some((p) => p.type === "toolCall")
            ? "toolUse"
            : "stop",
      },
    );
    if (entry) keptIds.set(entry.id, data.native);
    for (const p of parts) {
      if (p.type !== "tool" || (p.state.status !== "completed" && p.state.status !== "error"))
        continue;
      const output = p.state.status === "completed" ? p.state.output : p.state.error;
      if (p.state.status === "completed") p.state.output = "";
      else p.state.error = "";
      const actualResult = live.find(
        (m): m is Extract<NativeMessage, { role: "toolResult" }> =>
          m.role === "toolResult" &&
          m.toolCallId === p.callID &&
          m.content[0]?.type === "text" &&
          m.content[0].text === output,
      );
      data.results.push(
        manager.appendMessage(
          actualResult ?? {
            role: "toolResult",
            timestamp: p.state.time.end,
            toolCallId: p.callID,
            toolName: p.tool,
            isError: p.state.status === "error",
            content: [{ type: "text", text: output }],
          },
        ),
      );
    }
  }
  if (byDesktopId.has(info.id) && info.role === "assistant") {
    manager.appendCustomEntry(projection, { ...data, record: source, embeddedProjection: true });
    return;
  }
  manager.appendCustomEntry(projection, data);
}

function decode(manager: SessionManager, data: Metadata) {
  const record = structuredClone(data.record);
  if (!data.native) return record;
  if (data.embeddedProjection) return record;
  const entry = manager.getEntry(data.native);
  if (
    entry?.type !== "message" ||
    entry.message.role !== record.info.role ||
    !Array.isArray(entry.message.content)
  )
    throw new Error("Invalid Pi message");
  const blocks = entry.message.content;
  let i = 0,
    resultIndex = 0;
  for (const p of record.parts) {
    if (p.type === "text" && !(record.info.role === "user" && p.ignored)) {
      const block = blocks[i++];
      if (block?.type !== "text") throw new Error("Invalid Pi text");
      p.text = block.text;
    } else if (record.info.role === "assistant" && p.type === "reasoning") {
      const block = blocks[i++];
      if (block?.type !== "thinking") throw new Error("Invalid Pi reasoning");
      p.text = block.thinking;
    } else if (record.info.role === "assistant" && p.type === "tool") {
      const block = blocks[i++];
      if (block?.type !== "toolCall" || block.id !== p.callID)
        throw new Error("Invalid Pi tool call");
      p.state.input = block.arguments;
      if (p.state.status !== "completed" && p.state.status !== "error") continue;
      const result = manager.getEntry(data.results[resultIndex++]!);
      if (
        result?.type !== "message" ||
        result.message.role !== "toolResult" ||
        result.message.toolCallId !== p.callID ||
        result.message.content[0]?.type !== "text"
      )
        throw new Error("Invalid Pi tool result");
      if (p.state.status === "completed") p.state.output = result.message.content[0].text;
      else p.state.error = result.message.content[0].text;
    }
  }
  return record;
}

type ExtensionEntry = Extract<SessionEntry, { type: "custom" | "custom_message" }>;

function isExtension(entry: SessionEntry): entry is ExtensionEntry {
  return (
    (entry.type === "custom" || entry.type === "custom_message") &&
    !entry.customType.startsWith("zcode.")
  );
}

function appendExtension(manager: SessionManager, entry: ExtensionEntry) {
  if (entry.customType.startsWith("zcode.")) throw new Error("Reserved Pi extension entry");
  if (entry.type === "custom_message")
    manager.appendCustomMessageEntry(entry.customType, entry.content, entry.display, entry.details);
  else manager.appendCustomEntry(entry.customType, entry.data);
}

// 扩展状态紧跟所属消息投影，回退时必须一起选中，且不能越过下一条原生消息。
function extensionTails(manager: SessionManager) {
  const tails = new Map<string, ExtensionEntry[]>();
  const owners = new Map<string, string>();
  for (const entry of manager.getEntries()) {
    if (!entry.parentId || !isExtension(entry)) continue;
    const owner = owners.get(entry.parentId) ?? entry.parentId;
    owners.set(entry.id, owner);
    const tail = tails.get(owner) ?? [];
    tail.push(entry);
    tails.set(owner, tail);
  }
  return tails;
}

// 回退后再次选择旧路径时复用原始签名、工具结果和压缩锚点。仅沿匹配的祖先向下查找。
function selectPath(manager: SessionManager, active: MessageWithParts[]) {
  const fingerprints = active.map((m) => hash(JSON.stringify(m)));
  const path = manager.getBranch();
  const previous = path.filter(isRecord);
  let count = 0;
  while (count < active.length && previous[count]?.data.fingerprint === fingerprints[count])
    count++;
  let leaf = previous[count - 1]?.id;
  if (count < active.length && manager.getEntries().length > path.length) {
    const stack = manager.getTree().map((node) => ({ node, depth: 0 }));
    while (stack.length) {
      const { node, depth } = stack.pop()!;
      let next = depth;
      if (isRecord(node.entry)) {
        if (node.entry.data.fingerprint !== fingerprints[depth]) continue;
        if (++next > count) {
          count = next;
          leaf = node.entry.id;
        }
      }
      if (next < active.length)
        for (const child of node.children) stack.push({ node: child, depth: next });
    }
  }
  if (leaf !== previous.at(-1)?.id) {
    if (leaf) manager.branch(extensionTails(manager).get(leaf)?.at(-1)?.id ?? leaf);
    else manager.resetLeaf();
    // Pi 重开时默认选取最后一行，纯切换也需要持久化新叶子。
    if (count === active.length) manager.appendCustomEntry("zcode.branch", manager.getSessionId());
  }
  return count;
}

export class PiHistory {
  private readonly verified = new Map<SessionId, string>();
  constructor(
    private db: DatabaseSync,
    private dbPath: string,
  ) {}
  // SQLite 兼容写入可发生在两个 Pi 轮次之间。冷恢复不能用旧快照覆盖未提交的修改或撤销。
  stage(id: SessionId, messageID: MessageId) {
    this.db
      .prepare(
        "update session_entry set data=json_patch(data,json_object('staged',json_object(?,1))) where id=? and session_id=? and type=?",
      )
      .run(messageID, binding + ":" + id, id, binding);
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
  fork(child: SessionInfo, sources?: Record<string, string>) {
    const parent = child.parentID && this.state(child.parentID);
    if (parent)
      this.set(child.id, {
        parent: child.parentID,
        sources,
        api: parent.api,
        identity: identity(child),
      });
  }
  private async open(session: SessionInfo, state: State) {
    const { SessionManager, parseSessionEntries } = await import("@earendil-works/pi-coding-agent");
    if (state.identity !== identity(session) || isRemoteWorkspaceIdentity(state.identity))
      throw new Error("Pi workspace mismatch");
    const path = this.path(session.id);
    let raw: string;
    try {
      raw = await readFile(path, "utf8");
    } catch (error) {
      if (state.digest || !(error instanceof Error && "code" in error && error.code === "ENOENT"))
        throw new Error("Pi session unavailable", { cause: error });
      const manager = SessionManager.inMemory(session.directory, {
        id: session.id,
        parentSession: state.parent ? this.path(state.parent) : undefined,
      });
      manager.appendSessionInfo(session.title);
      return manager;
    }
    const digest = hash(raw);
    if (digest !== state.digest && digest !== state.pending)
      throw new Error("Pi session changed or damaged");
    const entries = parseSessionEntries(raw);
    const header = entries[0];
    if (header?.type !== "session" || header.id !== session.id || header.cwd !== session.directory)
      throw new Error("Pi session identity mismatch");
    return SessionManager.inMemory(session.directory, undefined, entries);
  }
  async restore(id: SessionId) {
    const state = this.state(id);
    if (!state || (!state.pending && state.digest && this.verified.get(id) === state.digest))
      return;
    if (!state.digest || state.pending) {
      await this.publish(id);
      return;
    }
    const session = getSession(this.db, id);
    if (!session || session.time.deleted !== undefined) return;
    const manager = await this.open(session, state);
    const branch = manager.getBranch().filter(isRecord);
    // 回退游标可能指向非活动分支。只恢复叶子会丢失 cut 位置，下一轮输入将被误判为旧消息。
    const records = session.revert?.branchCutAfterMessageID
      ? [
          ...new Map(
            [...manager.getEntries().filter(isRecord), ...branch].map((e) => [
              e.data.record.info.id,
              e,
            ]),
          ).values(),
        ]
      : branch;
    // 在事务内重查暂存标记，避免慢读取把另一进程刚写入的增量覆盖。修复投影不改变活动时间。
    this.db.exec("begin immediate");
    try {
      const latest = this.state(id);
      if (latest?.digest !== state.digest || latest.pending) throw new Error("Stale Pi session");
      const current = messages.messages(this.db, { sessionID: id });
      const existing = new Map(current.map((m) => [m.info.id, m]));
      const restored = new Set<MessageId>();
      for (const { data } of records) {
        const messageID = data.record.info.id;
        const row = existing.get(messageID);
        if (latest.staged?.[messageID] || (row && hash(JSON.stringify(row)) === data.fingerprint))
          continue;
        const record = decode(manager, data);
        if (
          record.info.sessionID !== id ||
          record.parts.some((p) => p.sessionID !== id || p.messageID !== messageID)
        )
          throw new Error("Invalid Pi projection owner");
        if (!row && this.db.prepare("select 1 from message where id=?").get(messageID))
          throw new Error("Pi message conflict");
        messages.saveMessage(this.db, record.info, undefined, false);
        if (!row) restored.add(messageID);
        const partIds = new Set(record.parts.map((p) => p.id));
        for (const part of row?.parts ?? [])
          if (!partIds.has(part.id))
            this.db
              .prepare("delete from part where session_id=? and message_id=? and id=?")
              .run(id, messageID, part.id);
        for (const [position, part] of record.parts.entries()) {
          if (
            this.db
              .prepare("select 1 from part where id=? and (session_id!=? or message_id!=?)")
              .get(part.id, id, messageID)
          )
            throw new Error("Pi part conflict");
          messages.savePart(this.db, part, undefined, false);
          this.db.prepare("update part set sequence=? where id=?").run(position, part.id);
        }
      }
      if (restored.size) {
        // 不能把补回的中间消息排到末尾。保留未发布尾部及 rewind 留下的旧分支。
        const order = current.map((m) => m.info.id);
        let offset = 0;
        for (const { data } of records) {
          const mid = data.record.info.id;
          if (restored.has(mid)) order.splice(offset++, 0, mid);
          else {
            const at = order.indexOf(mid, offset);
            if (at !== -1) offset = at + 1;
          }
        }
        const update = this.db.prepare("update message set sequence=? where session_id=? and id=?");
        order.forEach((mid, i) => update.run(i, id, mid));
      }
      this.db.exec("commit");
      this.verified.set(id, state.digest);
    } catch (error) {
      this.db.exec("rollback");
      throw error;
    }
  }
  private async forkSource(session: SessionInfo, state: State) {
    if (!state.sources || !session.parentID || state.parent !== session.parentID) return;
    const parent = getSession(this.db, session.parentID);
    const binding = this.state(session.parentID);
    if (!parent || !binding) throw new Error("Pi fork source unavailable");
    return this.open(parent, binding);
  }
  async publish(id: SessionId, api?: string, before?: MessageId, nativeEntries?: string) {
    if (this.dbPath === ":memory:" || (!api && !this.state(id))) return;
    const file = this.path(id);
    return withFileLock(file, async () => {
      const session = getSession(this.db, id);
      if (!session || session.time.deleted !== undefined)
        throw new Error("Pi session no longer active");
      const state = this.state(id) ?? { api: api!, identity: identity(session) };
      const manager = await this.open(session, state);
      if (api) state.api = api;
      const active = selectActiveConversationBranch(messages.messages(this.db, { sessionID: id }), {
        branchCutAfterMessageId: session.revert?.branchCutAfterMessageID,
        rewindCreatedMessageId: session.revert?.createdMessageID,
        rewindKeptMessageIds: session.revert?.keptMessageIDs,
        rewindTargetMessageId: session.revert?.targetMessageID,
      });
      // 准入先提交桌面输入。当前行由 Pi prompt 执行时生成，载入历史不能先合成它。
      const inputIndex = before ? active.findIndex((record) => record.info.id === before) : -1;
      if (before && inputIndex < 0) throw new Error("Pi input boundary missing");
      if (inputIndex >= 0) active.splice(inputIndex);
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
        if (entry.type !== "custom" || entry.customType !== "zcode.desktop-reference") continue;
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
        if (entry.type === "custom" && entry.customType !== "zcode.desktop-reference")
          appendExtension(manager, entry);
      const raw = lines([manager.getHeader(), ...manager.getEntries()]);
      const digest = hash(raw);
      if (digest !== state.digest || state.pending) {
        // 发布期间的新写入保留到下一轮，不能被本轮确认清掉。
        this.set(id, { ...state, staged: undefined, pending: digest });
        await atomicWritePrivateTextFile(file, raw);
        const current = this.state(id);
        if (current?.pending !== digest) throw new Error("Stale Pi session commit");
        this.set(id, { ...current, digest, pending: undefined, sources: undefined });
      }
      this.verified.set(id, digest);
      if (api) return lines([manager.getHeader(), ...manager.getBranch()]);
    });
  }
  async purge(ids: SessionId[]) {
    for (const id of ids)
      if (this.state(id)) {
        const file = this.path(id);
        await withFileLock(file, () => rm(file, { force: true }));
        this.verified.delete(id);
      }
  }
}
