import { useCallback, useMemo, useRef } from "react";
import type {
  AttachmentRef,
  CommandAck,
  ConversationRowTarget,
} from "@ling/shared/ling-protocol-v4";
import { logger } from "@/logger.js";
import { toast } from "@/components/ui/toast.js";
import { type ComposerSubmissionConfig } from "@/composer/composerSubmissionConfig.js";
import {
  type ConversationComposerSendOptions,
  type ConversationComposerSendResult,
} from "@/composer/ConversationComposer.js";
import {
  composerEditSessionKey,
  getComposerEditSession,
  useComposerEditMode,
  useComposerEditStore,
  type ComposerEditSession,
  useQueueConfigApplyPrompt,
} from "@/composer-edit-mode/index.js";
import { createCommandEnvelope } from "@/transport/commandFactory.js";
import { formatManagedWorktreeError } from "@/managed-worktrees/index.js";
import { pendingCommandRegistry } from "@/sessions/pendingCommandRegistry.js";
import { composerEditQueueKindMismatch, createDraftConfigReader } from "./paneSupport.js";
import type { resolvePaneProps } from "./resolvePaneProps.js";
import type { usePaneSession } from "./usePaneSession.js";
import type { usePanePresentation } from "./usePanePresentation.js";
import type { usePaneCommands } from "./usePaneCommands.js";
import type { usePaneRuntime } from "./usePaneRuntime.js";
import type { usePaneSubmission } from "./usePaneSubmission.js";

export function usePaneEditing(
  paneProps: ReturnType<typeof resolvePaneProps>,
  paneSession: ReturnType<typeof usePaneSession>,
  panePresentation: ReturnType<typeof usePanePresentation>,
  paneCommands: ReturnType<typeof usePaneCommands>,
  paneRuntime: ReturnType<typeof usePaneRuntime>,
  paneSubmission: ReturnType<typeof usePaneSubmission>,
) {
  const { sessionId, onSessionCreated, workspacePath, workspaceIdentity, remoteSessionId } =
    paneProps;
  const {
    snapshotRef,
    intl,
    baseWorkspaceServices,
    viewWorktreeCreation,
    workspaceKey,
    snapshot,
    composerDraftStateRef,
    composerTextRef,
    runtimeReady,
    attachmentRead,
    composerEditWorkspaceModeRef,
    setComposerEditSubmitRequest,
  } = paneSession;
  const { draftConfigRef, createSubmissionFromComposer, keepEditConfigOnExit } = panePresentation;
  const { dispatchCommand } = paneCommands;
  const { sendTextRef } = paneRuntime;
  const { focusTimelineToLatest, sendComposerText } = paneSubmission;

  const handleFork = useCallback(
    (target: ConversationRowTarget) => {
      const current = snapshotRef.current;
      if (!sessionId || current === null) return;
      // forkAssistant 是 CAS 命令：baseRevision 取当前投影 revision。
      void dispatchCommand(
        "forkAssistant",
        { target },
        sessionId,
        current.revision,
        current.logEpoch,
      ).then(
        (ack) => {
          if (ack.status !== "accepted" && ack.status !== "duplicate") {
            // 失败 ACK 也是正常 RPC 返回；只写开发日志会让生产端看起来点击无反应。
            logger.lifecycle.warn("[pane] fork 被拒绝", {
              sessionId,
              status: ack.status,
              reasonCode: ack.reasonCode,
            });
            toast(intl.formatMessage({ id: "chat.message.fork.failed" }));
            return;
          }
          if (ack.result?.type === "forkAssistant") {
            // 原地切到 child session（与新建会话同一选择路径）。
            onSessionCreated?.(ack.result.sessionId);
          }
        },
        (error: unknown) => {
          logger.lifecycle.warn("[pane] fork 请求失败", { sessionId, error });
          toast(intl.formatMessage({ id: "chat.message.fork.failed" }));
        },
      );
    },
    [dispatchCommand, intl, onSessionCreated, sessionId, snapshotRef],
  );

  const handleForkToWorktree = useCallback(
    (target: ConversationRowTarget) => {
      const current = snapshotRef.current;
      const service = baseWorkspaceServices.managedWorktreeService;
      if (!sessionId || current === null || !service) return;
      // 与原地分叉同一 CAS 语义；Host 建 worktree、预留子任务并注入 targetCwd 后转发给项目 CLI。
      const envelope = createCommandEnvelope({
        type: "forkAssistant",
        sessionId,
        payload: { target } as never,
        baseRevision: current.revision,
        ...(current.logEpoch ? { baseLogEpoch: current.logEpoch } : {}),
      });
      void service.forkToWorktree({ workspacePath, envelope }).then(
        (result) => {
          if (!result.ok) {
            toast(formatManagedWorktreeError(intl, result.error.code));
            return;
          }
          // 主区切到创建记录；子任务启动后由 Shell 的 settlement 处理打开（§3.6）。
          viewWorktreeCreation(workspacePath, result.creationId, workspaceIdentity);
        },
        (error: unknown) => {
          logger.warn("[pane] fork 到 worktree 失败", { error });
          toast(formatManagedWorktreeError(intl, error));
        },
      );
    },
    [
      baseWorkspaceServices.managedWorktreeService,
      intl,
      sessionId,
      viewWorktreeCreation,
      workspaceIdentity,
      workspacePath,
      snapshotRef,
    ],
  );

  const handleEdit = useCallback(
    async (
      target: ConversationRowTarget,
      newText: string,
      attachments?: readonly AttachmentRef[],
      workspaceMode: "preserve" | "rewind" = "preserve",
      conversationQuotes?: import("@ling/shared").ConversationSelectionText[],
      submission?: ComposerSubmissionConfig | null,
    ) => {
      const current = snapshotRef.current;
      if (!sessionId || current === null) return false;
      if (
        !newText.trim() &&
        (!attachments || attachments.length === 0) &&
        !conversationQuotes?.length
      ) {
        logger.warn("[pane] edit 跳过：编辑内容为空且无附件");
        return false;
      }
      const latest = snapshotRef.current;
      if (!latest || latest.sessionId !== sessionId) return false;
      const ack = await dispatchCommand(
        "editUserQuery",
        {
          target,
          newText,
          workspaceMode,
          conversationQuotes,
          // editUserQuery 的 attachments 缺省表示保留 canonical 原附件；
          // 只有显式透传 []，CLI 才能区分“用户删除全部”与“调用方未修改附件”。
          ...(attachments ? { attachments: [...attachments] } : {}),
          // composer 编辑态复用普通发送的工具栏：本次重跑使用编辑时的模型/模式/Plan。
          ...(submission
            ? {
                modelSelection: submission.modelSelection,
                mode: submission.mode,
                planEnabled: submission.planEnabled,
              }
            : {}),
        },
        sessionId,
        latest.revision,
        latest.logEpoch,
        undefined,
      );
      if (ack.status !== "accepted" && ack.status !== "duplicate") {
        logger.warn(`[pane] edit 被拒绝: ${ack.status} ${ack.reasonCode ?? ""}`);
        return false;
      }
      // fork ACK 只做旧协议解码兼容；新 edit 永不导航 child。blocked 由行内冲突弹窗处理。
      return ack;
    },
    [dispatchCommand, sessionId, snapshotRef],
  );

  const readComposerDraftConfig = useMemo(
    () => createDraftConfigReader(draftConfigRef),
    [draftConfigRef],
  );

  const dispatchComposerEditCommand = useCallback(
    (
      type: "lockQueueItemEdit" | "releaseQueueItemEdit",
      payload: Record<string, unknown>,
      targetSessionId: string,
    ) => dispatchCommand(type, payload, targetSessionId),
    [dispatchCommand],
  );

  const composerEdit = useComposerEditMode({
    sessionId,
    workspacePath,
    workspaceIdentity,
    workspaceKey,
    remoteSessionId: remoteSessionId ?? undefined,
    snapshot,
    snapshotRef,
    composerDraftStateRef,
    composerTextRef,
    readCurrentDraftConfig: readComposerDraftConfig,
    readAttachment: runtimeReady ? attachmentRead : undefined,
    dispatchCommand: dispatchComposerEditCommand,
    intl,
  });

  const composerEditInvalidReasonRef = useRef(composerEdit.invalidReason);

  composerEditInvalidReasonRef.current = composerEdit.invalidReason;

  const { finishEdit: finishComposerEdit, editorId: composerEditorId } = composerEdit;

  const readQueueItems = useCallback(
    () => (snapshotRef.current?.sessionId === sessionId ? snapshotRef.current.queue.items : null),
    [sessionId, snapshotRef],
  );

  const promptApplyEditConfigToQueue = useQueueConfigApplyPrompt({
    sessionId,
    readQueueItems,
    dispatchCommand,
  });

  /**
   * composer 编辑态的发送路由（docs/ui/composer-edit-mode.md）：发送按钮与 Enter 不变，
   * 只把提交改投 editUserQuery / editQueueItem。返回 blocked 让 composer 保留编辑内容。
   */
  const submitComposerEdit = useCallback(
    async (
      editSession: ComposerEditSession,
      text: string,
      options?: ConversationComposerSendOptions,
    ): Promise<ConversationComposerSendResult> => {
      const workspaceMode = composerEditWorkspaceModeRef.current;
      composerEditWorkspaceModeRef.current = "preserve";
      const current = snapshotRef.current;
      if (!sessionId || current === null) return "blocked";
      const submission =
        options?.submission === undefined ? createSubmissionFromComposer() : options.submission;
      // composer 展示的就是完整附件列表：显式提交完整数组，[] 表示用户删除了全部附件。
      const attachments = options?.attachments ?? [];
      const editKey = composerEditSessionKey(workspaceKey, sessionId);
      if (editSession.target.kind === "userQuery") {
        const result = await handleEdit(
          { rowId: editSession.target.rowId, entityId: editSession.target.entityId },
          text,
          attachments,
          workspaceMode,
          // 引用缺省会让 CLI 回退到原消息的引用；编辑态展示的是完整列表，必须显式提交。
          options?.conversationQuotes ?? [],
          submission,
        );
        if (result === false) {
          toast(intl.formatMessage({ id: "chat.composerEdit.saveFailed" }));
          return "blocked";
        }
        if (
          result.result?.type === "editUserQuery" &&
          result.result.disposition === "blocked" &&
          result.result.preview
        ) {
          // 「对话 + 文件重置」遇到文件冲突：保持编辑态，由冲突对话框决定是否只重置对话。
          useComposerEditStore
            .getState()
            .update(editKey, { conflictPreview: result.result.preview });
          return "blocked";
        }
        // 编辑态在 composer 结算（附件 adopt）后由 onSubmissionSettled 退出。
        focusTimelineToLatest();
        if (submission) promptApplyEditConfigToQueue(submission);
        return "sent";
      }
      const kindMismatch = composerEditQueueKindMismatch(editSession.inputKind, text);
      if (kindMismatch) {
        toast(intl.formatMessage({ id: `chat.composerEdit.kindMismatch.${kindMismatch}` }));
        return "blocked";
      }
      const ack = await dispatchCommand(
        "editQueueItem",
        {
          queueItemId: editSession.target.queueItemId,
          newText: text,
          editorId: composerEditorId,
          attachments: [...attachments],
          // composer 展示的是完整引用列表：显式提交，[] 表示用户移除了全部会话引用。
          conversationQuotes: options?.conversationQuotes ?? [],
          ...(submission
            ? {
                modelSelection: submission.modelSelection,
                mode: submission.mode,
                planEnabled: submission.planEnabled,
              }
            : {}),
        },
        // Bug 根因：曾按 CAS 携带 baseRevision；运行中 revision 持续递增，提交被 staleRevision
        // 拒绝后编辑态无法退出（goal 队列 E2E 并发跑时复现）。并发保护改由 CLI 编辑锁承担。
        sessionId,
      );
      if (ack.status === "accepted" || ack.status === "duplicate") {
        if (submission) promptApplyEditConfigToQueue(submission, editSession.target.queueItemId);
        return "sent";
      }
      logger.warn(`[pane] editQueueItem 被拒绝: ${ack.status} ${ack.reasonCode ?? ""}`);
      // noop / lockLost 由投影驱动状态条进入失效态；其余失败提示重试，编辑内容都保留。
      if (ack.status !== "noop" && ack.reasonCode !== "guard.queueEditLockLost") {
        toast(intl.formatMessage({ id: "chat.composerEdit.saveFailed" }));
      }
      return "blocked";
    },
    [
      composerEditorId,
      createSubmissionFromComposer,
      dispatchCommand,
      focusTimelineToLatest,
      handleEdit,
      intl,
      promptApplyEditConfigToQueue,
      sessionId,
      workspaceKey,
      snapshotRef,
      composerEditWorkspaceModeRef,
    ],
  );

  const handleSendText = useCallback(
    async (
      text: string,
      options?: ConversationComposerSendOptions,
    ): Promise<ConversationComposerSendResult> => {
      const editSession = sessionId
        ? getComposerEditSession(composerEditSessionKey(workspaceKey, sessionId))
        : undefined;
      if (editSession && composerEditInvalidReasonRef.current === null) {
        return submitComposerEdit(editSession, text, options);
      }
      // 失效态的发送是普通新消息；结算后同样由 onSubmissionSettled 退出编辑态并恢复原草稿。
      return sendComposerText(text, options);
    },
    [sendComposerText, sessionId, submitComposerEdit, workspaceKey],
  );

  const handleComposerSubmissionSettled = useCallback(
    (scopeId: string) => {
      if (!sessionId) return;
      const editSession = getComposerEditSession(composerEditSessionKey(workspaceKey, sessionId));
      // 只结束本次提交所属的编辑；提交期间已切换到另一编辑目标时保持新编辑态。
      if (editSession?.scopeId !== scopeId) return;
      // 提交成功：回到原草稿时保留编辑态的模型与 mode（docs/ui/composer-edit-mode.md）。
      keepEditConfigOnExit(scopeId);
      finishComposerEdit();
    },
    [finishComposerEdit, keepEditConfigOnExit, sessionId, workspaceKey],
  );

  sendTextRef.current = handleSendText;

  const handleComposerEditRewindWorkspace = useCallback(() => {
    composerEditWorkspaceModeRef.current = "rewind";
    setComposerEditSubmitRequest((request) => request + 1);
  }, [composerEditWorkspaceModeRef, setComposerEditSubmitRequest]);

  const handleComposerEditConflictConversationOnly = useCallback(() => {
    if (sessionId) {
      useComposerEditStore
        .getState()
        .update(composerEditSessionKey(workspaceKey, sessionId), { conflictPreview: undefined });
    }
    composerEditWorkspaceModeRef.current = "preserve";
    setComposerEditSubmitRequest((request) => request + 1);
  }, [sessionId, workspaceKey, composerEditWorkspaceModeRef, setComposerEditSubmitRequest]);

  const handleComposerEditConflictOpenChange = useCallback(
    (open: boolean) => {
      if (open || !sessionId) return;
      useComposerEditStore
        .getState()
        .update(composerEditSessionKey(workspaceKey, sessionId), { conflictPreview: undefined });
    },
    [sessionId, workspaceKey],
  );

  const dispatchRetryTurn = useCallback(
    async (target: ConversationRowTarget): Promise<CommandAck> => {
      const current = snapshotRef.current;
      if (!sessionId || current === null) {
        throw new Error("retryTurn 缺少当前 session 投影");
      }
      // retryTurn 是 CAS 命令：baseRevision 取当前投影 revision。
      return dispatchCommand(
        "retryTurn",
        { target },
        sessionId,
        current.revision,
        current.logEpoch,
      );
    },
    [dispatchCommand, sessionId, snapshotRef],
  );

  const handleRetry = useCallback(
    (target: ConversationRowTarget) => {
      void dispatchRetryTurn(target)
        .then((ack) => {
          if (ack.status !== "accepted") {
            logger.warn(`[pane] retry 被拒绝: ${ack.status} ${ack.reasonCode ?? ""}`);
          }
        })
        .catch((error: unknown) => {
          logger.warn("[pane] retry 提交失败", {
            error: error instanceof Error ? error.message : String(error),
          });
        });
    },
    [dispatchRetryTurn],
  );

  const handleAssistantFeedback = useCallback(
    async (
      target: ConversationRowTarget,
      feedback: "like" | "dislike" | null,
    ): Promise<boolean> => {
      const current = snapshotRef.current;
      if (!sessionId || current === null) return false;
      const ack = await dispatchCommand(
        "setAssistantFeedback",
        { target, feedback },
        sessionId,
        current.revision,
        current.logEpoch,
      );
      const accepted = ack.status === "accepted" || ack.status === "duplicate";
      if (!accepted) {
        logger.warn(`[pane] assistant 反馈被拒绝: ${ack.status} ${ack.reasonCode ?? ""}`);
      }
      return accepted;
    },
    [dispatchCommand, sessionId, snapshotRef],
  );

  const handleDeleteQueueItem = useCallback(
    (queueItemId: string) => {
      const current = snapshotRef.current;
      if (!sessionId || current === null) return;
      const sourceCommandId = current.queue.items.find(
        (item) => item.queueItemId === queueItemId,
      )?.sourceCommandId;
      void dispatchCommand("deleteQueueItem", { queueItemId }, sessionId, current.revision).then(
        (ack) => {
          if (ack.status !== "accepted" && ack.status !== "noop") {
            logger.warn(`[pane] deleteQueueItem 被拒绝: ${ack.status} ${ack.reasonCode ?? ""}`);
            return;
          }
          if (sourceCommandId) pendingCommandRegistry.settle(sessionId, sourceCommandId);
        },
      );
    },
    [dispatchCommand, sessionId, snapshotRef],
  );

  const handleSendQueuedNow = useCallback(
    (queueItemId: string) => {
      const current = snapshotRef.current;
      if (!sessionId || current === null) return;
      // 用户明确点击“立即发送”时，视觉意图等价于点击“滚动到底部”；command 的
      // reserve/stop/promote 生命周期仍由 CLI 裁决，不把滚动状态混入协议。
      focusTimelineToLatest();
      void dispatchCommand("sendQueuedNow", { queueItemId }, sessionId, current.revision).then(
        (ack) => {
          if (!ack) return;
          if (ack.status !== "accepted" && ack.status !== "noop") {
            logger.warn(`[pane] sendQueuedNow 被拒绝: ${ack.status} ${ack.reasonCode ?? ""}`);
          }
        },
      );
    },
    [dispatchCommand, focusTimelineToLatest, sessionId, snapshotRef],
  );

  const handleReorderQueueItem = useCallback(
    (queueItemId: string, beforeQueueItemId: string | null) => {
      const current = snapshotRef.current;
      if (!sessionId || current === null) return;
      void dispatchCommand(
        "reorderQueueItem",
        { queueItemId, beforeQueueItemId },
        sessionId,
        current.revision,
      ).then((ack) => {
        if (ack.status !== "accepted" && ack.status !== "noop") {
          logger.warn(`[pane] reorderQueueItem 被拒绝: ${ack.status} ${ack.reasonCode ?? ""}`);
        }
      });
    },
    [dispatchCommand, sessionId, snapshotRef],
  );

  const handleResumeQueue = useCallback(async () => {
    const current = snapshotRef.current;
    if (!sessionId || !current || current.queue.autoDrain || current.queue.items.length === 0) {
      return;
    }
    const ack = await dispatchCommand(
      "setAutoDrain",
      { autoDrain: true },
      sessionId,
      current.revision,
    );
    if (ack.status !== "accepted" && ack.status !== "noop") {
      logger.warn(`[pane] 恢复暂停队列被拒绝: ${ack.status} ${ack.reasonCode ?? ""}`);
    }
  }, [dispatchCommand, sessionId, snapshotRef]);
  return {
    handleForkToWorktree,
    handleEdit,
    handleDeleteQueueItem,
    composerEdit,
    handleSendQueuedNow,
    handleReorderQueueItem,
    handleResumeQueue,
    handleSendText,
    handleComposerSubmissionSettled,
    handleComposerEditRewindWorkspace,
    handleComposerEditConflictOpenChange,
    handleComposerEditConflictConversationOnly,
    handleFork,
    handleRetry,
    handleAssistantFeedback,
  };
}
