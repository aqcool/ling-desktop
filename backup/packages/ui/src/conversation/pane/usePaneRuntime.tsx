import { PRIMARY_PANE_ID } from "@/workbench/paneLayoutStore.js";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { isRemoteWorkspaceIdentity } from "@ling/shared";
import type { SessionModelTransition } from "@ling/shared/ling-protocol-v4";
import { logger } from "@/logger.js";
import { registerPluginUiPaneSession, useOpenPluginUi } from "@/plugin-ui/index.js";
import { useExtensionWorkbenchPane } from "@/extension-slots/index.js";
import { toast } from "@/components/ui/toast.js";

import { resolveProviderLabel } from "@/lib/registryProviderView.js";
import type { ModelSelectionSource } from "@/composer/ComposerToolbar.js";
import { formatModelChangeLabel } from "@/composer/modelTriggerDisplay.js";
import { useDraftSessionPrewarm } from "@/composer/useDraftSessionPrewarm.js";
import { useDraftRuntimeRebuildGate } from "@/composer/useDraftRuntimeRebuildGate.js";
import { useLingSessionStore } from "@/store/lingSessionStore.js";
import {
  type ConversationComposerSendOptions,
  type ConversationComposerSendResult,
} from "@/composer/ConversationComposer.js";
import type { ConversationRowRenderContext } from "@/conversation/conversationRowContext.js";
import { pendingCommandRegistry } from "@/sessions/pendingCommandRegistry.js";
import type { SessionLease } from "@/sessions/sessionDataLayer.js";
import { usePendingCommandRecovery } from "@/sessions/usePendingCommandRecovery.js";
import {
  hasChatLoadingBlockingActiveWork,
  hasChatLoadingBlockingInteraction,
} from "@/sessions/chatLoadingVisibility.js";
import type { resolvePaneProps } from "./resolvePaneProps.js";
import type { usePaneSession } from "./usePaneSession.js";
import type { usePanePresentation } from "./usePanePresentation.js";
import type { usePaneCommands } from "./usePaneCommands.js";
import type { usePaneNavigation } from "./usePaneNavigation.js";

export function usePaneRuntime(
  paneProps: ReturnType<typeof resolvePaneProps>,
  paneSession: ReturnType<typeof usePaneSession>,
  panePresentation: ReturnType<typeof usePanePresentation>,
  paneCommands: ReturnType<typeof usePaneCommands>,
  paneNavigation: ReturnType<typeof usePaneNavigation>,
) {
  const {
    allowWorkspaceFileRewind,
    sessionId,
    workspacePath,
    workspaceIdentity,
    remoteSessionId,
    rootSessionId,
    compactForRemoteControl,
    onOpenBrowserUrl,
    onOpenAutomationsMain,
    onOpenCodeViewer,
    onOpenFileLink,
    onOpenSubagentSession,
    onOpenPlanDetail,

    paneId,
    selectionSideChat,
    focused,
    onSelectionSideChatUnavailable,
  } = paneProps;
  const {
    snapshot,
    readOnly,
    runtimeReady,
    snapshotRef,
    sessionIdRef,
    intl,
    workspaceHomePath,
    handleAutoOpenAssistantPptx,
    assistantPreviewPptxAutoOpenTarget,
    attachmentRead,
    attachmentReadRange,
    recoveringDraft,
    draftWorktreeEnabled,
    workspaceKey,
    layer,
    onRuntimeRestart,
    onRuntimeLifecycle,
    lease,
    remoteAvailable,
    setResolvedDraftCommand,
    newTaskComposerScope,
    state,
    setLease,
  } = paneSession;
  const {
    modelSelectionDisplayView,
    draftAgentStartupAllowed,
    draftRuntimeInvalidationVersion,
    resolveInitialDraftConfig,
    observeDraftPermissionGrant,
    draftConfig,
    modelSelectionView,
  } = panePresentation;
  const {
    dispatchCommand,
    theme,
    codePreviewSettings,
    messageStreamShowReasoning,
    messageStreamShowTodos,
    handleNavigateToRow,
    handleDraftSessionCreated,
  } = paneCommands;
  const {
    handleOpenSubagentSession,
    handleOpenPlanDetail,

    handleFetchFileChanges,
    handlePreviewFileRewind,
    handleApplyFileRewind,
  } = paneNavigation;

  const chatLoadingBlockedByInteraction = hasChatLoadingBlockingInteraction(
    snapshot?.pendingInteractions ?? [],
  );

  const chatLoadingBlockedByActiveWork = hasChatLoadingBlockingActiveWork(
    snapshot?.control.activeWorks ?? [],
  );

  // 子智能体详情的会话内容仍只读；文件撤销恢复的是 workspace，必须作为独立能力判断。
  // session 锁（running、compact、pending interaction）只在 availability.rewindFiles，行上的
  // canRewindFiles 只表达该轮能否撤销（02-projection「会话锁与行级资格」）。旧 CLI 不下发该键、
  // 锁仍写在行上，所以缺失按允许处理。
  const fileRewindLocked = snapshot?.availability.rewindFiles?.allowed === false;

  const fileRewindAllowedByPane = !readOnly || allowWorkspaceFileRewind;

  const workspaceFileRewindEnabled = fileRewindAllowedByPane && !fileRewindLocked;

  // 锁定提示只给“锁一解除就能撤销”的场景；只读 pane、运行时未就绪时不提示
  // （docs/ui/task-file-change-summary.md）。
  const fileRewindLockedHint = runtimeReady && fileRewindAllowedByPane && fileRewindLocked;

  const handleCancelBackgroundWork = useCallback(
    (workId: string) => {
      if (!sessionId) return;
      void dispatchCommand("cancelBackgroundWork", { workId }, sessionId).then((ack) => {
        if (ack.status !== "accepted" && ack.status !== "noop") {
          logger.warn(`[pane] cancelBackgroundWork 被拒绝: ${ack.status} ${ack.reasonCode ?? ""}`);
        }
      });
    },
    [dispatchCommand, sessionId],
  );

  const pendingSubagentStopsRef = useRef(
    new Map<
      string,
      { sessionId: string; childSessionId: string; executionId: string; revision: number }
    >(),
  );

  const [pendingSubagentStops, setPendingSubagentStops] = useState<
    ReadonlyMap<
      string,
      { sessionId: string; childSessionId: string; executionId: string; revision: number }
    >
  >(pendingSubagentStopsRef.current);

  const handleStopSubagent = useCallback(
    (control: { taskId: string; executionId: string }) => {
      const current = snapshotRef.current;
      const row = current?.subagents?.running.find(
        (candidate) =>
          candidate.stopControl?.taskId === control.taskId &&
          candidate.stopControl.executionId === control.executionId,
      );
      if (!sessionId || readOnly || current?.sessionId !== sessionId || !row) return;
      const key = JSON.stringify([
        sessionId,
        row.childSessionId,
        control.taskId,
        control.executionId,
      ]);
      if (pendingSubagentStopsRef.current.has(key)) return;
      // ACK 接纳不等于执行已结束；直到权威投影移除该执行才解锁，防止连点重复停止。
      const next = new Map(pendingSubagentStopsRef.current);
      next.set(key, {
        sessionId,
        childSessionId: row.childSessionId,
        executionId: control.executionId,
        revision: current.subagents?.revision ?? 0,
      });
      pendingSubagentStopsRef.current = next;
      setPendingSubagentStops(next);
      const reportFailure = (reason: unknown) => {
        if (pendingSubagentStopsRef.current.has(key)) {
          const next = new Map(pendingSubagentStopsRef.current);
          next.delete(key);
          pendingSubagentStopsRef.current = next;
          setPendingSubagentStops(next);
        }
        logger.warn("[pane] stopSubagent 失败", { ...control, sessionId, reason });
        if (sessionIdRef.current === sessionId) {
          toast(intl.formatMessage({ id: "chat.summaryPanel.stopSubagentFailed" }));
        }
      };
      void dispatchCommand("stopSubagent", control, sessionId)
        .then((ack) => {
          if (ack.status !== "accepted") {
            reportFailure(`${ack.status} ${ack.reasonCode ?? ""}`);
          }
        })
        .catch(reportFailure);
    },
    [dispatchCommand, intl, readOnly, sessionId, sessionIdRef, snapshotRef],
  );

  const sendTextRef = useRef<
    | ((
        text: string,
        options?: ConversationComposerSendOptions,
      ) => Promise<ConversationComposerSendResult>)
    | null
  >(null);

  const rowContext = useMemo<ConversationRowRenderContext>(
    () => ({
      workspacePath,
      workspaceHomePath,
      workspaceIdentity,
      workspaceRemoteSessionId: remoteSessionId ?? undefined,
      modelSelectionView: modelSelectionDisplayView,
      logEpoch: snapshot?.logEpoch,
      theme,
      codePreviewSettings,
      sessionId,
      rootSessionId: rootSessionId ?? sessionId,
      compactForRemoteControl,
      chatLoadingBlockedByActiveWork,
      chatLoadingBlockedByInteraction,
      messageStreamShowReasoning,
      messageStreamShowTodos,
      onNavigateToRow: handleNavigateToRow,
      onOpenBrowserUrl,
      onOpenAutomationsMain,
      onOpenCodeViewer,
      onAutoOpenAssistantPptx: runtimeReady ? handleAutoOpenAssistantPptx : undefined,
      assistantPreviewPptxAutoOpenTarget,
      onOpenFileLink,
      onOpenSubagentSession:
        runtimeReady && onOpenSubagentSession ? handleOpenSubagentSession : undefined,
      onOpenPlanDetail: runtimeReady && onOpenPlanDetail ? handleOpenPlanDetail : undefined,

      onCancelBackgroundWork: readOnly || !runtimeReady ? undefined : handleCancelBackgroundWork,

      fetchFileChanges: runtimeReady ? handleFetchFileChanges : undefined,
      previewFileRewind:
        runtimeReady && workspaceFileRewindEnabled ? handlePreviewFileRewind : undefined,
      applyFileRewind:
        runtimeReady && workspaceFileRewindEnabled ? handleApplyFileRewind : undefined,
      fileRewindLocked: fileRewindLockedHint,
      readAttachment: runtimeReady ? attachmentRead : undefined,
      readAttachmentRange: runtimeReady ? attachmentReadRange : undefined,
    }),
    [
      workspacePath,
      workspaceHomePath,
      workspaceIdentity,
      remoteSessionId,
      modelSelectionDisplayView,
      snapshot?.logEpoch,
      theme,
      codePreviewSettings,
      sessionId,
      rootSessionId,
      compactForRemoteControl,
      chatLoadingBlockedByActiveWork,
      chatLoadingBlockedByInteraction,
      messageStreamShowReasoning,
      messageStreamShowTodos,
      handleNavigateToRow,
      onOpenBrowserUrl,
      onOpenAutomationsMain,
      onOpenCodeViewer,
      handleAutoOpenAssistantPptx,
      assistantPreviewPptxAutoOpenTarget,
      onOpenFileLink,
      onOpenSubagentSession,
      handleOpenSubagentSession,
      onOpenPlanDetail,
      handleOpenPlanDetail,

      readOnly,
      runtimeReady,
      handleCancelBackgroundWork,

      workspaceFileRewindEnabled,
      fileRewindLockedHint,
      handleFetchFileChanges,
      handlePreviewFileRewind,
      handleApplyFileRewind,
      attachmentRead,
      attachmentReadRange,
    ],
  );

  // ── 草稿态 v4 draft session 预热（m5）──
  // pane 未绑定会话时后台建 phase=draft 会话作预热载体：配置写 CAS 直达、首发复用。
  // 对外绑定语义不变（shell activeTaskId 仍 null），预热会话只是 pane 内部 effective 订阅目标。
  const { binding: prewarmBinding, waitForSession: waitForDraftSession } = useDraftSessionPrewarm({
    // worktree 草稿不预热：会话要等 worktree 建好后由 Host 创建，cwd 一次确定（§3.2）。
    enabled:
      sessionId === null && draftAgentStartupAllowed && !recoveringDraft && !draftWorktreeEnabled,
    workspaceKey,
    paneId,
    invalidationVersion: draftRuntimeInvalidationVersion,
    // SessionDataLayer 来自 workspace connection registry：同 transport generation 的 pane/remount
    // 共享 identity；provider wrapper 重建产生的新 sendCommand 函数不能误判为 transport 换代。
    transportIdentity: layer,
    dispatchCommand,
    // 预热会话只消费当前 Root Composer Draft 的一次性初始化结果。
    resolveInitialConfig: resolveInitialDraftConfig,
  });

  const prewarmBindingRef = useRef(prewarmBinding);

  prewarmBindingRef.current = prewarmBinding;

  const prewarmSessionId = prewarmBinding?.sessionId ?? null;

  // runtime 换代（CUA Helper 就绪、liveness 恢复等触发 workspace-dispose）会冲掉草稿态尚未
  // 持久化的预热会话。重建期间禁止发送，否则附件会挂在已消失的会话上（sessionNotFound）。
  const { rebuilding: draftRuntimeRebuilding } = useDraftRuntimeRebuildGate({
    enabled: sessionId === null,
    onRuntimeRestart,
    onRuntimeLifecycle,
    prewarmSessionId,
    workspaceIdentity,
    workspacePath,
  });

  const ensureDraftPrewarmConfigBeforeSendRef = useRef<(targetSessionId: string) => Promise<void>>(
    async () => undefined,
  );

  const effectiveSessionId = sessionId ?? recoveringDraft?.sessionId ?? prewarmSessionId;

  const pluginUiRuntimeReady = Boolean(
    effectiveSessionId &&
    lease?.sessionId === effectiveSessionId &&
    snapshot?.sessionId === effectiveSessionId &&
    (!snapshot.runtimeInitialization || snapshot.runtimeInitialization.status === "ready"),
  );

  useEffect(() => {
    if (sessionId === null && effectiveSessionId && pluginUiRuntimeReady && snapshot?.config) {
      observeDraftPermissionGrant(effectiveSessionId, snapshot.config);
    }
  }, [
    sessionId,
    effectiveSessionId,
    pluginUiRuntimeReady,
    snapshot?.config,
    observeDraftPermissionGrant,
  ]);

  useLayoutEffect(() => {
    if (!effectiveSessionId || !pluginUiRuntimeReady || readOnly) return;
    return registerPluginUiPaneSession(
      paneId,
      sessionId,
      {
        workspacePath,
        workspaceIdentity,
        remoteSessionId: remoteSessionId ?? undefined,
        sessionId: effectiveSessionId,
      },
      sessionId === null ? prewarmBinding?.retain : undefined,
    );
  }, [
    paneId,
    sessionId,
    effectiveSessionId,
    pluginUiRuntimeReady,
    workspacePath,
    workspaceIdentity,
    remoteSessionId,
    readOnly,
    prewarmBinding,
  ]);

  // 扩展的屏幕会话报告（docs/plugins/extension-host.md §3.4、§9）：只报本机工作区的主对话窗格，
  // 观察视图与辅助对话不报。草稿多带所选模型：它只在 Renderer，Window Host 用它做 context 预演。
  useExtensionWorkbenchPane(
    effectiveSessionId &&
      !readOnly &&
      !selectionSideChat &&
      !rootSessionId &&
      !remoteSessionId &&
      !(workspaceIdentity && isRemoteWorkspaceIdentity(workspaceIdentity))
      ? {
          paneId,
          sessionId: effectiveSessionId,
          workspacePath,
          ...(workspaceIdentity ? { workspaceIdentity } : {}),
          isDraft: sessionId === null,
          focused,
          ...(sessionId === null && draftConfig.modelSelection
            ? { draftModel: draftConfig.modelSelection }
            : {}),
        }
      : null,
  );

  const openPluginUi = useOpenPluginUi();

  const pluginUiOpenRequest = useLingSessionStore(
    (store) => store.getWorkspaceState(workspacePath, workspaceIdentity).pluginUiOpenRequest,
  );

  useEffect(() => {
    if (
      !pluginUiOpenRequest ||
      paneId !== PRIMARY_PANE_ID ||
      !focused ||
      sessionId !== null ||
      readOnly
    )
      return;
    const store = useLingSessionStore.getState();
    // 请求归属原草稿代际；StrictMode 重放与配置变化不能让旧请求打开新会话。
    if (
      store.getWorkspaceState(workspacePath, workspaceIdentity).pluginUiOpenRequest !==
      pluginUiOpenRequest
    )
      return;
    if (pluginUiOpenRequest.invalidationVersion !== draftRuntimeInvalidationVersion) {
      store.clearPluginUiOpenRequest(
        workspacePath,
        pluginUiOpenRequest.requestId,
        workspaceIdentity,
      );
      return;
    }
    if (!pluginUiRuntimeReady || !effectiveSessionId || !openPluginUi) return;
    store.clearPluginUiOpenRequest(workspacePath, pluginUiOpenRequest.requestId, workspaceIdentity);
    const {
      requestId: _requestId,
      invalidationVersion: _version,
      ...request
    } = pluginUiOpenRequest;
    openPluginUi({ ...request, parentSessionId: effectiveSessionId });
  }, [
    pluginUiOpenRequest,
    paneId,
    focused,
    sessionId,
    readOnly,
    workspacePath,
    workspaceIdentity,
    draftRuntimeInvalidationVersion,
    pluginUiRuntimeReady,
    effectiveSessionId,
    openPluginUi,
  ]);

  useEffect(() => {
    if (!recoveringDraft?.commandId || !remoteAvailable) return;
    let current = true;
    const commandId = recoveringDraft.commandId;
    const off = pendingCommandRegistry.subscribeResolution(commandId, (resolution) => {
      if (!current) return;
      if (
        resolution === "accepted" ||
        resolution === "duplicate" ||
        resolution === "authoritative"
      ) {
        const entry = pendingCommandRegistry.findCommand(commandId);
        const recoveredSessionId = entry?.sessionId ?? recoveringDraft.sessionId;
        if (recoveredSessionId)
          void handleDraftSessionCreated(
            recoveredSessionId,
            commandId,
            entry?.clientContext?.taskGroupId,
          );
      } else if (resolution === "failed" || resolution === "discarded") {
        setResolvedDraftCommand(commandId);
      }
    });
    void pendingCommandRegistry
      .reconcileSession(
        pendingCommandRegistry.findCommand(commandId)?.sessionId ??
          recoveringDraft.sessionId ??
          null,
        (params) => layer.queryCommands(params),
        workspaceIdentity?.trim() || workspacePath,
      )
      .catch((error) => {
        logger.warn("[composer] 首发结果恢复查询失败，保留草稿身份", error);
      });
    return () => {
      current = false;
      off();
    };
  }, [
    recoveringDraft,
    remoteAvailable,
    layer,
    handleDraftSessionCreated,
    newTaskComposerScope,
    workspacePath,
    workspaceIdentity,
    setResolvedDraftCommand,
  ]);

  const showModelChangeNotice = useCallback(
    (sourceModel: ModelSelectionSource | null, targetModel: ModelSelectionSource) => {
      // Bug 原因：草稿尚未形成实际会话，模型选择本身已经在 composer 中可见；
      // 若此时重复弹出切换结果，会把初始化或 prewarm fallback 误报成一次会话内切换。
      if (sessionId === null) {
        return;
      }

      const fromProviderId = sourceModel?.provider ?? "";
      const fromModelId = sourceModel?.model ?? "";
      const providerChanged = Boolean(
        fromProviderId && targetModel.provider && fromProviderId !== targetModel.provider,
      );
      if (
        !fromModelId ||
        !targetModel.model ||
        (fromModelId === targetModel.model && !providerChanged)
      ) {
        return;
      }

      const fromProvider = resolveProviderLabel(fromProviderId, modelSelectionView);
      const toProvider = resolveProviderLabel(targetModel.provider, modelSelectionView);
      const fromModel = formatModelChangeLabel(fromProviderId, fromProvider, fromModelId, intl);
      const toModel = formatModelChangeLabel(
        targetModel.provider,
        toProvider,
        targetModel.model,
        intl,
      );
      toast(intl.formatMessage({ id: "chat.modelChangeNotice.changed" }, { fromModel, toModel }));
    },
    [intl, modelSelectionView, sessionId],
  );

  const handleOnlineModelTransition = useCallback(
    (
      subscribedSessionId: string,
      _store: SessionLease["store"],
      transition: SessionModelTransition,
    ) => {
      if (!focused || subscribedSessionId !== effectiveSessionId) return;
      // Bug 原因：自动 fallback 的提示与偏好晋升过去分别由 online 事件和任意
      // snapshot 差异驱动，recovery/历史投影可能静默改写下一草稿。现在两者都只
      // 消费 store 已按 deliveryKind 去重后的同一 realtime online 事件。
      showModelChangeNotice(transition.from, transition.to);
    },
    [effectiveSessionId, focused, showModelChangeNotice],
  );

  const onlineModelTransitionHandlerRef = useRef(handleOnlineModelTransition);

  useLayoutEffect(() => {
    onlineModelTransitionHandlerRef.current = handleOnlineModelTransition;
  }, [handleOnlineModelTransition]);

  const recoverableCommands = usePendingCommandRecovery({
    layer,
    sessionId: effectiveSessionId,
    snapshot,
    status: state.status,
    subscriptionId: state.subscriptionId,
    workspacePath,
    workspaceIdentity,
  });

  useEffect(() => {
    if (!effectiveSessionId) {
      setLease({ sessionId, layer, lease: null });
      return;
    }
    const nextLease = layer.acquire(effectiveSessionId);
    // Bug 原因：acquire 会立即启动 connect，activation 可能在下一轮 effect 前释放
    // 一次性 online 帧；必须在 acquire 返回后同步监听，不能靠 snapshot 重放补偿。
    const offOnlineModelTransition = nextLease.store.onOnlineModelTransition((transition) => {
      onlineModelTransitionHandlerRef.current(effectiveSessionId, nextLease.store, transition);
    });
    setLease({ sessionId, layer, lease: nextLease });
    return () => {
      offOnlineModelTransition();
      nextLease.release();
    };
  }, [layer, effectiveSessionId, sessionId, setLease]);

  useEffect(() => {
    if (!sessionId || !lease || snapshot?.sessionId !== sessionId) return;
    void lease.store.refreshPlans();
  }, [lease, sessionId, snapshot?.sessionId, state.planDirectoryRevision]);

  // 预热会话订阅失败（CLI 重启内存会话消失等）→ 丢弃旧 binding，下一次发送由 owner 重试。
  useEffect(() => {
    if (sessionId === null && prewarmBinding && state.status === "error") {
      logger.warn("[draft-prewarm] 预热会话订阅失败，丢弃旧 binding", {
        prewarmSessionId: prewarmBinding.sessionId,
        lastError: state.lastError ?? null,
      });
      prewarmBinding.discard();
    }
  }, [prewarmBinding, sessionId, state.lastError, state.status]);

  useEffect(() => {
    if (
      !selectionSideChat ||
      state.status !== "error" ||
      !state.lastError?.includes("sessionNotFound")
    ) {
      return;
    }
    // 副屏是临时 UI 绑定；持久 child 丢失后清 tab，下一次框选按父会话重建。
    onSelectionSideChatUnavailable?.();
  }, [onSelectionSideChatUnavailable, selectionSideChat, state.lastError, state.status]);
  return {
    prewarmBindingRef,
    ensureDraftPrewarmConfigBeforeSendRef,
    waitForDraftSession,
    sendTextRef,
    prewarmSessionId,
    showModelChangeNotice,
    pendingSubagentStopsRef,
    setPendingSubagentStops,
    pendingSubagentStops,
    recoverableCommands,
    handleCancelBackgroundWork,
    handleStopSubagent,
    effectiveSessionId,
    draftRuntimeRebuilding,
    pluginUiRuntimeReady,
    rowContext,
  };
}
