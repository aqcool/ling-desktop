import { PiHistory } from "./pi-history.js";
import { DatabaseSync } from "node:sqlite";
import type {
  CreateSessionInput,
  MessageCommitBundle,
  ForkCommitBundle,
  ForkFromSourceInput,
  ForkChildSessionMetadata,
  MessageWithParts,
  SessionEntryInfo,
  SessionId,
  SessionInfo,
  SharedContextImportCommitBundle,
  SharedContextImportTransition,
} from "@ling/contracts";
import { cloneSessionTargetForFork } from "../session-target.js";
import type { ForkCommitFaultStage } from "./options.js";
import * as sessionEntryRepository from "./repositories/session-entries.js";
import * as sessionInputRepository from "./repositories/session-inputs.js";
import * as sessionRepository from "./repositories/sessions.js";

function forkChildSessionId(entry: SessionEntryInfo): SessionId | null {
  if (!entry.data || typeof entry.data !== "object" || Array.isArray(entry.data)) return null;
  const ack = (entry.data as Record<string, unknown>).ack;
  if (!ack || typeof ack !== "object" || Array.isArray(ack)) return null;
  const result = (ack as Record<string, unknown>).result;
  if (!result || typeof result !== "object" || Array.isArray(result)) return null;
  const sessionId = (result as Record<string, unknown>).sessionId;
  return typeof sessionId === "string" && sessionId.length > 0 ? (sessionId as SessionId) : null;
}

function assertForkBundleChildLocal(bundle: ForkCommitBundle): void {
  const childId = String(bundle.child.id);
  const commandResult = bundle.commandFact.ack.result as unknown;
  const result =
    commandResult && typeof commandResult === "object" && !Array.isArray(commandResult)
      ? (commandResult as Record<string, unknown>)
      : null;
  const sessionId = typeof result?.sessionId === "string" ? result.sessionId.trim() : "";
  const isForkResult =
    result?.type === "forkAssistant" ||
    result?.type === "createSelectionSideSession" ||
    (result?.type === "editUserQuery" && result.disposition === "fork");
  if (!isForkResult || !sessionId || sessionId !== childId) {
    // 缺失或非 fork 的 command result 会留下无法重放到 child 的幂等事实。
    throw new Error("Fork bundle command result is missing, invalid, or not child-local");
  }
  const messageIds = new Set(bundle.messages.map((message) => String(message.info.id)));
  if (messageIds.size !== bundle.messages.length) throw new Error("Duplicate fork message id");
  const partIds = new Set<string>();
  const assertMessage = (value: unknown, field: string) => {
    if (typeof value === "string" && !messageIds.has(value)) {
      throw new Error(`Fork bundle ${field} is not child-local: ${value}`);
    }
  };
  const targetIds = new Set<string>();
  if (bundle.goal) targetIds.add(bundle.goal.source.targetID);
  for (const message of bundle.messages) {
    if (String(message.info.sessionID) !== childId) {
      throw new Error("Fork bundle message session is not child-local");
    }
    if (message.info.role === "assistant" && !messageIds.has(String(message.info.parentID))) {
      throw new Error("Fork bundle assistant parent is not child-local");
    }
    const anchor = message.info.anchor;
    for (const id of anchor?.orderedMessageIds ?? []) {
      assertMessage(id, "anchor orderedMessageId");
    }
    assertMessage(anchor?.boundaryMessageId, "anchor boundaryMessageId");
    if (anchor?.goalBoundary?.kind === "snapshot") {
      if (String(anchor.goalBoundary.target.sessionID) !== childId) {
        throw new Error("Fork bundle anchor goal session is not child-local");
      }
      targetIds.add(anchor.goalBoundary.target.targetID);
    }
    for (const part of message.parts) {
      if (partIds.has(part.id)) throw new Error("Duplicate fork part id");
      partIds.add(part.id);
      if (
        String(part.sessionID) !== childId ||
        String(part.messageID) !== String(message.info.id)
      ) {
        throw new Error("Fork bundle part owner is not child-local");
      }
      if (part.type === "timeline") {
        assertMessage(part.anchorMessageId, "timeline anchorMessageId");
        if (part.timelineType === "context_compaction") {
          assertMessage(part.summaryMessageId, "timeline summaryMessageId");
        }
        if (part.timelineType === "goal_verification") targetIds.add(part.targetId);
      }
      if (part.type === "compaction") {
        assertMessage(part.tail_start_id, "compaction tail_start_id");
        assertMessage(part.summaryMessageId, "compaction summaryMessageId");
        const boundary = part.compactBoundary;
        assertMessage(boundary?.lastSummarizedMessageId, "compact lastSummarizedMessageId");
        for (const id of boundary?.summaryMessageIds ?? []) {
          assertMessage(id, "compact summaryMessageId");
        }
        for (const id of boundary?.attachmentMessageIds ?? []) {
          assertMessage(id, "compact attachmentMessageId");
        }
        for (const id of boundary?.hookResultMessageIds ?? []) {
          assertMessage(id, "compact hookResultMessageId");
        }
        assertMessage(boundary?.preservedSegment?.headMessageId, "compact preserved head");
        assertMessage(boundary?.preservedSegment?.anchorMessageId, "compact preserved anchor");
        assertMessage(boundary?.preservedSegment?.tailMessageId, "compact preserved tail");
        // metadata 是宽松字段，非数组时与读取方一样忽略。修复原因：字符串会被逐字符校验，
        // 数字会抛 TypeError，fork 因一条读取方本来不用的数据失败。
        const leadingIds = part.metadata?.compactLeadingMessageIds;
        for (const id of Array.isArray(leadingIds) ? leadingIds : []) {
          assertMessage(id, "compact leading announcement");
        }
      }
      if (part.type === "tool" && part.state.status === "completed") {
        for (const attachment of part.state.attachments ?? []) {
          if (
            String(attachment.sessionID) !== childId ||
            String(attachment.messageID) !== String(message.info.id)
          ) {
            throw new Error("Fork bundle tool attachment owner is not child-local");
          }
        }
      }
    }
  }
  if (bundle.goal && String(bundle.goal.source.sessionID) !== childId) {
    throw new Error("Fork bundle goal session is not child-local");
  }
  for (const entry of bundle.entries) {
    if (String(entry.sessionID) !== childId) {
      throw new Error("Fork bundle verifier entry session is not child-local");
    }
    const data =
      entry.data && typeof entry.data === "object" && !Array.isArray(entry.data)
        ? (entry.data as Record<string, unknown>)
        : {};
    const payload =
      data.payload && typeof data.payload === "object" && !Array.isArray(data.payload)
        ? (data.payload as Record<string, unknown>)
        : {};
    assertMessage(payload.anchorAssistantMessageId, "verifier assistant anchor");
    if (typeof payload.targetId === "string" && !targetIds.has(payload.targetId)) {
      throw new Error("Fork bundle verifier target is not child-local");
    }
  }
}

export class SessionTransactions {
  constructor(
    private readonly db: DatabaseSync,
    private readonly pi: PiHistory,
    private readonly throwBeforeWrite: () => void,
    private readonly forkCommitFaultAt?: ForkCommitFaultStage,
  ) {}
  private maybeThrowForkCommitFault(stage: ForkCommitFaultStage): void {
    if (this.forkCommitFaultAt === stage) {
      throw new Error(`injected fork commit fault: ${stage}`);
    }
  }

  async createForkedSessionWithMetadata(
    input: CreateSessionInput,
    metadata: ForkChildSessionMetadata,
  ): Promise<SessionInfo> {
    this.throwBeforeWrite();
    if (!input.parentID || String(input.parentID) !== metadata.parentSessionId) {
      throw new Error("Fork child metadata parent does not match session parentID");
    }
    const orderedMessageIds = metadata.forkTarget.orderedMessageIds;
    // compact 覆盖首轮 query 时，input 前稳定前缀合法为空；boundaryMessageId 仍记录
    // 被编辑 input，供幂等事实定位，但不会被复制进 child。
    const validBoundary =
      metadata.forkTarget.boundaryMessageId.trim().length > 0 &&
      (orderedMessageIds.length === 0 ||
        orderedMessageIds.at(-1) === metadata.forkTarget.boundaryMessageId);
    if (!metadata.sourceCommandId.trim() || !validBoundary) {
      throw new Error("Fork child metadata is invalid");
    }

    // command key 是 (parentSessionId, sourceCommandId)；session_entry.id 是全库主键，
    // 必须把 parent 纳入 id，避免两个 session 恰好复用 commandId 时互相覆盖事实。
    const entryId = `v4_command_fact:child:${metadata.parentSessionId}:${metadata.sourceCommandId}`;
    this.db.exec("begin immediate");
    try {
      const existing = sessionEntryRepository
        .sessionEntries(this.db, {
          sessionID: input.parentID,
          type: "v4/command_fact",
        })
        .find((entry) => entry.id === entryId);
      if (existing) {
        const childSessionId = forkChildSessionId(existing);
        if (!childSessionId) {
          throw new Error(`Fork child command fact is corrupt: ${entryId}`);
        }
        const child = sessionRepository.getSession(this.db, childSessionId);
        if (!child) {
          throw new Error(`Fork child session is missing: ${childSessionId}`);
        }
        this.db.exec("commit");
        return child;
      }

      const child = sessionRepository.createSession(this.db, input);
      const now = Date.now();
      sessionEntryRepository.saveSessionEntry(this.db, {
        id: entryId,
        sessionID: input.parentID,
        type: "v4/command_fact",
        time: { created: now, updated: now },
        data: {
          source: "child",
          ack: {
            commandId: metadata.sourceCommandId,
            status: "accepted",
            revisionAtDecision: 0,
            result: { type: "forkAssistant", sessionId: String(child.id) },
          },
          metadata,
        },
      });
      this.db.exec("commit");
      return child;
    } catch (error) {
      this.db.exec("rollback");
      throw error;
    }
  }

  async commitForkFromSource(input: ForkFromSourceInput): Promise<SessionInfo> {
    this.throwBeforeWrite();
    const piSource = await this.pi.read(input.sessionID);
    const session = sessionRepository.getSession(this.db, input.sessionID);
    if (!session) throw new Error("Pi fork parent unavailable");
    const bundle = input.build({ session, messages: structuredClone(piSource) });
    if (bundle && typeof (bundle as unknown as { then?: unknown }).then === "function")
      throw new Error("Fork source builder must be synchronous");
    const source = new Map<string, MessageWithParts>(piSource.map((row) => [row.info.id, row]));
    for (const { info, parts } of bundle.messages) {
      const mid = bundle.copySources?.messages[info.id];
      if (mid && !source.has(mid)) throw new Error("Invalid Pi fork message source");
      for (const part of parts) {
        const pid = bundle.copySources?.parts[part.id];
        if (pid && (!mid || !source.get(mid)?.parts.some((p) => p.id === pid)))
          throw new Error("Invalid Pi fork part source");
      }
    }
    if (bundle.child.parentID !== input.sessionID) throw new Error("Fork source parent mismatch");
    return this.commitForkBundle(bundle);
  }

  async commitForkBundle(bundle: ForkCommitBundle): Promise<SessionInfo> {
    return this.pi.seed(bundle.child, bundle.messages, bundle.copySources?.messages, (attach) => {
      this.db.exec("begin immediate");
      try {
        const child = this.writeForkBundle(bundle, attach);
        this.db.exec("commit");
        return child;
      } catch (error) {
        this.db.exec("rollback");
        throw error;
      }
    });
  }

  private writeForkBundle(bundle: ForkCommitBundle, attach: () => void): SessionInfo {
    const { child, commandFact, initialInput } = bundle;
    if (
      !child.parentID ||
      String(child.parentID) !== commandFact.parentSessionId ||
      (initialInput && String(initialInput.sessionID) !== String(child.id)) ||
      commandFact.ack.commandId !== commandFact.sourceCommandId
    ) {
      throw new Error("Fork commit bundle identity is invalid");
    }
    const entryId = `v4_command_fact:child:${commandFact.parentSessionId}:${commandFact.sourceCommandId}`;
    const existing = sessionEntryRepository
      .sessionEntries(this.db, {
        sessionID: child.parentID,
        type: "v4/command_fact",
      })
      .find((entry) => entry.id === entryId);
    if (existing) {
      const existingChildId = forkChildSessionId(existing);
      const existingChild = existingChildId
        ? sessionRepository.getSession(this.db, existingChildId)
        : null;
      if (!existingChild) throw new Error(`Fork bundle command fact is corrupt: ${entryId}`);
      return existingChild;
    }

    assertForkBundleChildLocal(bundle);
    if (sessionRepository.getSession(this.db, child.id))
      throw new Error("Fork session already exists");
    const persistedChild = sessionRepository.createSession(this.db, child);
    this.maybeThrowForkCommitFault("afterChild");
    attach();
    this.maybeThrowForkCommitFault("afterMessages");
    if (bundle.goal) {
      cloneSessionTargetForFork(this.db, {
        source: bundle.goal.source,
        sessionID: child.id,
        status: bundle.goal.status,
      });
    }
    this.maybeThrowForkCommitFault("afterGoal");
    for (const entry of bundle.entries) {
      sessionEntryRepository.saveSessionEntry(this.db, entry);
    }
    this.maybeThrowForkCommitFault("afterEntries");
    if (initialInput) {
      sessionInputRepository.saveSessionInput(this.db, initialInput);
    }
    this.maybeThrowForkCommitFault("afterInput");
    const now = Date.now();
    sessionEntryRepository.saveSessionEntry(this.db, {
      id: entryId,
      sessionID: child.parentID,
      type: "v4/command_fact",
      time: { created: now, updated: now },
      data: {
        source: "child",
        ack: commandFact.ack,
        metadata: commandFact.metadata,
      },
    });
    this.maybeThrowForkCommitFault("afterCommandFact");
    this.maybeThrowForkCommitFault("beforeCommit");
    return persistedChild;
  }

  async commitMessageBundle(bundle: MessageCommitBundle): Promise<void> {
    this.throwBeforeWrite();
    const sessionID = String(bundle.sessionID);
    for (const message of bundle.messages) {
      if (
        String(message.info.sessionID) !== sessionID ||
        message.parts.some(
          (part) =>
            String(part.sessionID) !== sessionID ||
            String(part.messageID) !== String(message.info.id),
        )
      ) {
        throw new Error("Message bundle record does not belong to the bundle session");
      }
    }
    await this.pi.mutate(
      bundle.sessionID,
      new Set(bundle.messages.map((row) => row.info.id)),
      (rows) => {
        for (const { info, parts } of bundle.messages) {
          const original = rows.find((row) => row.info.id === info.id);
          if (!original) {
            rows.push({ info, parts: [...parts] });
            continue;
          }
          original.info = info;
          for (const part of parts) {
            const at = original.parts.findIndex((p) => p.id === part.id);
            if (at < 0) original.parts.push(part);
            else original.parts[at] = part;
          }
        }
      },
    );
  }

  async commitSharedContextImportBundle(
    bundle: SharedContextImportCommitBundle,
  ): Promise<SessionInfo> {
    this.throwBeforeWrite();
    const { session, contextMessage, provenance } = bundle;
    if (
      String(contextMessage.info.sessionID) !== String(session.id) ||
      String(provenance.sessionID) !== String(session.id) ||
      // session_entry.id 是全库主键，saveSessionEntry 的 on conflict(id)
      // 会把 session_id 改绑到后写入者。provenance id 若不含 session 命名空间，同一个
      // share 导入到第二个会话时会夺走第一个会话的条目（旧会话 transcript 静默丢失）。
      // 这里在唯一写入口做守卫，覆盖所有调用方，而不是只修某一个构造点。
      !provenance.id.includes(String(session.id)) ||
      contextMessage.info.role !== "user" ||
      contextMessage.info.visibility !== "model-only" ||
      contextMessage.info.source !== "shared_context"
    ) {
      throw new Error("Shared context import bundle identity is invalid");
    }
    return this.pi.seed(session, [contextMessage], undefined, (attach) => {
      this.db.exec("begin immediate");
      try {
        const existing = sessionRepository.getSession(this.db, session.id);
        if (existing) {
          const entry = sessionEntryRepository
            .sessionEntries(this.db, { sessionID: session.id, type: provenance.type })
            .find((candidate) => candidate.id === provenance.id);
          if (!entry) throw new Error("Shared context import session is incomplete");
          this.db.exec("commit");
          return existing;
        }
        const persisted = sessionRepository.createSession(this.db, session);
        attach();
        sessionEntryRepository.saveSessionEntry(this.db, provenance);
        this.db.exec("commit");
        return persisted;
      } catch (error) {
        this.db.exec("rollback");
        throw error;
      }
    });
  }

  async transitionSharedContextImport(input: SharedContextImportTransition): Promise<boolean> {
    this.throwBeforeWrite();
    const { sessionID, contextId, status, sourceId } = input;
    const expected = Array.isArray(input.expectedStatus)
      ? input.expectedStatus
      : [input.expectedStatus];
    let changed = false;
    const stage = (rows: MessageWithParts[]) => {
      const context = rows.find((row) => row.info.metadata?.contextId === contextId);
      if (context)
        context.info = {
          ...context.info,
          metadata: { ...context.info.metadata, sharedContextStatus: status },
        };
      return context;
    };
    const commit = () => {
      // 在确认文件版本的同一事务内校验状态。失败时不能留下已推进的 provenance。
      const entry = sessionEntryRepository
        .sessionEntries(this.db, { sessionID, type: "v4/shared_context_import" })
        .find(
          (candidate) => (candidate.data as { contextId?: string } | null)?.contextId === contextId,
        );
      const data = entry?.data as Record<string, unknown> | undefined;
      if (
        !entry ||
        !data ||
        !expected.includes(data.status as SharedContextImportTransition["status"])
      )
        throw mismatch;
      sessionEntryRepository.saveSessionEntry(this.db, {
        ...entry,
        time: { ...entry.time, updated: Date.now() },
        data: { ...data, status, ...(sourceId ? { sourceId } : {}) },
      });
      changed = true;
    };
    const mismatch = new Error("Shared context status changed");
    try {
      await this.pi.mutate(sessionID, new Set(), (rows) => {
        stage(rows);
        return commit;
      });
      return changed;
    } catch (error) {
      if (error === mismatch) return false;
      throw error;
    }
  }
}
