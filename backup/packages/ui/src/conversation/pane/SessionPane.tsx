import { SuggestionPreviewScope } from "@/components/kokonutui/ai-suggestions.js";
import { GitBranchActionsHost } from "@/GitBranchSwitcher.js";
import { useSubagents } from "@/hooks/useSubagents.js";
import { ToolPresentationCapabilitiesProvider } from "@/ToolCallBlocks/presentationCapabilities.js";
import { useCallback, useMemo, useRef } from "react";
import { TaskMonitorPanel } from "@/task-monitor/TaskMonitorPanel.js";
import AIUpload from "@/components/kokonutui/ai-upload.js";
import { isRemoteWorkspaceIdentity, LING_AGENT_PROVIDER } from "@ling/shared";
import { TID_CHAT_EMPTY, TID_V4_SESSION_PANE, testId } from "@ling/shared/test-ids";
import { useBindTaskMonitor } from "@/task-monitor/TaskMonitorSource.js";
import { PluginUiSessionProvider } from "@/plugin-ui/index.js";
import { cn } from "@/components/lib/utils.js";
import { composerScopeKey } from "@/sessions/composerDraftStore.js";
import { ConversationComposer } from "@/composer/ConversationComposer.js";
import { ComposerEditBar } from "@/composer-edit-mode/index.js";
import { ConversationFileRewindDialog } from "@/conversation/ConversationFileRewindDialog.js";
import { ConversationDraftEmptyState } from "@/composer/ConversationDraftEmptyState.js";
import { ConversationDraftSuggestedPromptsContainer } from "@/composer/ConversationDraftSuggestedPromptsContainer.js";
import { ConversationHeader } from "@/conversation/ConversationHeader.js";
import { PendingCommandRecoveryBanner } from "@/conversation/PendingCommandRecoveryBanner.js";
import { ComposerStatusRow } from "@/conversation/ConversationStatusPanel.js";
import { SessionSubscriptionErrorPanel } from "@/conversation/SessionSubscriptionErrorPanel.js";
import { ConversationTimeline } from "@/conversation/ConversationTimeline.js";
import { ConversationBottomDockTransition } from "@/conversation/ConversationBottomDockTransition.js";
import {
  hasOlderRows,
  requiresAcceptedInputProjection,
} from "@/sessions/conversationProjectionStore.js";
import { ForkDestinationContext } from "@/managed-worktrees/index.js";
import { InteractionDialogs } from "@/conversation/InteractionDialogs.js";
import { type SessionPaneProps, createAgentPresentationCapabilities } from "./paneSupport.js";
import { resolvePaneProps } from "./resolvePaneProps.js";
import { usePaneSession } from "./usePaneSession.js";
import { usePanePresentation } from "./usePanePresentation.js";
import { usePaneCommands } from "./usePaneCommands.js";
import { usePaneNavigation } from "./usePaneNavigation.js";
import { usePaneRuntime } from "./usePaneRuntime.js";
import { usePaneSubmission } from "./usePaneSubmission.js";
import { usePaneEditing } from "./usePaneEditing.js";
import { usePaneConfiguration } from "./usePaneConfiguration.js";
import { usePaneControls } from "./usePaneControls.js";
import { usePaneFeedback } from "./usePaneFeedback.js";

/**
 * 单 pane 竖切：订阅 → 渲染 rows → composer 发送 / stop（06-ui §SessionPane）。
 *
 * React 性能（vercel-react-best-practices）：
 * - 叶子组件（Header/Timeline/QueuePanel/InputControls/Composer/GoalBanner）均 memo；
 * - 长期回调通过独立工厂或 useCallback 复用，且不依赖高频 snapshot——snapshot/composer 文本经 ref 读取，
 *   使回调在流式增量期间保持稳定引用，避免把新函数灌进 memo 子组件触发无谓重渲染；
 * - 模型表单的本地输入 state 下沉到对应子组件，输入时不牵动整个 pane。
 */

export function SessionPane(props: SessionPaneProps) {
  const paneProps = resolvePaneProps(props);
  const paneSession = usePaneSession(paneProps);
  const closeMonitor = useBindTaskMonitor(paneProps, paneSession.lease);
  const attachmentPickerRef = useRef<(() => void) | null>(null);
  const panePresentation = usePanePresentation(paneProps, paneSession);
  const paneCommands = usePaneCommands(paneProps, paneSession, panePresentation);
  const paneNavigation = usePaneNavigation(paneProps, paneSession, panePresentation, paneCommands);
  const paneRuntime = usePaneRuntime(
    paneProps,
    paneSession,
    panePresentation,
    paneCommands,
    paneNavigation,
  );
  const paneSubmission = usePaneSubmission(
    paneProps,
    paneSession,
    panePresentation,
    paneCommands,
    paneNavigation,
    paneRuntime,
  );
  const paneEditing = usePaneEditing(
    paneProps,
    paneSession,
    panePresentation,
    paneCommands,
    paneRuntime,
    paneSubmission,
  );
  const paneConfiguration = usePaneConfiguration(
    paneProps,
    paneSession,
    panePresentation,
    paneCommands,
    paneRuntime,
    paneSubmission,
  );
  const paneControls = usePaneControls(
    paneProps,
    paneSession,
    panePresentation,
    paneCommands,
    paneRuntime,
    paneEditing,
  );
  const paneFeedback = usePaneFeedback(
    paneProps,
    paneSession,
    panePresentation,
    paneCommands,
    paneNavigation,
    paneRuntime,
    paneEditing,
    paneControls,
  );
  const {
    sessionId,
    draftComposerHeader,
    focused,
    isDesktop,
    compactForRemoteControl,
    remoteSessionId,
    workspaceIdentity,
    workspacePath,
    provider,
    onOpenCodeViewer,
    selectionSideChat,
    paneId,
    onClosePane,
    workspaceBadge,
    conversationFindQuery,
    conversationFindActiveIndex,
    conversationFindNavigationRequestId,
    onConversationFindMatchStateChange,
    searchResultHighlightRequest,
    onSearchResultHighlightDone,
    gitSummary,
    gitDirtyFileCount,
    onRefreshGit,
  } = paneProps;
  const {
    readOnly,
    snapshot,
    state,
    newTaskComposerScope,
    runtimeReady,
    recoveringDraft,
    sessionWorktreeRoot,
    sessionCwd,
    attachmentPut,
    onRuntimeRestart,
    onRuntimeLifecycle,
    composerEditSubmitRequest,
    handleDropTargetControllerChange,
    readOnlyReason,
    lease,
    paneRef,
    effectiveDropTargetController,
    intl,
    conversationLayoutContainerRef,
    remoteAvailable,
    timelineScrollToBottomRef,
    timelineScrollToQueryRef,
    isMobileTextInputViewport,
    lingAgentService,
    workspaceKey,
  } = paneSession;
  const {
    blockingInteractionId,
    draftConfig,
    composerDraft,
    composerDraftScopeToken,
    replaceComposerDraft,
    draftProjectReady,
    stageComposerContent,
    captureComposerContentLifecycleCommit,
    captureComposerSubmissionDraftTransaction,
    updateComposerContent,
    persistComposerContent,
    createSubmissionFromComposer,
    isFloatingPresentation,
    floatingTurnRunning,
    floatingLatestTurnSummary,
    composerTextInsertRequest,
    handleExternalTextInsertApplied,
    modelSelectionDisplayView,
    modelSelectionRead,
    composerEditScopeId,
    timelineScrollMemoryKey,
    panePresentation: presentation,
    handleFloatingLatestTurnSummaryChange,
    selectionSideActionBlocked,
  } = panePresentation;
  const { composerSubmissionReady, resolveRecentScope, sharedSettings } = paneCommands;
  const { appSlashCommands, handleAddSelectionToCurrentTask, handleOpenSelectionSideConversation } =
    paneNavigation;
  const { effectiveSessionId, draftRuntimeRebuilding, pluginUiRuntimeReady, rowContext } =
    paneRuntime;
  const { handleComposerDraftStateChange, handleComposerTextChange, dispatchSendText } =
    paneSubmission;
  const {
    composerEdit,
    handleSendText,
    handleComposerSubmissionSettled,
    handleComposerEditRewindWorkspace,
    handleComposerEditConflictOpenChange,
    handleComposerEditConflictConversationOnly,
    handleFork,
    handleRetry,
    handleAssistantFeedback,
  } = paneEditing;
  const {
    modelSelectionPending,
    handleSelectModel,
    handleSelectThought,
    handleSwitchMode,
    handleRecoverCustomModelSelection,
    handleSendCompressionCommand,
  } = paneConfiguration;
  const {
    selectionCommentSupported,
    isDraft,
    ownsComposerKeyboardShortcut,
    connecting,
    handleStopFromButton,
    handleRetrySubscribe,
    runtimeExitBanner,
    initialDraftConfigForDiagnostics,
    subagents,
    controlLastError,
    errored,
    forkDestinationValue,
    timelineRows,
    timelineSnapshot,
    forkActionsEnabled,
    retryActionsEnabled,
    editActionsEnabled,
    handleLoadOlder,
    handleLoadAllOlder,
  } = paneControls;
  const {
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
  } = paneFeedback;

  const composerNode = readOnly ? null : (
    <ConversationComposer
      taskRunning={
        state.status === "live" &&
        sessionId !== null &&
        snapshot?.sessionId === sessionId &&
        snapshot.control.phase === "running"
      }
      attachmentPickerRef={attachmentPickerRef}
      statusContent={statusCapsules}
      queueContent={blockingInteractionId ? null : queueNode}
      key="conversation-composer"
      // Snapshot 仍服务用量、路由与运行态；工具栏的 mode/model 只读下方 Composer Draft。
      snapshot={snapshot}
      inputPending={state.optimisticCommands.some((command) =>
        requiresAcceptedInputProjection(command.type),
      )}
      lifecycle={state.lifecycle}
      sessionId={sessionId}
      selectionCommentEnabled={selectionCommentSupported}
      // 草稿 taskId 仍为 null，但 prewarm 已经拥有独立 AgentRuntime。
      // 只给 Skill catalog 下发 effective id，避免 UI 扫到 prewarm runtime 尚未加载的新 Skill。
      skillCatalogSessionId={effectiveSessionId}
      pluginUiSessionId={effectiveSessionId}
      draftMode={isDraft}
      draftConfig={draftConfig}
      composerDraft={composerDraft}
      composerDraftScopeToken={composerDraftScopeToken}
      rootDraftScopeKey={composerScopeKey(newTaskComposerScope)}
      replaceComposerDraft={replaceComposerDraft}
      modelSelectionPending={modelSelectionPending}
      submissionReady={
        draftProjectReady &&
        composerSubmissionReady &&
        runtimeReady &&
        !recoveringDraft &&
        !modelSelectionPending
      }
      stageComposerContent={stageComposerContent}
      captureComposerContentLifecycleCommit={captureComposerContentLifecycleCommit}
      captureComposerSubmissionDraftTransaction={captureComposerSubmissionDraftTransaction}
      updateComposerContent={updateComposerContent}
      persistComposerContent={persistComposerContent}
      createSubmissionFromComposer={createSubmissionFromComposer}
      // 完整视图浮窗默认是一条输入框：草稿项目栏不进入浮窗，切到对话 tab 再选择项目。
      contextHeader={isDraft && !isFloatingPresentation ? draftComposerHeader : undefined}
      centered={isDraft}
      layout={isFloatingPresentation ? "inline" : "stacked"}
      workingDurationMs={
        floatingTurnRunning ? floatingLatestTurnSummary?.workDurationMs : undefined
      }
      blockingRequestId={blockingInteractionId}
      listenAddToChatEvents={focused}
      externalTextInsertRequest={focused && sessionId === null ? composerTextInsertRequest : null}
      onExternalTextInsertApplied={handleExternalTextInsertApplied}
      autoFocusEnabled={focused}
      ownsKeyboardShortcut={ownsComposerKeyboardShortcut}
      disabled={
        connecting || draftRuntimeRebuilding || composerEdit.pendingLockQueueItemId !== null
      }
      localPiModes={
        isDesktop &&
        !compactForRemoteControl &&
        !remoteSessionId &&
        !isRemoteWorkspaceIdentity(workspaceIdentity ?? "")
      }
      isWebRemoteControl={compactForRemoteControl}
      workspacePath={workspacePath}
      workspaceIdentity={workspaceIdentity}
      worktreeCwd={sessionWorktreeRoot ? sessionCwd : undefined}
      remoteSessionId={remoteSessionId ?? undefined}
      modelSelectionView={modelSelectionDisplayView}
      modelSelectionState={modelSelectionRead.state}
      modelSelectionReload={modelSelectionRead.reload}
      modelSelectionRefresh={modelSelectionRead.refresh}
      attachmentSessionId={effectiveSessionId}
      attachmentPut={attachmentPut}
      onRuntimeRestart={onRuntimeRestart}
      onRuntimeLifecycle={onRuntimeLifecycle}
      provider={provider}
      onSendText={handleSendText}
      onDraftStateChange={handleComposerDraftStateChange}
      onTextChange={handleComposerTextChange}
      onSubmissionSettled={handleComposerSubmissionSettled}
      draftScopeId={composerEditScopeId}
      editFocusRequest={composerEdit.editSession?.focusRequest ?? 0}
      editSubmitRequest={composerEditSubmitRequest}
      editBar={
        composerEdit.editSession ? (
          <ComposerEditBar
            target={composerEdit.editSession.target}
            invalidReason={composerEdit.invalidReason}
            workspaceRewind={composerEdit.editSession.workspaceRewind}
            submitting={state.optimisticCommands.some(
              (command) => command.type === "editUserQuery" || command.type === "editQueueItem",
            )}
            onRewindWorkspace={handleComposerEditRewindWorkspace}
            onCancel={composerEdit.cancelEdit}
          />
        ) : undefined
      }
      onStop={handleStopFromButton}
      onSelectModel={handleSelectModel}
      onSelectThought={handleSelectThought}
      onSwitchMode={handleSwitchMode}
      onRecoverCustomModelSelection={handleRecoverCustomModelSelection}
      onSendCompressionCommand={handleSendCompressionCommand}
      error={composerError}
      onDismissError={handleDismissComposerError}
      onRetryInitialization={handleRetrySubscribe}
      onRetryError={retryConfigReadEnabled ? handleRetryConfigRead : undefined}
      onOpenModelSettings={handleOpenModelSettings}
      modelConfigTarget={modelConfigTarget}
      onOpenCodeViewer={onOpenCodeViewer}
      suppressGoalCommands={selectionSideChat}
      appSlashCommands={appSlashCommands}
      onDropTargetControllerChange={handleDropTargetControllerChange}
    />
  );

  // 目录失效仍禁止输入；将宿主已有原因放回原输入区，不在 pane 内探测或恢复目录。
  const conversationBottomDockContent = readOnly ? (
    <>
      <ComposerStatusRow key={sessionId}>{statusCapsules}</ComposerStatusRow>
      {readOnlyReason ? (
        <div
          role="status"
          data-testid="v4-workspace-readonly-notice"
          className="w-full min-w-0 break-words rounded-xl border border-border bg-surface px-4 py-3 text-ui-base text-foreground-subtle"
        >
          {readOnlyReason}
        </div>
      ) : null}
    </>
  ) : (
    <>
      {runtimeExitBanner}
      {recoverableCommand ? (
        <PendingCommandRecoveryBanner
          entry={recoverableCommand}
          onResend={
            recoverableCommand.replay.kind === "input" ? handleResendPendingCommand : undefined
          }
          onDismiss={handleDismissPendingRecovery}
        />
      ) : null}
      {/* Bugfix: v4 权限/问答等待态只是 runtime 的阻塞交互，必须和 composer
          共享 timeline bottom dock；渲染在 SessionPane 外层会脱离主列宽度并挤占下半屏。 */}
      {effectiveSessionId && snapshot?.sessionId === effectiveSessionId ? (
        <InteractionDialogs
          key="conversation-interactions"
          resolveRecentScope={resolveRecentScope}
          sessionId={effectiveSessionId}
          workspacePath={workspacePath}
          workspaceIdentity={workspaceIdentity}
          remoteSessionId={remoteSessionId ?? undefined}
          isWebRemoteControl={compactForRemoteControl}
          provider={provider}
          snapshot={snapshot}
        />
      ) : null}
      {/* 阻塞交互只隐藏编辑器，队列仍可管理。独立展示不再需要输入框的重叠留白。 */}
      {blockingInteractionId && queueNode ? <div>{queueNode}</div> : null}
      <SuggestionPreviewScope>
        {composerNode}
        {composerEdit.editSession?.conflictPreview ? (
          <ConversationFileRewindDialog
            variant="editConflict"
            open
            onOpenChange={handleComposerEditConflictOpenChange}
            preview={composerEdit.editSession.conflictPreview}
            previewLoading={false}
            applying={false}
            error={null}
            onApply={() => {}}
            onConversationOnly={handleComposerEditConflictConversationOnly}
          />
        ) : null}
        {/* 完整视图浮窗只露出输入框，草稿推荐提示不进入浮窗。 */}
        {isDraft &&
        !isFloatingPresentation &&
        sharedSettings?.proactiveSuggestionsEnabled === true ? (
          <ConversationDraftSuggestedPromptsContainer
            className="mt-4"
            workspacePath={workspacePath}
            workspaceIdentity={workspaceIdentity}
            remoteSessionId={remoteSessionId ?? undefined}
            isWebRemoteControl={compactForRemoteControl}
            isDesktop={isDesktop}
          />
        ) : null}
      </SuggestionPreviewScope>
    </>
  );

  // 插件图片与草稿附件共用有效 session，首发提升不迁移附件。
  const pluginUiUploadAttachment = useCallback(
    async (input: { fileName: string; mime: string; dataBase64: string }) => {
      if (!effectiveSessionId) throw new Error("Plugin UI attachments need an open session");
      const { ref } = await attachmentPut({ sessionId: effectiveSessionId, ...input });
      const padding = input.dataBase64.endsWith("==") ? 2 : input.dataBase64.endsWith("=") ? 1 : 0;
      return {
        ref,
        fileName: input.fileName,
        mime: input.mime,
        bytes: Math.floor((input.dataBase64.length * 3) / 4) - padding,
      };
    },
    [attachmentPut, effectiveSessionId],
  );

  // 分享浮窗不再替换输入区，保持 Composer 与对话滚动位置稳定。
  const conversationBottomDock = conversationBottomDockContent ? (
    <ConversationBottomDockTransition mode="chat">
      {conversationBottomDockContent}
    </ConversationBottomDockTransition>
  ) : null;

  const { agents: presentationAgents } = useSubagents(
    workspacePath,
    LING_AGENT_PROVIDER,
    workspaceIdentity,
  );

  const agentPresentationCapabilities = useMemo(
    () => createAgentPresentationCapabilities(presentationAgents),
    [presentationAgents],
  );

  const paneContent = (
    <PluginUiSessionProvider
      workspacePath={workspacePath}
      workspaceIdentity={workspaceIdentity}
      remoteSessionId={remoteSessionId}
      sessionId={pluginUiRuntimeReady ? effectiveSessionId : null}
      readOnly={readOnly || !pluginUiRuntimeReady || (sessionId === null && !focused)}
      sendText={dispatchSendText}
      uploadAttachment={pluginUiUploadAttachment}
      projectionStore={pluginUiRuntimeReady ? lease?.store : null}
    >
      <div
        ref={paneRef}
        // 窗口级快捷键按此标记路由到所在对话区域（isKeyboardEventForPane）
        data-session-pane-root=""
        data-testid={testId(TID_V4_SESSION_PANE, paneId)}
        data-session-id={sessionId ?? "draft"}
        data-session-lifecycle={state.lifecycle?.state}
        data-session-generation={state.lifecycle?.generation}
        data-initial-draft-provider={initialDraftConfigForDiagnostics?.provider ?? ""}
        data-initial-draft-model={initialDraftConfigForDiagnostics?.model ?? ""}
        data-projection-seq={snapshot?.seq ?? ""}
        // 旧面板移除后，诊断仍应读取当前会话投影，不能回退到可能滞后的侧栏摘要。
        data-goal-status={snapshot?.goal?.status}
        data-goal-objective={snapshot?.goal?.objective}
        data-running-subagent-ids={subagents.running.map((item) => item.childSessionId).join(",")}
        data-running-subagent-work-ids={(snapshot?.backgroundWorks ?? [])
          .filter((work) => work.kind === "subagent" && work.status === "running")
          .map((work) => work.childSessionId ?? work.workId)
          .join(",")}
        data-v4-conversation-drop-target="true"
        onDragOver={effectiveDropTargetController?.onDragOver}
        onDragLeave={effectiveDropTargetController?.onDragLeave}
        onDrop={effectiveDropTargetController?.onDrop}
        className={cn(
          "relative flex h-full min-h-0 flex-col",
          compactForRemoteControl && "min-w-0",
        )}
      >
        {effectiveDropTargetController?.active ? (
          <AIUpload workspace={effectiveDropTargetController.kind === "workspace"}>
            {intl.formatMessage({
              id:
                effectiveDropTargetController.kind === "workspace"
                  ? "chat.composer.workspaceFileDragHint"
                  : "chat.attachments.dragHint",
            })}
          </AIUpload>
        ) : null}
        <ConversationHeader
          title={snapshot?.meta.title ?? ""}
          onClosePane={onClosePane}
          workspaceBadge={workspaceBadge}
        />

        <div
          ref={conversationLayoutContainerRef}
          className={cn(
            "@container/conversation relative flex min-h-0 flex-1 flex-col",
            compactForRemoteControl && "min-w-0",
          )}
        >
          {readOnly && controlLastError ? (
            <div
              role="alert"
              data-testid="v4-subagent-readonly-error"
              className="mx-4 mt-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-hover)] px-3 py-2 text-ui-base text-[var(--color-danger)]"
            >
              {controlLastError.message}
            </div>
          ) : null}

          {errored && remoteAvailable ? (
            <>
              <SessionSubscriptionErrorPanel
                error={state.lastError ?? intl.formatMessage({ id: "chat.error.connectionLost" })}
                onReconnect={handleRetrySubscribe}
                reconnectLabel={
                  state.lifecycle?.state === "faulted"
                    ? intl.formatMessage({ id: "taskList.recoverWorkspace" })
                    : undefined
                }
              />
              {/* 错误面板替换了时间线和它的底部区域；原因横幅要跟过来，否则重连失败时说明就没了。
                  仍放在窗格底部：顶部右侧是浮动的状态胶囊，会盖住横幅的关闭按钮。 */}
              {runtimeExitBanner ? (
                <div className="mx-auto w-full max-w-2xl shrink-0 px-4">{runtimeExitBanner}</div>
              ) : null}
            </>
          ) : (
            <ForkDestinationContext.Provider value={forkDestinationValue}>
              <ConversationTimeline
                compactForRemoteControl={compactForRemoteControl}
                scrollToBottomActionRef={timelineScrollToBottomRef}
                scrollToQueryActionRef={timelineScrollToQueryRef}
                selectionPanelLayoutContainerRef={conversationLayoutContainerRef}
                rows={timelineRows?.window ?? []}
                pendingGuides={timelineSnapshot ? pendingGuideProjection?.pendingGuides : []}
                apiRetry={timelineSnapshot?.control.apiRetry ?? null}
                totalCount={timelineRows?.totalCount ?? 0}
                sessionKey={sessionId ?? "draft"}
                scrollMemoryKey={timelineScrollMemoryKey}
                rowContext={rowContext}
                onFork={forkActionsEnabled ? handleFork : undefined}
                onRetry={retryActionsEnabled ? handleRetry : undefined}
                onFeedbackChange={
                  !readOnly && !selectionSideChat && sessionId ? handleAssistantFeedback : undefined
                }
                onEdit={editActionsEnabled ? composerEdit.beginUserQueryEdit : undefined}
                canLoadOlder={
                  !state.editPresentation && timelineSnapshot
                    ? hasOlderRows(timelineSnapshot)
                    : false
                }
                loadingOlder={timelineSnapshot ? state.loadingOlder : false}
                onLoadOlder={handleLoadOlder}
                onLoadAllOlder={state.editPresentation ? undefined : handleLoadAllOlder}
                turnNavigatorDirectoryRevision={state.turnNavigatorDirectoryRevision}
                bottomDock={conversationBottomDock}
                backgroundScrollLocked={false}
                emptyState={
                  !remoteAvailable ? (
                    <div className="p-6 text-center text-ui-base text-foreground-subtle">
                      {intl.formatMessage({ id: "remote.conversation.placeholder" })}
                    </div>
                  ) : isDraft ? (
                    <div data-testid={TID_CHAT_EMPTY} className="w-full">
                      <ConversationDraftEmptyState
                        className={isFloatingPresentation ? "mx-auto mb-0 sm:mb-0" : undefined}
                        compactForRemoteControl={compactForRemoteControl}
                      />
                    </div>
                  ) : null
                }
                // 浮窗形态只露出底部输入区，空会话也必须贴底，不能居中。
                centerEmptyStateWithDock={isDraft && !isFloatingPresentation}
                floatingComposerDock={isFloatingPresentation}
                onComposerDockHeightChange={
                  isFloatingPresentation && focused
                    ? presentation.reportComposerDockHeight
                    : undefined
                }
                onLatestTurnSummaryChange={
                  isFloatingPresentation && focused
                    ? handleFloatingLatestTurnSummaryChange
                    : undefined
                }
                compactEmptyStateWithDock={compactForRemoteControl}
                conversationFindQuery={!isDraft && focused ? conversationFindQuery : ""}
                conversationFindActiveIndex={!isDraft && focused ? conversationFindActiveIndex : -1}
                conversationFindNavigationRequestId={
                  !isDraft && focused ? conversationFindNavigationRequestId : 0
                }
                onConversationFindMatchStateChange={
                  !isDraft && focused ? onConversationFindMatchStateChange : undefined
                }
                searchResultHighlightRequest={isDraft ? null : searchResultHighlightRequest}
                onSearchResultHighlightDone={onSearchResultHighlightDone}
                sessionPhase={isDraft ? undefined : snapshot?.control.phase}
                selectionActions={
                  // 辅助对话（selection side chat）复用主对话同一套选区注释：
                  // handleAddSelectionToCurrentTask 按本 pane 的 sessionId（即子会话）写入，
                  // 注释自然进辅助对话自己的 composer。辅助对话里不提供“再开辅助对话”。
                  // enabled 由 focused（侧栏可见且为激活 tab）与阻塞态决定，收起侧栏、切 tab、
                  // 出现阻塞都走同一条 enabled 变 false 路径，关闭浮层并丢弃未保存输入。
                  !isDraft && sessionId && !readOnly && !isMobileTextInputViewport
                    ? {
                        enabled: focused && !blockingInteractionId,
                        commentEnabled: selectionCommentSupported,
                        rewrite:
                          !remoteSessionId && composerSubmissionReady
                            ? async (text, instruction) => {
                                const selection = createSubmissionFromComposer()?.modelSelection;
                                if (!selection) throw new Error("Missing model selection");
                                const result = await lingAgentService.generateWorkspaceText({
                                  workspacePath,
                                  workspaceIdentity,
                                  selection,
                                  querySource: "inline_edit",
                                  prompt:
                                    "Rewrite only the provided excerpt using the instruction. Return only the rewritten text, without commentary.\n" +
                                    JSON.stringify({ instruction, excerpt: text }),
                                  maxOutputTokens: 2048,
                                });
                                return result.text;
                              }
                            : undefined,
                        annotationWorkspaceKey: workspaceKey,
                        onAddToCurrentTask: handleAddSelectionToCurrentTask,
                        ...(selectionSideChat
                          ? {}
                          : {
                              sideActionDisabled: selectionSideActionBlocked,
                              onAskInSideChat: handleOpenSelectionSideConversation,
                            }),
                      }
                    : undefined
                }
              />
            </ForkDestinationContext.Provider>
          )}
        </div>
      </div>
    </PluginUiSessionProvider>
  );

  return (
    <ToolPresentationCapabilitiesProvider value={agentPresentationCapabilities}>
      <GitBranchActionsHost
        scopeKey={JSON.stringify([workspaceIdentity, sessionId, sessionCwd ?? workspacePath])}
        workspacePath={sessionCwd ?? workspacePath}
        gitSummary={gitSummary}
        dirtyFileCount={gitDirtyFileCount ?? 0}
        onRefreshGit={onRefreshGit}
      >
        <div className="@container/monitor relative flex h-full min-h-0 min-w-0">
          <div className="min-h-0 min-w-0 flex-1">{paneContent}</div>
          {closeMonitor && lease ? (
            <TaskMonitorPanel
              key={lease.sessionId}
              state={state}
              pane={paneProps}
              cwd={sessionCwd ?? workspacePath}
              onClose={closeMonitor}
              onAddSource={
                readOnly ||
                connecting ||
                draftRuntimeRebuilding ||
                blockingInteractionId ||
                composerEdit.pendingLockQueueItemId !== null
                  ? undefined
                  : () => attachmentPickerRef.current?.()
              }
              onJump={(target) => timelineScrollToQueryRef.current?.(target)}
            />
          ) : null}
        </div>
      </GitBranchActionsHost>
    </ToolPresentationCapabilitiesProvider>
  );
}
