import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { isRemoteWorkspaceIdentity } from "@ling/shared";
import { buildChatSessionScrollMemoryKey } from "@/lib/chatSessionScrollMemory.js";
import { useDraftConfigControl } from "@/composer/useDraftConfigControl.js";
import { resolveDraftModelMigrationNoticeText } from "@/composer/draftModelMigration.js";
import { projectSessionConfigToTaskConfigOptions } from "@/sessions/sessionConfigTaskCache.js";
import { useDraftModelReadinessGate } from "@/composer/useDraftModelReadinessGate.js";
import { useLingSessionStore } from "@/store/lingSessionStore.js";
import { composerEditSessionKey, useComposerEditStore } from "@/composer-edit-mode/index.js";
import { useConversationPanePresentation } from "@/side-pane-full-view/index.js";
import type { ConversationLatestTurnSummary } from "@/conversation/conversationTimelineLiveTail.js";
import {
  advanceAssistantPreviewPptxAutoOpenGate,
  resolveLatestCompletedAssistantPreviewTurn,
} from "@/conversation/assistantPreviewPptxAutoOpen.js";
import { createConfigCommandBarrier } from "@/sessions/configCommandBarrier.js";
import {
  buildSelectionSideChatKey,
  isSelectionSideChatBlocked,
  subscribeSelectionSideChatRuntime,
} from "@/lib/selectionSideChatRuntime.js";
import { createSubmissionConfigReader } from "./paneSupport.js";
import type { resolvePaneProps } from "./resolvePaneProps.js";
import type { usePaneSession } from "./usePaneSession.js";

export function usePanePresentation(
  paneProps: ReturnType<typeof resolvePaneProps>,
  paneSession: ReturnType<typeof usePaneSession>,
) {
  const {
    workspacePath,
    workspaceIdentity,
    sessionId,
    onAutoOpenAssistantPptx,
    focused,
    activeSelectionSideChatSessionId,
    paneId,
    provider,
  } = paneProps;
  const {
    snapshot,
    workspaceKey,
    assistantPreviewPptxGateRef,
    setAssistantPreviewPptxAutoOpenTarget,
    autoOpenedAssistantPptxKeysRef,
    modelSelectionService,
    composerProjectId,
    remoteAvailable,
    runtimeReady,
    localeResolved,
    locale,
    intl,
  } = paneSession;

  const workspaceConfigOptions = useLingSessionStore(
    (store) => store.getWorkspaceState(workspacePath, workspaceIdentity).configOptions,
  );

  useEffect(() => {
    if (
      !sessionId ||
      snapshot?.sessionId !== sessionId ||
      !snapshot.config.provider.trim() ||
      !snapshot.config.model.trim() ||
      !workspaceConfigOptions?.length
    ) {
      return;
    }
    // Bug 原因：V4 session 配置只存在 ConversationSnapshot，legacy task 配置桶一直为空；
    // 用户从 custom model 会话新建任务时，startDraft 只能继承 workspace 默认模型。
    // 这里仅把权威配置叠到完整目录并按 task 缓存，不改变 session 或 workspace 事实源。
    useLingSessionStore
      .getState()
      .setTaskConfigOptions(
        workspacePath,
        sessionId,
        projectSessionConfigToTaskConfigOptions(workspaceConfigOptions, snapshot.config),
        workspaceIdentity,
      );
  }, [
    sessionId,
    snapshot?.sessionId,
    workspaceConfigOptions,
    workspaceIdentity,
    workspacePath,
    snapshot?.config,
  ]);

  useEffect(() => {
    const scopeKey = `${workspaceKey}\u0000${sessionId ?? "draft"}`;
    const enabled = Boolean(onAutoOpenAssistantPptx && focused && sessionId);
    const result = advanceAssistantPreviewPptxAutoOpenGate(assistantPreviewPptxGateRef.current, {
      enabled,
      scopeKey,
      logEpoch: snapshot?.logEpoch,
      phase: snapshot?.control.phase,
      completedTurn: resolveLatestCompletedAssistantPreviewTurn(snapshot?.rows.window ?? []),
    });
    assistantPreviewPptxGateRef.current = result.state;
    if (result.target !== undefined) {
      setAssistantPreviewPptxAutoOpenTarget(result.target);
    }
  }, [
    focused,
    onAutoOpenAssistantPptx,
    sessionId,
    snapshot?.control.phase,
    snapshot?.logEpoch,
    snapshot?.rows.window,
    workspaceKey,
    setAssistantPreviewPptxAutoOpenTarget,
    assistantPreviewPptxGateRef,
  ]);

  useEffect(() => {
    // 防止切换 workspace/session/logEpoch 后沿用旧 key；key 本身已隔离，清理仅是
    // 生命周期边界，避免长时间 workbench 中 Set 随会话数增长。
    autoOpenedAssistantPptxKeysRef.current.clear();
  }, [sessionId, snapshot?.logEpoch, workspaceKey, autoOpenedAssistantPptxKeysRef]);

  const composerTextInsertRequest = useLingSessionStore(
    (store) => store.getWorkspaceState(workspacePath, workspaceIdentity).composerTextInsertRequest,
  );

  const draftRuntimeInvalidationVersion = useLingSessionStore(
    (store) =>
      store.getWorkspaceState(workspacePath, workspaceIdentity).draftRuntimeInvalidationVersion,
  );

  const handleExternalTextInsertApplied = useCallback(
    (requestId: number) => {
      useLingSessionStore
        .getState()
        .clearComposerTextInsertRequest(workspacePath, requestId, workspaceIdentity);
    },
    [workspaceIdentity, workspacePath],
  );

  // 配置/发送顺序只属于当前会话，不能让 A 的慢回执阻塞 B。
  const { barrier: configCommandBarrier } = useMemo(
    () => ({ workspaceKey, sessionId, barrier: createConfigCommandBarrier() }),
    [workspaceKey, sessionId],
  );

  // 软审核不是阻塞交互，不能隐藏 Composer 或禁用选区引用。
  const blockingInteractionId =
    snapshot?.pendingInteractions.find(
      (interaction) => interaction.payload.kind !== "workspaceHookReview",
    )?.interactionId ?? null;

  const panePresentation = useConversationPanePresentation();

  const isFloatingPresentation = panePresentation.presentation === "floating";

  const isRunning = Boolean(snapshot?.control.canStop);

  const { reportFloatingStatus } = panePresentation;

  const floatingOwnerKey = sessionId ?? "__draft__";

  // 浮窗形态下由时间线上报最后一个回合（同一个 render unit 的运行状态、时长与最终回答）；
  // 记录带上 owner，切换会话后旧会话的摘要不会混进新会话。
  const [floatingLatestTurn, setFloatingLatestTurn] = useState<{
    ownerKey: string;
    summary: ConversationLatestTurnSummary;
  } | null>(null);

  const handleFloatingLatestTurnSummaryChange = useCallback(
    (summary: ConversationLatestTurnSummary) =>
      setFloatingLatestTurn({ ownerKey: floatingOwnerKey, summary }),
    [floatingOwnerKey],
  );

  const floatingLatestTurnSummary =
    isFloatingPresentation && floatingLatestTurn?.ownerKey === floatingOwnerKey
      ? floatingLatestTurn.summary
      : null;

  const floatingTurnKey = floatingLatestTurnSummary?.turnKey ?? null;

  const floatingTurnRunning = floatingLatestTurnSummary?.running ?? false;

  const floatingTurnAnswer = floatingLatestTurnSummary?.answer ?? null;

  const hasFloatingLatestTurn = floatingLatestTurnSummary !== null;

  useEffect(() => {
    // 完整视图浮窗只展示焦点 pane 的状态；docked 时 reportFloatingStatus 为 noop。
    if (!focused) return;
    reportFloatingStatus({
      running: isRunning,
      blockingInteractionId,
      ownerKey: floatingOwnerKey,
      latestTurn: hasFloatingLatestTurn
        ? { turnKey: floatingTurnKey, running: floatingTurnRunning, answer: floatingTurnAnswer }
        : null,
    });
  }, [
    blockingInteractionId,
    floatingOwnerKey,
    floatingTurnAnswer,
    floatingTurnKey,
    floatingTurnRunning,
    focused,
    hasFloatingLatestTurn,
    isRunning,
    reportFloatingStatus,
  ]);

  const selectionSideChatKey = sessionId
    ? buildSelectionSideChatKey(workspaceKey, sessionId)
    : null;

  const selectionSideActionBlocked = useSyncExternalStore(
    subscribeSelectionSideChatRuntime,
    () =>
      activeSelectionSideChatSessionId
        ? isSelectionSideChatBlocked(activeSelectionSideChatSessionId)
        : false,
    () => false,
  );

  const timelineScrollMemoryKey = buildChatSessionScrollMemoryKey({
    workspacePath,
    workspaceIdentity,
    paneId,
    sessionId,
    taskId: null,
  });

  const {
    agentStartupAllowed: providerAgentStartupAllowed,
    error: draftModelReadinessError,
    dismissError: dismissDraftModelReadinessError,
    ensureReadyForSend: ensureDraftModelReadyForSend,
    markProviderNotReady: markDraftProviderNotReady,
  } = useDraftModelReadinessGate({
    workspacePath,
    workspaceIdentity,
    provider,
    sessionId,
    modelSelectionService,
  });

  // 冷恢复可能先连上远端、后恢复项目归属；此时预热会发出缺 projectId 的创建并反复失败。
  // 直接使用草稿 owner 的归属作为创建前置，选择项目后自然恢复；正式会话和本地未归类不受限。
  const draftProjectReady =
    sessionId !== null ||
    !isRemoteWorkspaceIdentity(workspaceIdentity ?? "") ||
    Boolean(composerProjectId);

  const draftAgentStartupAllowed =
    providerAgentStartupAllowed && remoteAvailable && draftProjectReady;

  // composer 编辑态：草稿切到 edit scope（docs/ui/composer-edit-mode.md），原草稿留在原 scope。
  const composerEditScopeId = useComposerEditStore((store) =>
    sessionId
      ? store.sessions[composerEditSessionKey(workspaceKey, sessionId)]?.scopeId
      : undefined,
  );

  // Composer 保存下一次 Submission 的 renderer intent；prewarm session 仅承载草稿预热。
  const {
    composerDraft,
    composerDraftScopeToken,
    modelSelectionRead,
    draftConfig,
    draftConfigRef,
    resolveInitialDraftConfig,
    handleDraftSelectModel,
    handleDraftSelectThought,
    handleDraftSwitchMode,
    observeDraftPermissionGrant,
    promoteComposerDraft,
    captureAcceptedModelSelection,
    replaceComposerDraft,
    stageComposerContent,
    captureComposerContentLifecycleCommit,
    captureComposerSubmissionDraftTransaction,
    updateComposerContent,
    persistComposerContent,
    keepEditConfigOnExit,
    modelMigrationNotice,
    markModelMigrationNoticeShown,
    dismissModelMigrationNotice,
  } = useDraftConfigControl({
    workspacePath,
    workspaceIdentity,
    provider,
    sessionId,
    sessionConfig: runtimeReady && snapshot?.sessionId === sessionId ? snapshot.config : null,
    agentStartupAllowed: draftAgentStartupAllowed,
    modelSelectionService,
    editScopeId: composerEditScopeId ?? null,
  });

  // 服务端规则迁移草稿模型后的气泡：文案只来自服务端，按本设备界面语言取；
  // 取不到时不弹气泡，也不记录“已提示”。文案原样显示，不做占位符格式化。
  // 语言设置读完之前 locale 只是占位值，不能据此显示并记下“已提示”。
  const modelGuideMessage =
    modelMigrationNotice && localeResolved
      ? resolveDraftModelMigrationNoticeText(modelMigrationNotice, locale)
      : null;

  const modelGuide = useMemo(
    () =>
      modelGuideMessage
        ? {
            message: modelGuideMessage,
            dismissLabel: intl.formatMessage({ id: "common.close" }),
            onShown: markModelMigrationNoticeShown,
            onDismiss: dismissModelMigrationNotice,
          }
        : null,
    [dismissModelMigrationNotice, intl, markModelMigrationNoticeShown, modelGuideMessage],
  );

  const modelSelectionView =
    modelSelectionRead.state.status === "ready" ? modelSelectionRead.state.view : null;

  // selection 重读不代表 Provider 目录失效。历史名称沿用 hook 保留的同 Host 目录，
  // 避免先回退内部 ID 再跳回名称；提交配置仍只使用 ready 的完整 View。
  const modelSelectionDisplayView =
    modelSelectionView ??
    (modelSelectionRead.state.status === "loading" ? modelSelectionRead.state.catalog : null);

  const draftModelSelectionRevisionRef = useRef<number | null>(null);

  useEffect(() => {
    if (sessionId !== null) {
      draftModelSelectionRevisionRef.current = null;
      return;
    }
    const revision = modelSelectionView?.revision ?? null;
    const previousRevision = draftModelSelectionRevisionRef.current;
    draftModelSelectionRevisionRef.current = revision;
    if (
      revision === null ||
      previousRevision === null ||
      revision === previousRevision ||
      (draftConfigRef.current.provider && draftConfigRef.current.model)
    ) {
      return;
    }
    // Bug 原因：冷启动时普通 Provider 会先让草稿预热，Account Overlay 随后才进入
    // Selection View。旧预热会话冻结了早期 fallback，即使最新 View 已包含当前账号连接，
    // Renderer 也会永久停在旧模型。未发送且无显式选择的草稿不是执行事实；View 更新时
    // 回收并按最新选择事实重建，已显式选择和正式会话仍保持冻结。
    useLingSessionStore.getState().invalidateDraftRuntime(workspacePath, workspaceIdentity);
  }, [draftConfigRef, modelSelectionView?.revision, sessionId, workspaceIdentity, workspacePath]);

  const createSubmissionFromComposer = useMemo(
    () => createSubmissionConfigReader(draftConfigRef, modelSelectionView),
    [draftConfigRef, modelSelectionView],
  );
  return {
    draftConfig,
    modelSelectionView,
    composerDraft,
    modelSelectionRead,
    promoteComposerDraft,
    captureAcceptedModelSelection,
    selectionSideChatKey,
    blockingInteractionId,
    selectionSideActionBlocked,
    handleDraftSwitchMode,
    modelSelectionDisplayView,
    draftAgentStartupAllowed,
    draftRuntimeInvalidationVersion,
    resolveInitialDraftConfig,
    observeDraftPermissionGrant,
    draftProjectReady,
    ensureDraftModelReadyForSend,
    createSubmissionFromComposer,
    configCommandBarrier,
    markDraftProviderNotReady,
    draftConfigRef,
    keepEditConfigOnExit,
    handleDraftSelectModel,
    handleDraftSelectThought,
    draftModelReadinessError,
    dismissDraftModelReadinessError,
    composerDraftScopeToken,
    replaceComposerDraft,
    stageComposerContent,
    captureComposerContentLifecycleCommit,
    captureComposerSubmissionDraftTransaction,
    updateComposerContent,
    persistComposerContent,
    isFloatingPresentation,
    floatingTurnRunning,
    floatingLatestTurnSummary,
    composerTextInsertRequest,
    handleExternalTextInsertApplied,
    composerEditScopeId,
    modelGuide,
    timelineScrollMemoryKey,
    panePresentation,
    handleFloatingLatestTurnSummaryChange,
  };
}
