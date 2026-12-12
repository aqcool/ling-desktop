import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Emitter } from "@ling/rpc";
import {
  LING_AGENT_PROVIDER,
  isAuxiliarySessionKind,
  type LingConfigOption,
  type LingError,
  type LingImportSessionsResult,
  type LingImportableSessionCandidate,
  type LingSessionMode,
  type LingSessionStateSnapshot,
  type LingTaskMeta,
  type LingTaskMode,
  type LingWorkspaceTaskListChanged,
} from "@ling/shared";
import { type CommandPayloadMap } from "@ling/shared/ling-protocol-v4";
import { createServiceLogger } from "#src/logger/serviceLogger.js";
import type { ISettingService } from "#src/setting/setting.js";
import { claudeNativeSessionImportRepo } from "#src/session/claude-native/claudeNativeSessionImportRepo.js";
import { importClaudeNativeSessions } from "#src/session/claude-native/claudeNativeSessionImportService.js";
import { repairImportedClaudeSessionSnapshot } from "#src/session/claude-native/importedClaudeHistoryRepair.js";
import type {
  ILingTaskService,
  LingArchivedTaskDeletionResult,
  LingTaskListQuery,
  LingTaskListResult,
} from "#src/session/lingTaskService.js";
import { TaskIndexRepo } from "#src/session/taskIndexRepo.js";
import { type ILingAgentService } from "./lingAgent.js";
import { settingsToConfigOptions } from "./lingConfigOptions.js";
import type { LingTaskIndexSyncer } from "./lingTaskIndexSyncer.js";
import { sendHostCasCommandV4 } from "./lingV4HostCommand.js";
import { readModelTrajectory } from "./modelTrajectory.js";

interface CreateLingTaskServiceAdapterOptions {
  lingAgentService: ILingAgentService;
  taskIndexRepo?: TaskIndexRepo;
  taskIndexSyncer: LingTaskIndexSyncer;
  settingService?: Pick<ISettingService, "get">;
}

interface TaskTarget {
  taskId: string;
  workspacePath: string;
  workspaceIdentity?: string;
  cronAutomationId?: string;
  remoteSessionId?: string;
}

const GLM_PROVIDER = LING_AGENT_PROVIDER;
const logger = createServiceLogger("ling-task-service-adapter");

function resolveWorkspaceKey(target: {
  workspacePath: string;
  workspaceIdentity?: string;
}): string {
  return target.workspaceIdentity?.trim() || target.workspacePath;
}

function normalizeWorkspaceParams(params: {
  workspacePath: string;
  workspaceIdentity?: string;
}): { workspacePath: string; workspaceIdentity?: string } {
  return {
    workspacePath: params.workspacePath,
    ...(params.workspaceIdentity ? { workspaceIdentity: params.workspaceIdentity } : {}),
  };
}

function resolveLingAgentCurrentLogFilePath(now = new Date()): string {
  const configuredLogDir = process.env.LING_LOG_DIR?.trim();
  const logDir = configuredLogDir || join(homedir(), ".ling", "cli", "log");
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return join(logDir, `ling-${y}-${m}-${d}.jsonl`);
}

function toLingMode(mode: LingTaskMode | undefined): LingSessionMode | undefined {
  switch (mode) {
    case "plan":
      return "plan";
    case "build":
    case "bypassPermissions":
      return "build";
    case "auto":
      return "auto";
    default:
      return undefined;
  }
}

function createSessionTraceId(): string {
  return `session-${randomUUID()}`;
}

function unsupported(method: string): never {
  throw Object.assign(new Error(`Unsupported LingTaskService method: ${method}`), {
    code: "LING_TASK_SERVICE_UNSUPPORTED",
  });
}

function snapshotToFallbackMeta(snapshot: LingSessionStateSnapshot): LingTaskMeta {
  return {
    taskId: snapshot.session.sessionId,
    traceId: snapshot.session.sessionId,
    title: snapshot.session.title || snapshot.session.sessionId,
    workspacePath: snapshot.session.workspace.workspacePath,
    workspaceIdentity: snapshot.session.workspace.workspaceIdentity,
    provider: GLM_PROVIDER,
    mode: "build",
    status: "completed",
    createdAt: snapshot.session.createdAt,
    updatedAt: snapshot.session.updatedAt,
  };
}

/**
 * 精简版 Host Task 服务适配器：
 * 会话实时流、消息提交、审批与投影均直接走 V4 transport，本层仅保留
 * 进程生命周期、索引元数据读写（pin/archive/unread/rename/delete）、
 * Claude 会话导入、诊断轨迹与工作区事件转发。
 */
export function createLingTaskServiceAdapter(
  options: CreateLingTaskServiceAdapterOptions,
): ILingTaskService & {
  disposeAll(): void;
  disposeAllAndWait(): Promise<void>;
} {
  const taskIndexRepo = options.taskIndexRepo ?? new TaskIndexRepo();
  const taskIndexSyncer = options.taskIndexSyncer;
  const errorEmitter = new Emitter<LingError>();
  const taskTargets = new Map<string, TaskTarget>();
  let disposed = false;

  function getTaskTarget(taskId: string): TaskTarget {
    const target = taskTargets.get(taskId);
    if (!target) {
      throw Object.assign(new Error(`Ling session target is not loaded: ${taskId}`), {
        code: "LING_SESSION_TARGET_NOT_FOUND",
      });
    }
    return target;
  }

  function rememberIndexedTaskMeta(meta: LingTaskMeta): LingTaskMeta {
    const existing = taskTargets.get(meta.taskId);
    taskTargets.set(meta.taskId, {
      ...existing,
      taskId: meta.taskId,
      workspacePath: meta.workspacePath,
      workspaceIdentity: meta.workspaceIdentity,
      cronAutomationId: meta.cronAutomationId,
    });
    return meta;
  }

  function emitWorkspaceTaskListChanged(
    params: {
      workspacePath: string;
      workspaceIdentity?: string;
      taskId?: string;
    },
    taskMeta: LingTaskMeta | undefined,
    reason: LingWorkspaceTaskListChanged["reason"],
  ) {
    taskIndexSyncer.emitWorkspaceTaskListChanged(params, taskMeta, reason);
  }

  async function updateIndexedPresentation(meta: LingTaskMeta): Promise<LingTaskMeta> {
    const {
      mode,
      model,
      thoughtLevel,
      lastError,
      target,
      migrationSource,
      cronAutomationId,
      offPeakTaskId,
    } = meta;
    const presentation = Object.fromEntries(
      Object.entries({
        mode,
        model,
        thoughtLevel,
        lastError,
        target,
        migrationSource,
        cronAutomationId,
        offPeakTaskId,
      }).filter(([, value]) => value !== undefined),
    );
    const indexedMeta = await taskIndexRepo.updateTaskPresentation({ ...meta, presentation });
    return rememberIndexedTaskMeta(indexedMeta ?? meta);
  }

  async function syncTaskIndexSnapshot(
    snapshot: LingSessionStateSnapshot,
    broadcastReason: LingWorkspaceTaskListChanged["reason"] | null = "task_status_changed",
  ): Promise<LingTaskMeta> {
    if (isAuxiliarySessionKind(snapshot.session.sessionKind)) {
      return snapshotToFallbackMeta(snapshot);
    }
    return rememberIndexedTaskMeta(
      await taskIndexSyncer.syncSnapshotAndBroadcast(snapshot, {
        broadcastReason,
      }),
    );
  }

  async function updateIndexedTaskState(
    params: TaskTarget,
    patch: { pinned?: boolean; archived?: boolean; unreadAt?: number },
  ): Promise<LingTaskMeta> {
    return taskIndexRepo.updateTaskState({
      workspacePath: params.workspacePath,
      workspaceIdentity: params.workspaceIdentity,
      taskId: params.taskId,
      patch,
    });
  }

  async function resumeSnapshot(params: TaskTarget): Promise<LingSessionStateSnapshot> {
    taskTargets.set(params.taskId, { ...taskTargets.get(params.taskId), ...params });
    const snapshot = await options.lingAgentService.resumeSession({
      workspacePath: params.workspacePath,
      workspaceIdentity: params.workspaceIdentity,
      sessionId: params.taskId,
    });
    const repaired = await repairImportedClaudeSessionSnapshot({
      snapshot,
      target: params,
      createSession: (input) => options.lingAgentService.createSession(input),
      onRepair: (history) => {
        logger.warn(
          undefined,
          `Claude 导入 protocol session 历史异常，按 ${history.source} 回填 taskId=${params.taskId}`,
        );
      },
    });
    return repaired ?? snapshot;
  }

  async function switchCollaborationModeViaProtocol(
    target: TaskTarget,
    mode: LingSessionMode,
  ): Promise<void> {
    if (mode === "auto") {
      await options.lingAgentService.setMode({
        workspacePath: target.workspacePath,
        workspaceIdentity: target.workspaceIdentity,
        sessionId: target.taskId,
        mode,
      });
      return;
    }
    await sendHostCasCommandV4({
      send: (envelope) =>
        options.lingAgentService.sendConversationCommandV4({
          workspacePath: target.workspacePath,
          workspaceIdentity: target.workspaceIdentity,
          envelope,
        }),
      type: "switchCollaborationMode",
      payload: { mode } as CommandPayloadMap["switchCollaborationMode"],
      sessionId: target.taskId,
      contextMessage: `session=${target.taskId} mode=${mode}`,
    });
  }

  async function disposeLingAgentServiceAndWait(): Promise<void> {
    const withWait = options.lingAgentService as ILingAgentService & {
      disposeAllAndWait?: () => Promise<void>;
    };
    if (typeof withWait.disposeAllAndWait === "function") {
      await withWait.disposeAllAndWait();
      return;
    }
    options.lingAgentService.disposeAll();
  }

  const service: ILingTaskService & {
    disposeAll(): void;
    disposeAllAndWait(): Promise<void>;
  } = {
    async initialize(params) {
      const result = await options.lingAgentService.initialize(params);
      return {
        available: result.available,
        version: result.protocolName
          ? `${result.protocolName}/${result.protocolVersion ?? 1}`
          : undefined,
      };
    },

    async releaseWorkspacePreparation(params): Promise<void> {
      await options.lingAgentService.disposeWorkspace({
        ...normalizeWorkspaceParams(params),
        releasePreparation: true,
      });
    },

    async deliverSessionMessage() {
      unsupported("deliverSessionMessage");
    },

    async sendSessionMessageDeliveryResult(): Promise<void> {
      unsupported("sendSessionMessageDeliveryResult");
    },

    async listTasks(params): Promise<LingTaskMeta[]> {
      const tasks = await taskIndexRepo.listTaskMetas({
        workspacePath: params.workspacePath,
        workspaceIdentity: params.workspaceIdentity,
        provider: GLM_PROVIDER,
        pinned: false,
        archived: false,
      });
      return tasks.map(rememberIndexedTaskMeta);
    },

    async listPinnedTaskIds(): Promise<string[]> {
      const tasks = await taskIndexRepo.listTaskMetas({
        provider: GLM_PROVIDER,
        pinned: true,
        archived: false,
      });
      return tasks.map((task) => task.taskId);
    },

    async listPinnedTasks(params): Promise<LingTaskMeta[]> {
      const tasks = await taskIndexRepo.listTaskMetas({
        workspacePath: params.workspacePath,
        workspaceIdentity: params.workspaceIdentity,
        provider: GLM_PROVIDER,
        pinned: true,
        archived: false,
      });
      return tasks.map(rememberIndexedTaskMeta);
    },

    async listDeletedTaskIds(params): Promise<string[]> {
      return taskIndexRepo.listDeletedTaskIds({
        workspacePath: params.workspacePath,
        workspaceIdentity: params.workspaceIdentity,
        provider: GLM_PROVIDER,
      });
    },

    async listPermanentlyDeletedTaskIds(params) {
      return taskIndexRepo.listPermanentlyDeletedTaskIds(params);
    },

    async listTaskList(params: LingTaskListQuery): Promise<LingTaskListResult> {
      const result = await taskIndexRepo.queryTaskList({
        ...params,
        provider: GLM_PROVIDER,
      });
      return {
        ...result,
        items: result.items.map(rememberIndexedTaskMeta),
      };
    },

    async listArchivedTasks(params): Promise<LingTaskMeta[]> {
      const tasks = await taskIndexRepo.listTaskMetas({
        workspacePath: params.workspacePath,
        workspaceIdentity: params.workspaceIdentity,
        provider: GLM_PROVIDER,
        archived: true,
      });
      return tasks.map(rememberIndexedTaskMeta);
    },

    async getTaskMeta(params): Promise<LingTaskMeta | null> {
      const meta = await taskIndexRepo.getTaskMeta(params);
      return meta ? rememberIndexedTaskMeta(meta) : null;
    },

    async scanImportableClaudeSessions(params: {
      workspacePath?: string;
      workspaceIdentity?: string;
      modifiedSince?: number;
      limit?: number;
    }): Promise<LingImportableSessionCandidate[]> {
      void params.workspaceIdentity;
      return claudeNativeSessionImportRepo.scanImportableSessions({
        workspacePath: params.workspacePath,
        modifiedSince: params.modifiedSince,
        limit: params.limit,
      });
    },

    async importClaudeSessions(params: {
      workspacePath?: string;
      workspaceIdentity?: string;
      sessionIds: string[];
    }): Promise<LingImportSessionsResult> {
      return importClaudeNativeSessions({
        taskIndexRepo,
        workspacePath: params.workspacePath,
        workspaceIdentity: params.workspaceIdentity,
        sessionIds: params.sessionIds,
        createImportedSession: async (source) => {
          const targetWorkspaceIdentity = params.workspacePath
            ? params.workspaceIdentity
            : undefined;
          const snapshot = await options.lingAgentService.createSession({
            workspacePath: source.workspacePath,
            workspaceIdentity: targetWorkspaceIdentity,
            sessionTraceId: createSessionTraceId(),
            persistence: "immediate",
            importedHistory: {
              source: "claudeCode",
              title: source.title,
              createdAt: source.createdAt,
              updatedAt: source.updatedAt,
              messages: source.messages.map((message) => ({
                role: message.role,
                content: message.content,
                timestamp: message.timestamp,
              })),
            },
          });
          const meta = await syncTaskIndexSnapshot(snapshot);
          return updateIndexedPresentation({ ...meta, migrationSource: "claudeCode" });
        },
        onTaskImported: (meta) => {
          rememberIndexedTaskMeta(meta);
          emitWorkspaceTaskListChanged(
            {
              workspacePath: meta.workspacePath,
              workspaceIdentity: meta.workspaceIdentity,
              taskId: meta.taskId,
            },
            meta,
            "task_meta_changed",
          );
        },
      });
    },

    async setMode(params): Promise<void> {
      const target = getTaskTarget(params.taskId);
      await switchCollaborationModeViaProtocol(target, toLingMode(params.mode) ?? "build");
      const snapshot = await resumeSnapshot(target);
      await syncTaskIndexSnapshot(snapshot);
    },

    async setModel(params): Promise<LingConfigOption[]> {
      const target = getTaskTarget(params.taskId);
      await options.lingAgentService.setModel({
        workspacePath: target.workspacePath,
        workspaceIdentity: target.workspaceIdentity,
        sessionId: params.taskId,
        model: params.modelSelection,
      });
      const snapshot = await resumeSnapshot(target);
      await syncTaskIndexSnapshot(snapshot);
      return settingsToConfigOptions(snapshot.settings);
    },

    async getWorkspaceProviderConfigFile(params) {
      return {
        provider: GLM_PROVIDER,
        path: params.workspacePath,
        exists: false,
      };
    },

    async getTaskNativeSessionLogFile() {
      const path = resolveLingAgentCurrentLogFilePath();
      return { provider: GLM_PROVIDER, path, exists: existsSync(path) };
    },

    async getModelTrajectory(params) {
      const trajectory = await readModelTrajectory(params.taskId, params.limit);
      logger.info(
        `[LingTaskService] getModelTrajectory taskId=${params.taskId} records=${trajectory.records.length} files=${trajectory.sourceFiles.length} truncated=${trajectory.truncated}`,
      );
      return trajectory;
    },

    async getTaskSessionFilePath(params) {
      return {
        path: `${params.workspacePath}/${params.taskId}.ling-session`,
        exists: false,
      };
    },

    async restartWorkspaceProcess(params): Promise<void> {
      await options.lingAgentService.disposeWorkspace(normalizeWorkspaceParams(params));
    },

    async previewArchivedTaskDeletion(params) {
      const preview = options.lingAgentService.previewSessionDeletion;
      if (!preview) throw new Error("session-data.unavailable");
      const archived = await taskIndexRepo.isTaskArchived(params);
      const result = await preview({
        sessionId: params.taskId,
        workspace: normalizeWorkspaceParams(params),
      });
      if (!archived && !result.completed && !result.incomplete) {
        return { ...result, blockedReason: "not-archived" as const };
      }
      return result;
    },

    async previewArchivedTaskDeletions({ tasks }) {
      const preview = options.lingAgentService.previewSessionDeletions;
      if (!preview) throw new Error("session-data.unavailable");
      if (!tasks.length) return { results: [] };
      const archived = await Promise.all(tasks.map((task) => taskIndexRepo.isTaskArchived(task)));
      const { results } = await preview({
        items: tasks.map((task) => ({
          sessionId: task.taskId,
          workspace: normalizeWorkspaceParams(task),
        })),
      });
      return {
        results: results.map((result, index) =>
          "preview" in result &&
          !archived[index] &&
          !result.preview.completed &&
          !result.preview.incomplete
            ? { preview: { ...result.preview, blockedReason: "not-archived" as const } }
            : result,
        ),
      };
    },

    async permanentlyDeleteArchivedTask(params) {
      const execute = options.lingAgentService.executeSessionDeletion;
      if (!execute) throw new Error("session-data.unavailable");
      if (!(await taskIndexRepo.reservePermanentDeletion(params))) {
        return {
          sessionId: params.taskId,
          status: "blocked" as const,
          sessionIds: [],
          retainedArtifacts: 0,
          reason: "not-archived",
        };
      }
      const result = await execute({
        sessionId: params.taskId,
        workspace: normalizeWorkspaceParams(params),
        revision: params.revision,
        operationId: params.operationId,
      });
      if (result.status === "deleted") {
        await taskIndexRepo.completePermanentDeletion(params, result.sessionIds);
        emitWorkspaceTaskListChanged(params, undefined, "task_deleted");
      } else if (result.status === "blocked") {
        await taskIndexRepo.releasePermanentDeletion(params);
      }
      return result;
    },

    async deleteTask(params): Promise<void> {
      await taskIndexSyncer.mutateSessionFacts(
        { ...params, sessionId: params.taskId },
        { type: "delete" },
      );
    },

    async deleteArchivedTask(params): Promise<boolean> {
      const meta = await taskIndexRepo.deleteArchivedTask(params);
      if (!meta) return false;
      await taskIndexSyncer.mutateSessionFacts(
        { ...params, sessionId: params.taskId },
        { type: "delete" },
      );
      emitWorkspaceTaskListChanged(params, meta, "task_deleted");
      return true;
    },

    async deleteArchivedTasks(params): Promise<LingArchivedTaskDeletionResult> {
      const result: LingArchivedTaskDeletionResult = {
        deletedTaskIds: [],
        skippedTaskIds: [],
        failedTaskIds: [],
      };
      const taskIds = [...new Set(params.taskIds)];
      if (taskIds.length === 0) return result;
      const startedAt = Date.now();
      for (const taskId of taskIds) {
        const target = {
          workspacePath: params.workspacePath,
          workspaceIdentity: params.workspaceIdentity,
          taskId,
        };
        try {
          const meta = await taskIndexRepo.deleteArchivedTask(target);
          if (!meta) {
            result.skippedTaskIds.push(taskId);
            continue;
          }
          await taskIndexSyncer.mutateSessionFacts(
            { ...target, sessionId: taskId },
            { type: "delete" },
          );
          result.deletedTaskIds.push(taskId);
        } catch (error) {
          result.failedTaskIds.push(taskId);
          logger.warn(undefined, "[ArchivedTaskDeletion] 批次目标删除失败", { ...target, error });
        }
      }
      if (result.deletedTaskIds.length > 0) {
        emitWorkspaceTaskListChanged(params, undefined, "task_deleted");
      }
      logger.info(undefined, "[ArchivedTaskDeletion] batch completed", {
        workspaceKey: resolveWorkspaceKey(params),
        requested: taskIds.length,
        deleted: result.deletedTaskIds.length,
        skipped: result.skippedTaskIds.length,
        failed: result.failedTaskIds.length,
        durationMs: Date.now() - startedAt,
      });
      return result;
    },

    async renameTask(params): Promise<LingTaskMeta> {
      const meta = await taskIndexSyncer.mutateSessionFacts(
        { ...params, sessionId: params.taskId },
        { type: "rename", title: params.title },
      );
      if (!meta) throw new Error("task.not-found");
      return meta;
    },

    async setTaskPinned(params): Promise<LingTaskMeta> {
      const meta = await updateIndexedTaskState(params, {
        pinned: params.pinned,
      });
      emitWorkspaceTaskListChanged(params, meta, params.pinned ? "task_pinned" : "task_unpinned");
      return meta;
    },

    async setTaskUnread(params): Promise<LingTaskMeta> {
      if (!params.unread && typeof params.expectedUnreadAt === "number") {
        const result = await taskIndexRepo.clearTaskUnreadIfMatches({
          taskId: params.taskId,
          workspacePath: params.workspacePath,
          workspaceIdentity: params.workspaceIdentity,
          expectedUnreadAt: params.expectedUnreadAt,
        });
        if (result.cleared) {
          emitWorkspaceTaskListChanged(params, result.meta, "task_meta_changed");
        }
        return result.meta;
      }

      const unreadAt = params.unread ? Date.now() : undefined;
      const meta = await updateIndexedTaskState(params, { unreadAt });
      emitWorkspaceTaskListChanged(params, meta, "task_meta_changed");
      return meta;
    },

    async archiveTask(params): Promise<LingTaskMeta> {
      const meta = await updateIndexedTaskState(params, { archived: true });
      emitWorkspaceTaskListChanged(params, meta, "task_archived");
      return meta;
    },

    async unarchiveTask(params): Promise<LingTaskMeta> {
      const meta = await updateIndexedTaskState(params, { archived: false });
      emitWorkspaceTaskListChanged(params, meta, "task_unarchived");
      return meta;
    },

    onDynamicWorkspaceEvent(workspace) {
      return taskIndexSyncer.onDynamicWorkspaceEvent(workspace);
    },

    onError: errorEmitter.event,

    disposeAll(): void {
      if (disposed) return;
      disposed = true;
      taskIndexSyncer.disposeAll();
      options.lingAgentService.disposeAll();
      taskTargets.clear();
      errorEmitter.dispose();
    },

    async disposeAllAndWait(): Promise<void> {
      if (disposed) return;
      disposed = true;
      taskIndexSyncer.disposeAll();
      await disposeLingAgentServiceAndWait();
      taskTargets.clear();
      errorEmitter.dispose();
    },
  };

  return service;
}
