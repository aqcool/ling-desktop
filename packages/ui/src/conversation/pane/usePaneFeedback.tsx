import { useCallback, useEffect, useMemo } from "react";
import { isRemoteWorkspaceIdentity } from "@ling/shared";
import { logger } from "@/logger.js";
import { ConversationQueuePanel } from "@/conversation/ConversationQueuePanel.js";
import { projectPendingGuideQueue } from "@/sessions/pendingGuideProjection.js";
import { ConversationStatusPanel } from "@/conversation/ConversationStatusPanel.js";
import { pendingCommandRegistry } from "@/sessions/pendingCommandRegistry.js";
import type { LingUiError } from "@/lib/lingUiError.js";
import {
  isModelNotInRegistryError,
  type ChatErrorBannerModelConfigTarget,
} from "@/ChatErrorBanner.js";
import { setPendingSettingsSectionIntent } from "@/lib/settingsNavigation.js";
import type { resolvePaneProps } from "./resolvePaneProps.js";
import type { usePaneSession } from "./usePaneSession.js";
import type { usePanePresentation } from "./usePanePresentation.js";
import type { usePaneCommands } from "./usePaneCommands.js";
import type { usePaneNavigation } from "./usePaneNavigation.js";
import type { usePaneRuntime } from "./usePaneRuntime.js";
import type { usePaneEditing } from "./usePaneEditing.js";
import type { usePaneControls } from "./usePaneControls.js";

export function usePaneFeedback(
  paneProps: ReturnType<typeof resolvePaneProps>,
  paneSession: ReturnType<typeof usePaneSession>,
  panePresentation: ReturnType<typeof usePanePresentation>,
  paneCommands: ReturnType<typeof usePaneCommands>,
  paneNavigation: ReturnType<typeof usePaneNavigation>,
  paneRuntime: ReturnType<typeof usePaneRuntime>,
  paneEditing: ReturnType<typeof usePaneEditing>,
  paneControls: ReturnType<typeof usePaneControls>,
) {
  const {
    sessionId,
    workspaceIdentity,
    workspacePath,
    gitSummary,
    gitDirtyFileCount,
    gitWorktreeReviewSourceId,
    gitWorktreeChangeSummary,
    activeTaskChangeSummary,
    selectionSideChat,
    rootSessionId,
    onRefreshGit,
    onOpenGitReview,
    onOpenBackgroundBash,
    remoteSessionId,
    onOpenSubagentSession,
    onOpenSubagentDirectory,
    compactForRemoteControl,
  } = paneProps;
  const {
    sendSubmissionError,
    setSendSubmissionError,
    setDismissedErrorKeys,
    snapshotRef,
    workspaceKey,
    sessionCwd,
    snapshot,
    readOnly,
  } = paneSession;
  const { draftModelReadinessError, dismissDraftModelReadinessError, blockingInteractionId } =
    panePresentation;
  const {
    sessionModelUnavailable,
    dismissedModelUnavailableKey,
    setDismissedModelUnavailableKey,
    openSettingsTab,
    dispatchCommand,
    handleDraftSessionCreated,
  } = paneCommands;
  const { handleOpenSubagentSession, handleOpenSubagentDirectory } = paneNavigation;
  const { recoverableCommands, handleCancelBackgroundWork, handleStopSubagent } = paneRuntime;
  const {
    handleEdit,
    handleDeleteQueueItem,
    composerEdit,
    handleSendQueuedNow,
    handleReorderQueueItem,
    handleResumeQueue,
  } = paneEditing;
  const {
    projectedComposerError,
    controlLastErrorKey,
    retryActionsEnabled,
    isDraft,
    subagents,
    handlePauseGoal,
    handleResumeGoal,
    runtimeOffline,
    panelPendingSubagentStops,
  } = paneControls;

  // Bug 根因：当前显示哪条错误与「关闭」归谁曾在两处分别判断——渲染按「未关闭」状态取横幅，关闭处理却按
  // 原始状态分支；用户关掉模型失效横幅后，后续投影错误横幅的关闭按钮会一直落到已关闭的那条上而失效。
  // 这里把显示与关闭动作在同一处派生，两者不可能再分叉。
  const composerBanner = useMemo<{ error: LingUiError; dismiss: () => void } | null>(() => {
    if (draftModelReadinessError) {
      return { error: draftModelReadinessError, dismiss: dismissDraftModelReadinessError };
    }
    if (sendSubmissionError) {
      return { error: sendSubmissionError, dismiss: () => setSendSubmissionError(null) };
    }
    // 会话模型已失效是当前最可操作的事实（解释了发送为何被禁用），先于历史投影错误显示。
    if (sessionModelUnavailable && sessionModelUnavailable.key !== dismissedModelUnavailableKey) {
      const { error, key } = sessionModelUnavailable;
      return { error, dismiss: () => setDismissedModelUnavailableKey(key) };
    }
    // Core 残余路径（子代理、目标续跑）产生的 provider_not_found / model_not_found 与上面的横幅是同一
    // 事实、同一文案；模型仍失效时不再重复显示，避免关掉一条又弹出一条相同提示。
    const projected =
      sessionModelUnavailable &&
      projectedComposerError &&
      isModelNotInRegistryError(projectedComposerError)
        ? null
        : projectedComposerError;
    if (!projected || !controlLastErrorKey) return null;
    const key = controlLastErrorKey;
    return {
      error: projected,
      // control.lastError 是投影事实，单纯关闭 banner 不会改投影。
      // 这里只记录当前错误指纹，避免下一次 render 把同一条错误立刻重新顶回来；新错误 at/message 变化仍会显示。
      dismiss: () =>
        setDismissedErrorKeys((keys) => (keys.includes(key) ? keys : [...keys.slice(-19), key])),
    };
  }, [
    controlLastErrorKey,
    dismissDraftModelReadinessError,
    dismissedModelUnavailableKey,
    draftModelReadinessError,
    projectedComposerError,
    sendSubmissionError,
    sessionModelUnavailable,
    setSendSubmissionError,
    setDismissedErrorKeys,
    setDismissedModelUnavailableKey,
  ]);

  const composerError = composerBanner?.error ?? null;

  const retryConfigReadEnabled = false;

  const handleRetryConfigRead = useCallback(() => {
    const current = snapshotRef.current;
    if (!retryActionsEnabled || !current || current.control.canStop) return;
    const row = current.rows.window.findLast(
      (item) => item.kind === "userInput" && item.origin === "realUser",
    );
    if (!row || row.kind !== "userInput" || !row.actions?.canEdit || !row.entityId) return;
    // 配置失败时没有 assistant 行；复用权威 edit 命令重跑原输入，保留附件且不追加第二条消息。
    const text = row.text;
    void handleEdit(
      { rowId: row.rowId, entityId: row.entityId },
      text,
      row.attachments,
      "preserve",
      row.conversationQuotes,
    ).catch((error: unknown) => {
      logger.warn("[pane] 配置读取失败后重试原消息失败", { error });
    });
  }, [handleEdit, retryActionsEnabled, snapshotRef]);

  useEffect(() => {
    setSendSubmissionError(null);
    setDismissedModelUnavailableKey(null);
  }, [sessionId, setDismissedModelUnavailableKey, setSendSubmissionError]);

  const handleDismissComposerError = useCallback(() => composerBanner?.dismiss(), [composerBanner]);

  // 远端 workspace 的模型目录来自远端 Registry；本机配置保存后由 Provisioning 自动下发，
  // 因此缺模型横幅只切换措辞，配置/升级动作仍统一指向本机。
  const modelConfigTarget: ChatErrorBannerModelConfigTarget = isRemoteWorkspaceIdentity(
    workspaceIdentity ?? "",
  )
    ? "remote"
    : "local";

  const handleOpenModelSettings = useCallback(() => {
    setPendingSettingsSectionIntent("modelProvider");
    openSettingsTab();
  }, [openSettingsTab]);

  const recoverableCommand = recoverableCommands[0] ?? null;

  const handleDismissPendingRecovery = useCallback(() => {
    if (!recoverableCommand) return;
    pendingCommandRegistry.dismissRecovery(
      recoverableCommand.sessionId,
      recoverableCommand.commandId,
    );
  }, [recoverableCommand]);

  const handleResendPendingCommand = useCallback(() => {
    if (!recoverableCommand) return;
    const replay = pendingCommandRegistry.consumeReplay({
      sessionId: recoverableCommand.sessionId,
      commandId: recoverableCommand.commandId,
    });
    if (!replay) return;
    void dispatchCommand(
      replay.type,
      replay.payload,
      replay.sessionId,
      replay.baseRevision,
      undefined,
      undefined,
      undefined,
      replay.clientContext?.projectId,
      replay.clientContext?.sessionCreateSource,
      undefined,
      replay.clientContext?.taskGroupId,
    )
      .then((ack) => {
        if (
          replay.type === "createSession" &&
          (ack.status === "accepted" || ack.status === "duplicate") &&
          ack.result?.type === "createSession"
        ) {
          const originWorkspace = replay.clientContext?.workspace;
          const originWorkspaceKey =
            originWorkspace?.workspaceIdentity?.trim() || originWorkspace?.workspacePath;
          if (originWorkspaceKey && originWorkspaceKey !== workspaceKey) {
            // 防御 stale UI/旧闭包直接触发跨 workspace replay；正常入口已在 hook 过滤。
            logger.error("[pending-command] 拒绝跨 workspace 提交 createSession 恢复结果", {
              originWorkspaceKey,
              workspaceKey,
            });
            return;
          }
          return handleDraftSessionCreated(
            ack.result.sessionId,
            replay.payload.firstInput ? ack.commandId : undefined,
            replay.clientContext?.taskGroupId,
          );
        }
      })
      .catch((error) => {
        // 新 command 已先写入 registry；本次 transport 失败仍可在下次连接继续对账。
        logger.warn("[pending-command] 用户确认重发失败", error);
      });
  }, [dispatchCommand, handleDraftSessionCreated, recoverableCommand, workspaceKey]);

  // subagent 右侧 child tab 是观察视图；复用普通 SessionPane 时
  // 若仍创建 composer，会让用户误以为可以直接向 child session 继续输入。
  const statusCapsules = !isDraft ? (
    <ConversationStatusPanel
      workspacePath={workspacePath}
      gitCwd={sessionCwd}
      workspaceIdentity={workspaceIdentity}
      gitSummary={gitSummary}
      gitDirtyFileCount={gitDirtyFileCount}
      gitWorktreeReviewSourceId={gitWorktreeReviewSourceId}
      gitWorktreeChangeSummary={gitWorktreeChangeSummary}
      activeTaskChangeSummary={activeTaskChangeSummary}
      goal={selectionSideChat ? null : (snapshot?.goal ?? null)}
      plan={snapshot?.plan ?? null}
      backgroundWorks={snapshot?.backgroundWorks ?? []}
      runningSubagents={subagents.running}
      endedSubagents={subagents.ended}
      completedActivityCount={snapshot?.completedActivityCount}
      activitySummaryDismissed={snapshot?.activitySummaryDismissed}
      endedSubagentCount={subagents.endedTotal}
      rootSessionId={rootSessionId ?? sessionId ?? undefined}
      parentSessionId={sessionId ?? undefined}
      onRefreshGit={onRefreshGit}
      onOpenGitReview={onOpenGitReview}
      onPauseGoal={
        !readOnly && !selectionSideChat && snapshot?.availability.pauseGoal.allowed
          ? handlePauseGoal
          : undefined
      }
      onResumeGoal={
        !readOnly && !selectionSideChat && snapshot?.availability.resumeGoal.allowed
          ? handleResumeGoal
          : undefined
      }
      onOpenBackgroundBash={
        onOpenBackgroundBash && sessionId
          ? (work) =>
              onOpenBackgroundBash({
                workspacePath,
                workspaceIdentity: workspaceIdentity ?? undefined,
                remoteSessionId: remoteSessionId ?? undefined,
                rootSessionId: rootSessionId ?? sessionId,
                sessionId,
                workId: work.workId,
                title: work.title,
              })
          : undefined
      }
      onCancelBackgroundWork={readOnly || runtimeOffline ? undefined : handleCancelBackgroundWork}
      onStopSubagent={readOnly || runtimeOffline ? undefined : handleStopSubagent}
      timersPaused={runtimeOffline}
      pendingSubagentStops={panelPendingSubagentStops}
      onOpenSubagentSession={onOpenSubagentSession ? handleOpenSubagentSession : undefined}
      onOpenSubagentDirectory={
        onOpenSubagentDirectory && !compactForRemoteControl
          ? handleOpenSubagentDirectory
          : undefined
      }
    />
  ) : null;

  const pendingGuideProjection = snapshot ? projectPendingGuideQueue(snapshot.queue) : null;

  // 子组件返回 null 不会让 React 元素变成假值；用同一可见队列控制内容和阻塞态外层留白。
  const visibleQueue = pendingGuideProjection?.visibleQueue ?? snapshot?.queue;

  const queueNode =
    sessionId && visibleQueue && visibleQueue.items.length > 0 ? (
      <ConversationQueuePanel
        key="conversation-queue"
        queue={visibleQueue}
        standalone={Boolean(blockingInteractionId)}
        onDeleteItem={handleDeleteQueueItem}
        onEditItem={composerEdit.beginQueueItemEdit}
        pendingEditQueueItemId={composerEdit.pendingLockQueueItemId}
        editorId={composerEdit.editorId}
        activeEditQueueItemId={
          composerEdit.editSession?.target.kind === "queueItem"
            ? composerEdit.editSession.target.queueItemId
            : null
        }
        activeEditLockConfirmed={composerEdit.editSession?.lockConfirmed ?? false}
        onReleaseEditLock={composerEdit.releaseQueueItemEditLock}
        onFocusEditInComposer={composerEdit.requestEditFocus}
        onSendNow={handleSendQueuedNow}
        onMoveItem={handleReorderQueueItem}
        onResume={handleResumeQueue}
      />
    ) : null;
  return {
    statusCapsules,
    queueNode,
    composerError,
    handleDismissComposerError,
    retryConfigReadEnabled,
    handleRetryConfigRead,
    handleOpenModelSettings,
    modelConfigTarget,
    recoverableCommand,
    handleResendPendingCommand,
    handleDismissPendingRecovery,
    pendingGuideProjection,
  };
}
