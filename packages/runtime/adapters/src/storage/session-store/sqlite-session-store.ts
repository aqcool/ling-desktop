import { SessionTransactions } from "./session-transactions.js";
import { PiHistory } from "./pi-history.js";
import { randomUUID } from "node:crypto";
import type { MigrationResult } from "@ling/shared/sqlite-migrations";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import * as permissionFullAccessRepository from "./repositories/permission-full-access.js";
import { DatabaseSync } from "node:sqlite";
import type {
  CollaborationMode,
  RepairRemoteSessionPathsInput,
  CreateSessionInput,
  FileDiff,
  MessageCommitBundle,
  ForkCommitBundle,
  ForkFromSourceInput,
  ForkChildSessionMetadata,
  GoalStatus,
  InputHistoryAttachment,
  InputHistoryEntry,
  InputHistoryKind,
  InputHistoryStorePort,
  ListSessionsInput,
  AppUsageQueryInput,
  AppUsageQueryResult,
  LocalSettingStorePort,
  MessageId,
  MessageInfo,
  MessagePart,
  MessageWithParts,
  ModelUsageRecord,
  PartId,
  PermissionRuleset,
  ProjectId,
  SessionEntryInfo,
  SessionEntryType,
  SessionDeletionInspectOptions,
  SessionGoal,
  SessionId,
  SessionInfo,
  SessionInputDelivery,
  SessionInputRecord,
  SessionInputStatus,
  SessionRevert,
  PiHistoryTurn,
  SessionStorePort,
  SharedContextImportCommitBundle,
  SharedContextImportTransition,
  TaskUsageQueryInput,
  TaskUsageQueryResult,
  TodoItem,
  ToolUsageRecord,
  TurnUsageRecord,
  UpdateSessionInput,
  UsageStorePort,
} from "@ling/contracts";
import {
  accountSessionTargetUsage,
  clearSessionTarget,
  cloneSessionTargetForFork,
  createSessionTarget,
  finishSessionTargetRun,
  heartbeatSessionTargetRun,
  readSessionTarget,
  recoverInterruptedSessionTargetRun,
  setSessionTarget,
  startSessionTargetRun,
  updateSessionTargetSummaryTitle,
  updateSessionTargetStatus,
} from "../session-target.js";
import { SqliteSessionMigrationError } from "./errors.js";
import {
  DEFAULT_SQLITE_STARTUP_LOCK_TIMEOUT_MS,
  runSqliteSessionMigrationsAsync,
  type AsyncSqliteMigrationOptions,
} from "./migration-runner.js";
import type { SessionStoreDebugCounts, SqliteSessionStoreOptions } from "./options.js";
import { getDefaultSessionDbPath } from "./paths.js";
import { maybeThrowStorageFsFault } from "../fs-fault-injection.js";
import * as debugRepository from "./repositories/debug.js";
import * as inputHistoryRepository from "./repositories/input-history.js";
import * as localSettingsRepository from "./repositories/local-settings.js";

import * as sessionEntryRepository from "./repositories/session-entries.js";
import * as sessionInputRepository from "./repositories/session-inputs.js";
import * as sessionRepository from "./repositories/sessions.js";
import * as todoRepository from "./repositories/todos.js";
import * as usageRepository from "./repositories/usage.js";

export class SqliteSessionStore
  implements SessionStorePort, InputHistoryStorePort, LocalSettingStorePort, UsageStorePort
{
  private readonly pi: PiHistory;
  private readonly db: DatabaseSync;
  private readonly dbPath: string;
  private readonly transactions: SessionTransactions;

  private constructor(
    db: DatabaseSync,
    dbPath: string,
    options: SqliteSessionStoreOptions,
    readonly migrationResult: MigrationResult,
  ) {
    this.pi = new PiHistory(db, dbPath);
    this.db = db;
    this.dbPath = dbPath;
    this.transactions = new SessionTransactions(
      db,
      this.pi,
      () => this.throwBeforeWrite(),
      options.forkCommitFaultAt,
    );
  }

  static async open(
    options: SqliteSessionStoreOptions = {},
    migrationOptions?: AsyncSqliteMigrationOptions,
  ): Promise<SqliteSessionStore> {
    const dbPath = options.dbPath ?? getDefaultSessionDbPath();
    const startupLockTimeoutMs =
      options.startupLockTimeoutMs ?? DEFAULT_SQLITE_STARTUP_LOCK_TIMEOUT_MS;
    let db: DatabaseSync;
    try {
      if (dbPath !== ":memory:") {
        maybeThrowStorageFsFault({ operation: "mkdir", path: dirname(dbPath) });
        await mkdir(dirname(dbPath), { recursive: true });
      }
      maybeThrowStorageFsFault({ operation: "sqliteOpen", path: dbPath });
      db = new DatabaseSync(dbPath, { timeout: startupLockTimeoutMs });
    } catch (error) {
      throw new SqliteSessionMigrationError(`Failed to open SQLite session database at ${dbPath}`, {
        cause: error,
        dbPath,
        kind: "open_failed",
      });
    }
    try {
      const migration = await runSqliteSessionMigrationsAsync(
        db,
        dbPath,
        migrationOptions ?? { lockWaitTimeoutMs: startupLockTimeoutMs },
      );
      return new SqliteSessionStore(db, dbPath, options, migration);
    } catch (error) {
      try {
        db.close();
      } catch {
        /* 关闭失败不能覆盖迁移错误。 */
      }
      throw error;
    }
  }

  static async openStartup(
    options: SqliteSessionStoreOptions = {},
    migrationOptions: AsyncSqliteMigrationOptions = {},
  ) {
    return SqliteSessionStore.open(options, migrationOptions);
  }

  private readonly runtimeOwnerId = `${process.pid}:${randomUUID()}`;

  async assertSessionNotDeleting(id: SessionId): Promise<void> {
    if (this.db.prepare("select 1 from session_purge where session_id=?").get(id))
      throw new Error("session-data.deleting");
  }
  async registerSessionRuntime(id: SessionId): Promise<void> {
    this.db
      .prepare(
        "insert or ignore into session_runtime_presence(session_id,owner_id,process_id) values(?,?,?)",
      )
      .run(id, this.runtimeOwnerId, process.pid);
  }
  async unregisterSessionRuntime(id: SessionId): Promise<void> {
    this.db
      .prepare("delete from session_runtime_presence where session_id=? and owner_id=?")
      .run(id, this.runtimeOwnerId);
  }
  async inspectSessionDeletion(id: SessionId, options?: SessionDeletionInspectOptions) {
    return sessionRepository.inspectSessionDeletion(this.db, id, this.runtimeOwnerId, options);
  }
  async inspectSessionDeletions(
    targets: ReadonlyArray<{ sessionId: SessionId } & SessionDeletionInspectOptions>,
  ) {
    return sessionRepository.inspectSessionDeletions(
      this.db,
      targets.map(({ sessionId, scanArtifactReferences }) => ({
        root: sessionId,
        scanArtifactReferences,
      })),
      this.runtimeOwnerId,
    );
  }
  async beginSessionDeletion(
    id: SessionId,
    revision: string,
    operationId: string,
    retained: Array<{ sessionId: SessionId; artifactId: string }>,
    options?: SessionDeletionInspectOptions,
  ): Promise<void> {
    sessionRepository.beginSessionDeletion(
      this.db,
      id,
      this.runtimeOwnerId,
      revision,
      operationId,
      retained,
      options,
    );
  }
  async completeSessionDeletion(id: SessionId): Promise<void> {
    const targets = this.db
      .prepare("select session_id from session_purge where root_id=? and state='deleting'")
      .all(id);
    await this.pi.purge(targets.map((row) => row.session_id as SessionId));
    sessionRepository.completeSessionDeletion(this.db, id);
  }

  getDatabasePath(): string {
    return this.dbPath;
  }

  close(): void {
    this.db
      .prepare("delete from session_runtime_presence where owner_id=?")
      .run(this.runtimeOwnerId);
    this.db.close();
  }

  private throwBeforeWrite(): void {
    maybeThrowStorageFsFault({ operation: "sqliteRun", path: this.dbPath });
  }

  async createSession(input: CreateSessionInput): Promise<SessionInfo> {
    this.throwBeforeWrite();
    return sessionRepository.createSession(this.db, input);
  }

  createForkedSessionWithMetadata(
    input: CreateSessionInput,
    metadata: ForkChildSessionMetadata,
  ): Promise<SessionInfo> {
    return this.transactions.createForkedSessionWithMetadata(input, metadata);
  }
  commitForkFromSource(input: ForkFromSourceInput): Promise<SessionInfo> {
    return this.transactions.commitForkFromSource(input);
  }
  commitForkBundle(bundle: ForkCommitBundle): Promise<SessionInfo> {
    return this.transactions.commitForkBundle(bundle);
  }
  commitMessageBundle(bundle: MessageCommitBundle): Promise<void> {
    return this.transactions.commitMessageBundle(bundle);
  }
  commitSharedContextImportBundle(bundle: SharedContextImportCommitBundle): Promise<SessionInfo> {
    return this.transactions.commitSharedContextImportBundle(bundle);
  }
  transitionSharedContextImport(input: SharedContextImportTransition): Promise<boolean> {
    return this.transactions.transitionSharedContextImport(input);
  }
  async updateSession(input: UpdateSessionInput): Promise<SessionInfo> {
    this.throwBeforeWrite();
    if (input.revert === undefined) return sessionRepository.updateSession(this.db, input);
    // 回退游标不能先于目标 Pi 分支生效，否则文件提交失败后会在错误的上下文继续。
    let updated: SessionInfo | undefined;
    await this.pi.publish(input.id, {
      change: {
        revert: input.revert,
        commit: () => {
          updated = sessionRepository.updateSession(this.db, input);
        },
      },
    });
    if (!updated) throw new Error("Pi branch update unavailable");
    return updated;
  }

  async softDeleteSession(sessionID: SessionId, timeDeleted = Date.now()): Promise<void> {
    this.throwBeforeWrite();
    sessionRepository.softDeleteSession(this.db, sessionID, timeDeleted);
  }

  async listOwnedSessionTrees(sessionIDs: SessionId[]): Promise<Map<SessionId, SessionId[]>> {
    return sessionRepository.listOwnedSessionTrees(this.db, sessionIDs);
  }

  async listArtifactReferrers(sessionIDs: SessionId[]): Promise<Map<SessionId, SessionId[]>> {
    return sessionRepository.listArtifactReferrers(this.db, sessionIDs);
  }

  async purgeSessions(sessionIDs: SessionId[]): Promise<void> {
    this.throwBeforeWrite();
    await this.pi.purge(
      [...sessionRepository.listOwnedSessionTrees(this.db, sessionIDs).values()].flat(),
    );
    sessionRepository.purgeSessions(this.db, sessionIDs);
  }

  async getSession(sessionID: SessionId): Promise<SessionInfo | null> {
    if (this.db.prepare("select 1 from session_purge where session_id=?").get(sessionID))
      return null;
    return sessionRepository.getSession(this.db, sessionID);
  }

  async listSessions(input: ListSessionsInput = {}): Promise<SessionInfo[]> {
    return sessionRepository.listSessions(this.db, input);
  }

  async repairRemoteSessionPaths(input: RepairRemoteSessionPathsInput): Promise<boolean> {
    this.throwBeforeWrite();
    return sessionRepository.repairRemoteSessionPaths(this.db, input);
  }

  async saveMessage(input: MessageInfo): Promise<void> {
    this.throwBeforeWrite();
    await this.pi.mutate(input.sessionID, new Set([input.id]), (rows) => {
      const row = rows.find((row) => row.info.id === input.id);
      if (row) row.info = input;
      else rows.push({ info: input, parts: [] });
    });
  }

  async removeMessage(input: { sessionID: SessionId; messageID: MessageId }): Promise<void> {
    this.throwBeforeWrite();
    await this.pi.mutate(input.sessionID, new Set([input.messageID]), (rows) => {
      const index = rows.findIndex((row) => row.info.id === input.messageID);
      if (index !== -1) rows.splice(index, 1);
    });
  }

  async savePart(input: MessagePart): Promise<void> {
    this.throwBeforeWrite();
    await this.pi.mutate(input.sessionID, new Set([input.messageID]), (rows) => {
      const row = rows.find((row) => row.info.id === input.messageID);
      if (!row) throw new Error("Missing Pi message for part");
      const index = row.parts.findIndex((part) => part.id === input.id);
      if (index === -1) row.parts.push(input);
      else row.parts[index] = input;
    });
  }

  async removePart(input: {
    sessionID: SessionId;
    messageID: MessageId;
    partID: PartId;
  }): Promise<void> {
    this.throwBeforeWrite();
    await this.pi.mutate(input.sessionID, new Set([input.messageID]), (rows) => {
      const row = rows.find((row) => row.info.id === input.messageID);
      if (row) row.parts = row.parts.filter((part) => part.id !== input.partID);
    });
  }

  async messageWithParts(input: {
    sessionID: SessionId;
    messageID: MessageId;
  }): Promise<MessageWithParts | null> {
    const rows = await this.pi.read(input.sessionID);
    return rows.find((row) => row.info.id === input.messageID) ?? null;
  }

  async messages(input: Parameters<SessionStorePort["messages"]>[0]): Promise<MessageWithParts[]> {
    const rows = await this.pi.read(input.sessionID);
    if (input.contentProfile === "index")
      for (const row of rows)
        for (const p of row.parts) {
          if (p.type === "reasoning") p.text = "";
          if (p.type === "tool") {
            if (p.state.status === "pending") p.state.raw = "";
            if (p.state.status === "completed") p.state.output = "";
            if (p.state.status === "error") p.state.error = "";
          }
        }
    return rows;
  }

  async preparePiHistory(id: SessionId, before: MessageId | undefined, api: string) {
    const branch = await this.pi.publish(id, { api, before });
    if (!branch) throw new Error("Pi branch unavailable");
    return branch;
  }

  async flushPiHistory(
    id: SessionId,
    nativeEntries?: string,
    expectedBranch?: string,
    turn?: PiHistoryTurn,
  ) {
    return this.pi.publish(id, { nativeEntries, expectedBranch, turn });
  }

  async saveSessionEntry(input: SessionEntryInfo): Promise<void> {
    this.throwBeforeWrite();
    return sessionEntryRepository.saveSessionEntry(this.db, input);
  }

  async sessionEntries(input: {
    sessionID: SessionId;
    type?: SessionEntryType | string;
  }): Promise<SessionEntryInfo[]> {
    return sessionEntryRepository.sessionEntries(this.db, input);
  }

  // ── session_input 账本──

  async saveSessionInput(input: {
    id: string;
    sessionID: SessionId;
    kind: string;
    delivery: SessionInputDelivery;
    payload: { text: string; [key: string]: unknown };
  }): Promise<void> {
    this.throwBeforeWrite();
    return sessionInputRepository.saveSessionInput(this.db, input);
  }

  async commitPermissionFullAccess(
    input: Parameters<NonNullable<SessionStorePort["commitPermissionFullAccess"]>>[0],
  ): Promise<void> {
    this.throwBeforeWrite();
    return permissionFullAccessRepository.commitPermissionFullAccess(this.db, input);
  }

  async updateSessionInputs(
    input: Parameters<NonNullable<SessionStorePort["updateSessionInputs"]>>[0],
  ): Promise<void> {
    this.throwBeforeWrite();
    return sessionInputRepository.updateSessionInputs(this.db, input);
  }

  async promoteSessionInput(input: {
    id: string;
    sessionID: SessionId;
    message: MessageInfo;
    parts: MessagePart[];
  }): Promise<void> {
    this.throwBeforeWrite();
    // 旧实现向 SQLite 单独插入 user 行，第二轮从 Pi 取分支时因缺少该行而无法继续。
    await this.pi.mutate(input.sessionID, new Set([input.message.id]), (rows) => {
      const staged = sessionInputRepository.stagePromotion(this.db, input, rows);
      if (!staged) return false;
      return staged.commit;
    });
  }

  async markSessionInputPromoted(input: {
    id: string;
    sessionID: SessionId;
    promotedMessageID: MessageId;
  }): Promise<void> {
    this.throwBeforeWrite();
    return sessionInputRepository.markSessionInputPromoted(this.db, input);
  }

  async settleSessionInput(input: {
    id: string;
    sessionID: SessionId;
    status: "cancelled" | "discarded" | "failed";
    reason?: string;
  }): Promise<void> {
    this.throwBeforeWrite();
    return sessionInputRepository.settleSessionInput(this.db, input);
  }

  async listSessionInputs(input: {
    sessionID: SessionId;
    status?: SessionInputStatus;
  }): Promise<SessionInputRecord[]> {
    return sessionInputRepository.listSessionInputs(this.db, input);
  }

  async getSessionInputById(id: string): Promise<SessionInputRecord | null> {
    return sessionInputRepository.getSessionInputById(this.db, id);
  }

  async readTodos(input: { sessionID: SessionId }): Promise<TodoItem[]> {
    return todoRepository.readTodos(this.db, input);
  }

  async updateTodos(input: { sessionID: SessionId; todos: TodoItem[] }): Promise<void> {
    this.throwBeforeWrite();
    return todoRepository.updateTodos(this.db, input);
  }

  async readTarget(input: { sessionID: SessionId }): Promise<SessionGoal | null> {
    return readSessionTarget(this.db, input);
  }

  async setTarget(input: {
    objective: string;
    sessionID: SessionId;
    status?: GoalStatus;
    tokenBudget?: number | null;
  }): Promise<SessionGoal> {
    return setSessionTarget(this.db, {
      objective: input.objective,
      sessionID: input.sessionID,
      status: input.status ?? "active",
      tokenBudget: input.tokenBudget,
    });
  }

  async cloneTargetForFork(input: {
    source: SessionGoal;
    sessionID: SessionId;
    status?: GoalStatus;
  }): Promise<SessionGoal> {
    this.throwBeforeWrite();
    return cloneSessionTargetForFork(this.db, {
      source: input.source,
      sessionID: input.sessionID,
      status: input.status ?? input.source.status,
    });
  }

  async createTarget(input: {
    objective: string;
    sessionID: SessionId;
    tokenBudget?: number | null;
  }): Promise<SessionGoal | null> {
    return createSessionTarget(this.db, input);
  }

  async updateTargetStatus(input: {
    sessionID: SessionId;
    status: GoalStatus;
  }): Promise<SessionGoal | null> {
    return updateSessionTargetStatus(this.db, input);
  }

  async startTargetRun(input: {
    sessionID: SessionId;
    targetID: string;
    inputID: string;
    startedAtMs: number;
  }): Promise<SessionGoal | null> {
    return startSessionTargetRun(this.db, input);
  }

  async heartbeatTargetRun(input: {
    sessionID: SessionId;
    targetID: string;
    inputID: string;
    seenAtMs: number;
  }): Promise<SessionGoal | null> {
    return heartbeatSessionTargetRun(this.db, input);
  }

  async finishTargetRun(input: {
    sessionID: SessionId;
    targetID: string;
    inputID: string;
    endedAtMs: number;
    status?: GoalStatus;
    tokensUsedDelta?: number;
  }): Promise<SessionGoal | null> {
    return finishSessionTargetRun(this.db, input);
  }

  async recoverInterruptedTargetRun(input: { sessionID: SessionId }): Promise<SessionGoal | null> {
    return recoverInterruptedSessionTargetRun(this.db, input);
  }

  async accountTargetUsage(input: {
    sessionID: SessionId;
    targetID: string;
    tokensUsedDelta?: number;
    timeUsedSecondsDelta?: number;
  }): Promise<SessionGoal | null> {
    return accountSessionTargetUsage(this.db, input);
  }

  async updateTargetSummaryTitle(input: {
    sessionID: SessionId;
    targetID: string;
    summaryTitle: string;
  }): Promise<SessionGoal | null> {
    return updateSessionTargetSummaryTitle(this.db, input);
  }

  async clearTarget(input: { sessionID: SessionId }): Promise<boolean> {
    return clearSessionTarget(this.db, input);
  }

  async recordModelUsage(input: ModelUsageRecord): Promise<void> {
    return usageRepository.recordModelUsage(this.db, input);
  }

  async upsertTurnUsage(input: TurnUsageRecord): Promise<void> {
    return usageRepository.upsertTurnUsage(this.db, input);
  }

  async upsertToolUsage(input: ToolUsageRecord): Promise<void> {
    return usageRepository.upsertToolUsage(this.db, input);
  }

  async queryAppUsage(input: AppUsageQueryInput): Promise<AppUsageQueryResult> {
    return usageRepository.queryAppUsage(this.db, input);
  }

  async queryTaskUsage(input: TaskUsageQueryInput): Promise<TaskUsageQueryResult> {
    return usageRepository.queryTaskUsage(this.db, input);
  }

  async recordInputHistory(input: {
    projectID: ProjectId;
    sessionID: SessionId;
    text: string;
    attachments?: InputHistoryAttachment[];
    kind: InputHistoryKind;
    time?: { created?: number };
  }): Promise<InputHistoryEntry | null> {
    return inputHistoryRepository.recordInputHistory(
      this.db,
      input,
      (id, key) => this.pi.recall(id, key),
      (entry, insert) => this.pi.mutate(entry.sessionID, new Set(), () => insert, entry),
    );
  }

  async recallPreviousInputHistory(input: {
    projectID: ProjectId;
    skip?: number;
  }): Promise<InputHistoryEntry | null> {
    return inputHistoryRepository.recallPreviousInputHistory(this.db, input, (id, key) =>
      this.pi.recall(id, key),
    );
  }

  async getProjectPermission(projectID: ProjectId): Promise<PermissionRuleset | null> {
    return localSettingsRepository.getProjectPermission(this.db, projectID);
  }

  async saveProjectPermission(input: {
    projectID: ProjectId;
    permission: PermissionRuleset;
  }): Promise<PermissionRuleset> {
    return localSettingsRepository.saveProjectPermission(this.db, input);
  }

  getProjectPermissionMode(projectID: ProjectId): CollaborationMode | null {
    return localSettingsRepository.getProjectPermissionMode(this.db, projectID);
  }

  saveProjectPermissionMode(input: {
    mode: CollaborationMode;
    projectID: ProjectId;
  }): CollaborationMode {
    return localSettingsRepository.saveProjectPermissionMode(this.db, input);
  }

  async setRevert(input: {
    sessionID: SessionId;
    revert: SessionRevert;
    summary?: { additions: number; deletions: number; files: number; diffs?: FileDiff[] };
  }): Promise<void> {
    await this.updateSession({ id: input.sessionID, revert: input.revert, summary: input.summary });
  }

  async clearRevert(sessionID: SessionId): Promise<void> {
    await this.updateSession({ id: sessionID, revert: null, summary: null });
  }

  debugMigrationIds(): string[] {
    return debugRepository.debugMigrationIds(this.db);
  }

  debugCounts(sessionID?: SessionId): SessionStoreDebugCounts {
    return debugRepository.debugCounts(this.db, sessionID);
  }
}

export function createSqliteSessionStore(
  options: SqliteSessionStoreOptions = {},
): Promise<SqliteSessionStore> {
  return SqliteSessionStore.open(options);
}

export function openStartupSqliteSessionStore(
  options: SqliteSessionStoreOptions = {},
): Promise<SqliteSessionStore> {
  return SqliteSessionStore.open(options);
}

export { getDefaultSessionDbPath };
