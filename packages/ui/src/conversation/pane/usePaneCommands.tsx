import { remoteHostIdFromWorkspaceIdentity } from "@ling/shared";
import { createRemoteWorkspaceDisconnectedError } from "@/lib/remoteWorkspaceServiceError.js";
import type { SessionCreateSource } from "@ling/shared";
import { useOptionalProjectDirectoryActions } from "@/project-sidebar/index.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { CommandAck, CommandEnvelope, CommandType } from "@ling/shared/ling-protocol-v4";
import { logger } from "@/logger.js";
import { toast } from "@/components/ui/toast.js";
import { DEFAULT_CODE_PREVIEW_SETTINGS } from "@/lib/codePreviewSettings.js";
import { prepareComposerRecentReceipt } from "@/lib/composerRecent.js";
import { readPendingTaskDraft } from "@/sessions/composerDraftStore.js";
import { resolveAppFollowupMode } from "@/composer/followupModeSettings.js";
import {
  createComposerSubmissionConfig,
  resolveSessionModelUnavailable,
  type ComposerSubmissionConfig,
} from "@/composer/composerSubmissionConfig.js";
import { useSettings } from "@/hooks/useSettingService.js";
import { useLingStoreWithDefault } from "@/store/StoreProvider.js";
import { useLingSessionStore } from "@/store/lingSessionStore.js";
import { requiresAcceptedInputProjection } from "@/sessions/conversationProjectionStore.js";
import { shouldResyncForStaleAuthority } from "@/sessions/staleAuthorityRecovery.js";
import { createCommandEnvelope } from "@/transport/commandFactory.js";
import { recordCommandAck } from "@/transport/commandAckObservability.js";
import { pendingCommandRegistry } from "@/sessions/pendingCommandRegistry.js";
import { isProviderNotReadyError } from "@/lib/chatPrepareError.js";
import { useOptionalTabStore } from "@/store/TabStoreProvider.js";
import { submissionConfigFromCommand } from "./paneSupport.js";
import type { resolvePaneProps } from "./resolvePaneProps.js";
import type { usePaneSession } from "./usePaneSession.js";
import type { usePanePresentation } from "./usePanePresentation.js";

export function usePaneCommands(
  paneProps: ReturnType<typeof resolvePaneProps>,
  paneSession: ReturnType<typeof usePaneSession>,
  panePresentation: ReturnType<typeof usePanePresentation>,
) {
  const {
    sessionId,
    onSessionCreated,
    workspacePath,
    workspaceIdentity,
    selectionSideChat,
    rootSessionId,
  } = paneProps;
  const {
    workspaceKey,
    baseWorkspaceServices,
    intl,
    snapshot,
    newTaskComposerScope,
    remoteAvailable,
    layer,
    sendCommand,
    dispatchCommandRef,
  } = paneSession;
  const {
    draftConfig,
    modelSelectionView,
    composerDraft,
    modelSelectionRead,
    promoteComposerDraft,
    captureAcceptedModelSelection,
  } = panePresentation;

  const composerSubmissionReady = useMemo(
    () => createComposerSubmissionConfig(draftConfig, modelSelectionView) !== null,
    [draftConfig, modelSelectionView],
  );

  // 会话常驻模型已不在 Registry（套餐到期 / 切账号）时，View 只给出 selectionIssue、draftConfig 没有模型，
  // 提交门禁会静默禁用发送；这里把同一个 selectionIssue 派生成一条可关闭的横幅，告诉用户去重选模型。
  const [dismissedModelUnavailableKey, setDismissedModelUnavailableKey] = useState<string | null>(
    null,
  );

  const sessionModelUnavailable = useMemo(
    () =>
      resolveSessionModelUnavailable({
        sessionId,
        // composerDraft.modelSelection 是会话原选择，也是 modelSelectionRead 的解析输入；
        // draftConfig.modelSelection 是解析结果，失效时已经为空，不能用来标识是哪一个选择失效。
        modelSelection: composerDraft.modelSelection,
        modelSelectionState: modelSelectionRead.state,
      }),
    [composerDraft.modelSelection, modelSelectionRead.state, sessionId],
  );

  const openSettingsTab = useOptionalTabStore((state) => state.openSettingsTab);

  const projectDirectory = useOptionalProjectDirectoryActions();

  const commitCreatedTask = projectDirectory?.commitCreatedTask;

  const refreshTaskGroups = projectDirectory?.refreshTaskGroups;

  const draftNavigation = useMemo(
    () => ({ sessionId, workspaceKey, controller: new AbortController() }),
    [workspaceKey, sessionId],
  );

  useEffect(() => {
    // StrictMode 会重放 effect；旧 scope 的请求仍使用各自的取消信号。
    draftNavigation.controller = new AbortController();
    return () => draftNavigation.controller.abort();
  }, [draftNavigation]);

  const handleDraftSessionCreated = useCallback(
    async (createdSessionId: string, messageId?: string, taskGroupId?: string | null) => {
      const commit = () => {
        // 旧首发接纳不能抢回已经切走的页面；导航与草稿交接共用 owner 的代际判断。
        if (!promoteComposerDraft(createdSessionId)) return;
        onSessionCreated?.(createdSessionId, "draft-promotion");
      };
      const organize =
        taskGroupId !== undefined
          ? async () => {
              const task = {
                taskId: createdSessionId,
                workspacePath,
                ...(workspaceIdentity ? { workspaceIdentity } : {}),
                hostId: remoteHostIdFromWorkspaceIdentity(workspaceIdentity ?? "") ?? "local",
              };
              const attempt = async () => {
                try {
                  if (!baseWorkspaceServices.taskGroupService)
                    throw new Error("task-group.service-unavailable");
                  await baseWorkspaceServices.taskGroupService.admit({
                    tasks: [task],
                    placement: {
                      task,
                      groupId: taskGroupId,
                      creationId: messageId ?? createdSessionId,
                    },
                  });
                  // 分组结构是独立投影；重读迟滞不能延长已接受首发或组织写入的完成时间。
                  void refreshTaskGroups?.();
                } catch (cause) {
                  // 会话已创建；组织失败不能向发送层抛错，否则会诱导用户再发一次。
                  // 重试闭包只持有这次创建的地址和 placement，绝不调用 createSession。
                  logger.error("[task-groups] 新任务归属提交失败", cause);
                  toast(intl.formatMessage({ id: "taskGroup.failed" }), {
                    durationMs: 0,
                    actionLabel: intl.formatMessage({ id: "taskGroup.retryPlacement" }),
                    onAction: () => void attempt(),
                    dedupeKey: `task-group:${createdSessionId}`,
                  });
                }
              };
              await attempt();
            }
          : undefined;
      if (commitCreatedTask) {
        await commitCreatedTask(
          { taskId: createdSessionId, workspacePath, workspaceIdentity },
          commit,
          draftNavigation.controller.signal,
          organize,
        );
      } else {
        void organize?.();
        commit();
      }
    },
    [
      commitCreatedTask,
      baseWorkspaceServices.taskGroupService,
      refreshTaskGroups,
      intl,
      draftNavigation,
      onSessionCreated,
      promoteComposerDraft,
      workspaceIdentity,
      workspacePath,
    ],
  );

  const { settings: sharedSettings } = useSettings();

  const appFollowupMode = resolveAppFollowupMode(sharedSettings);

  const messageStreamShowReasoning = sharedSettings?.messageStreamShowReasoning ?? true;

  const messageStreamShowTodos = sharedSettings?.messageStreamShowTodos ?? false;

  const snapshotSessionId = snapshot?.sessionId ?? null;

  const snapshotFollowupMode = snapshot?.config.followupMode ?? null;

  const snapshotRevision = snapshot?.revision ?? null;

  // 注入模式对齐 PermissionDialog：theme/codePreviewSettings 在宿主取 store，
  // 经稳定引用的 rowContext 下发给 memo 行组件（MessageResponse/ToolCallBlocks）。
  const theme = useLingStoreWithDefault((state) => state.theme, "system");

  const codePreviewSettings = useLingStoreWithDefault(
    (state) => state.codePreviewSettings,
    DEFAULT_CODE_PREVIEW_SETTINGS,
  );

  // Tier 1 fork 跳转：点 child 会话的 forkNotice → 把当前 pane 原地切到父会话，复用 fork
  // 落地同款 onSessionCreated（primary→setActiveTaskId、分屏→bindPaneSession）。rowId 预留
  // Tier 2 精确滚动——当前 forkNotice.parentRowId 恒为 0 占位，此处忽略。
  const handleNavigateToRow = useCallback(
    (targetSessionId: string, _rowId: number) => {
      if (!targetSessionId || targetSessionId === sessionId) {
        return;
      }
      onSessionCreated?.(targetSessionId);
    },
    [onSessionCreated, sessionId],
  );

  const resolveRecentScope = useCallback(
    async (targetSessionId: string) => {
      if (!sessionId) return newTaskComposerScope;
      const projectService = baseWorkspaceServices.projectService;
      if (!projectService) throw new Error("project.service-unavailable");
      // 辅助会话不在主任务索引内；普通会话和 fork 始终使用自身归属。
      const taskId =
        selectionSideChat && targetSessionId === sessionId && rootSessionId
          ? rootSessionId
          : targetSessionId;
      const { projectId } = await projectService.resolveSessionDirectories(
        { workspacePath, workspaceIdentity, taskId },
        newTaskComposerScope.hostId,
      );
      return { ...newTaskComposerScope, projectId };
    },
    [
      sessionId,
      newTaskComposerScope,
      baseWorkspaceServices.projectService,
      selectionSideChat,
      rootSessionId,
      workspacePath,
      workspaceIdentity,
    ],
  );

  const dispatchCommand = useCallback(
    async (
      type: CommandType,
      payload: Record<string, unknown>,
      targetSessionId: string | null,
      baseRevision?: number,
      baseLogEpoch?: string,
      _unusedHighspeedCard?: unknown,
      onEnvelopeCreated?: (envelope: CommandEnvelope) => void,
      creationProjectId?: string | null,
      sessionCreateSource?: SessionCreateSource,
      recentSubmissionOverride?: ComposerSubmissionConfig | null,
      creationTaskGroupId?: string | null,
      submittedDraftText?: string,
    ): Promise<CommandAck> => {
      // 离线点击/快捷键不得进入 accepted 命令恢复账本，更不能在重连后自动发送。
      if (!remoteAvailable) throw createRemoteWorkspaceDisconnectedError();
      const submission = submissionConfigFromCommand(type, payload);
      // 加速轮 payload 的 modelSelection 会被执行材料覆盖为隐藏加速 Provider；Recent 记录的是
      // 用户在 Composer 的原始选择（新任务草稿的模型种子），加速轮必须由调用方传入发送前
      // 冻结的 submission（spec §5.1）。接纳写入另有加速身份兜底拦截。
      const recentSubmission = recentSubmissionOverride ?? submission;
      // 发送时固定组织归属；同 cwd 可属于多个项目，切页和迟到 ACK 不得改写目标。
      let recentScope =
        creationProjectId === undefined
          ? newTaskComposerScope
          : { ...newTaskComposerScope, projectId: creationProjectId };
      // 在异步查询归属前冻结选择与发起顺序，避免慢查询把早发命令排成最新。
      const recentReceipt = recentSubmission
        ? prepareComposerRecentReceipt(recentScope, recentSubmission)
        : undefined;
      if (recentSubmission && sessionId && targetSessionId) {
        recentScope = await resolveRecentScope(targetSessionId);
      }
      if (recentReceipt) recentReceipt.scope = recentScope;
      const pendingDraft =
        sessionId === null && recentScope.projectId === null
          ? readPendingTaskDraft(recentScope)
          : null;
      const acceptSelection =
        submission && (sessionId === null || targetSessionId === sessionId)
          ? captureAcceptedModelSelection(submission.modelSelection)
          : undefined;
      const envelope = createCommandEnvelope({
        type,
        sessionId: targetSessionId,
        payload: payload as never,
        ...(baseRevision !== undefined ? { baseRevision } : {}),
        ...(baseLogEpoch ? { baseLogEpoch } : {}),
      });
      onEnvelopeCreated?.(envelope);
      const projectId =
        type === "createSession"
          ? creationProjectId !== undefined
            ? creationProjectId
            : useLingSessionStore.getState().getWorkspaceState(workspacePath, workspaceIdentity)
                .draftProjectId
          : undefined;
      // 必须早于第一次上行：transport error/renderer refresh 后仍有可查询线索。
      pendingCommandRegistry.record(
        envelope,
        type === "createSession"
          ? {
              workspace: {
                workspacePath,
                ...(workspaceIdentity ? { workspaceIdentity } : {}),
              },
              ...(projectId !== undefined ? { projectId } : {}),
              ...(recentReceipt
                ? {
                    composer: {
                      ...recentReceipt,
                      submittedText: submittedDraftText,
                      ...(pendingDraft?.workspacePath === workspacePath
                        ? { draftId: pendingDraft.draftId }
                        : {}),
                    },
                  }
                : {}),
              taskGroupId:
                creationTaskGroupId !== undefined
                  ? creationTaskGroupId
                  : useLingSessionStore
                      .getState()
                      .getWorkspaceState(workspacePath, workspaceIdentity).draftTaskGroupId,
              sessionCreateSource:
                sessionCreateSource ??
                useLingSessionStore.getState().getWorkspaceState(workspacePath, workspaceIdentity)
                  .draftCreateSource,
            }
          : recentReceipt
            ? {
                workspace: { workspacePath, ...(workspaceIdentity ? { workspaceIdentity } : {}) },
                ...(sessionId === null
                  ? {
                      projectId: recentScope.projectId,
                      taskGroupId:
                        creationTaskGroupId ??
                        useLingSessionStore
                          .getState()
                          .getWorkspaceState(workspacePath, workspaceIdentity).draftTaskGroupId,
                      sessionCreateSource:
                        sessionCreateSource ??
                        useLingSessionStore
                          .getState()
                          .getWorkspaceState(workspacePath, workspaceIdentity).draftCreateSource,
                    }
                  : {}),
                composer: {
                  ...recentReceipt,
                  submittedText: submittedDraftText,
                  ...(pendingDraft?.workspacePath === workspacePath
                    ? { draftId: pendingDraft.draftId }
                    : {}),
                },
              }
            : undefined,
      );
      // 首发等待预热时，闭包里的页面 lease 可能仍为空；按命令目标取得同一个投影 owner，
      // 避免漏记待投影输入造成 placeholder 闪回，也避免切页后把命令状态写进另一会话。
      const commandLease =
        targetSessionId && type !== "createSession" ? layer.acquire(targetSessionId) : null;
      try {
        if (commandLease) {
          commandLease.store.markCommandPending({
            commandId: envelope.commandId,
            type: envelope.type,
            issuedAt: envelope.issuedAt,
          });
        }
        let ack: CommandAck;
        try {
          ack =
            projectId !== undefined
              ? await sendCommand(envelope, { projectId })
              : await sendCommand(envelope);
        } catch (error) {
          if (commandLease) {
            commandLease.store.settleCommand(envelope.commandId);
          }
          if (isProviderNotReadyError(error)) {
            // provider_not_ready 在 Host getClient 前确定性拒绝，CLI 不可能已经
            // admission。unknown 查询只保留待确认状态，因此必须在此明确清除被拒绝的记录。
            pendingCommandRegistry.rejectCommand(envelope.sessionId, envelope.commandId);
          }
          recordCommandAck({
            type,
            status: "transport-error",
            reasonCode: String(error),
            at: Date.now(),
          });
          throw error;
        }
        pendingCommandRegistry.applyAck(envelope, ack);
        const editBlocked =
          ack.result?.type === "editUserQuery" && ack.result.disposition === "blocked";
        if (ack.status === "accepted") {
          acceptSelection?.();
        }
        if (
          commandLease &&
          !editBlocked &&
          requiresAcceptedInputProjection(type) &&
          (ack.status === "accepted" || ack.status === "duplicate")
        ) {
          // Bug 根因：editUserQuery 会先发布 branch cut；若 replacement user row 的 topic
          // 投影静默，UI 只剩截断结果。ACK 后必须和 sendText 一样等待权威输入投影；
          // watchdog 只重订阅，不伪造消息、不恢复旧分支，也不重放命令。
          commandLease.store.expectAcceptedInputProjection(envelope.commandId);
        }
        // 生产构建 renderer 日志关闭，ack 摘要写入有界调试缓冲供 e2e/现场 probe。
        recordCommandAck({
          type,
          status: ack.status,
          ...(ack.reasonCode ? { reasonCode: ack.reasonCode } : {}),
          revisionAtDecision: ack.revisionAtDecision,
          at: Date.now(),
        });
        if (shouldResyncForStaleAuthority(ack)) {
          // epoch/entity authority 已变化时只清 optimistic overlay 仍会继续拿旧
          // target 发命令；统一 same-sub recovery 后才能基于同代 rowId/entityId 再裁决。
          commandLease?.store?.recoverFromStaleAuthority();
        }
        // rejected/stale/failed 时若不 settle，optimistic overlay 会永久残留。
        if (
          commandLease &&
          (editBlocked || (ack.status !== "accepted" && ack.status !== "duplicate"))
        ) {
          commandLease.store.settleCommand(envelope.commandId);
        }
        if (commandLease && type === "editUserQuery") {
          // ACK 早于 replacement 时仍保留行内编辑器，避免其先收起导致额外高度变化。
          await commandLease.store.waitForEditPresentation(envelope.commandId);
        }
        return ack;
      } finally {
        commandLease?.release();
      }
    },
    [
      captureAcceptedModelSelection,
      newTaskComposerScope,
      resolveRecentScope,
      layer,
      sendCommand,
      remoteAvailable,
      sessionId,
      workspaceIdentity,
      workspacePath,
    ],
  );

  dispatchCommandRef.current = dispatchCommand;
  return {
    dispatchCommand,
    theme,
    codePreviewSettings,
    messageStreamShowReasoning,
    messageStreamShowTodos,
    handleNavigateToRow,
    handleDraftSessionCreated,
    appFollowupMode,
    snapshotRevision,
    snapshotSessionId,
    snapshotFollowupMode,
    sessionModelUnavailable,
    dismissedModelUnavailableKey,
    setDismissedModelUnavailableKey,
    openSettingsTab,
    composerSubmissionReady,
    resolveRecentScope,
    sharedSettings,
  };
}
