import { useConfirmDialog } from "@/hooks/useConfirmDialog.js";
import { useSessionRuntimeRestart } from "@/app-shell/useWorkspaceSessionReload.js";
import { useRemoteConversationAvailable } from "@/conversation/RemoteConversationAvailability.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CommandAck,
  CommandType,
  ConversationSnapshot,
  V4ConversationFileChangesResult,
} from "@ling/shared/ling-protocol-v4";
import { logger } from "@/logger.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { useServices } from "@/hooks/useServices.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { useWorkspaceHomePath } from "@/hooks/useWorkspaceHomePath.js";
import { useComposerClientNamespace } from "@/hooks/useServices.js";
import { readPendingTaskDraft, resolveComposerScope } from "@/sessions/composerDraftStore.js";
import { useLingSessionStore } from "@/store/lingSessionStore.js";
import {
  useConversationDropTarget,
  type ConversationDropTargetController,
} from "@/composer/conversationDropTarget.js";
import { getConversationRowsPartition } from "@/sessions/conversationProjectionStore.js";
import type { AssistantPreviewCardsAutoOpenRequest } from "@/lib/assistantPreviewCards.js";
import {
  createAssistantPreviewPptxAutoOpenGateState,
  type AssistantPreviewPptxAutoOpenTarget,
} from "@/conversation/assistantPreviewPptxAutoOpen.js";
import {
  hasPluginReferenceRowsInPartition,
  isSessionPluginCatalogReady,
} from "@/conversation/pluginReferenceIconProjection.js";
import { useTaskWorktreePlacement } from "@/managed-worktrees/index.js";
import { useSlashCommands } from "@/hooks/useSlashCommands.js";
import { useConversation } from "@/conversation/ConversationContext.js";
import { useConversationProjection } from "@/sessions/useConversationProjection.js";
import type { LingUiError } from "@/lib/lingUiError.js";
import { useIsMobileTextInputViewport } from "@/lib/mobileTextInput.js";
import {
  MOBILE_PLAN_INTERACTION_RECONCILE_DELAY_MS,
  isConversationFileDrag,
  useSessionPaneLease,
} from "./paneSupport.js";
import type { resolvePaneProps } from "./resolvePaneProps.js";

export function usePaneSession(paneProps: ReturnType<typeof resolvePaneProps>) {
  const {
    workspacePath,
    workspaceIdentity,
    remoteSessionId,
    sessionId,
    workspaceReadOnly,
    workspaceReadOnlyReason,
    selectionSideChat,
    onRefreshGit,
    compactForRemoteControl,
    onDropTargetControllerChange,
    onAutoOpenAssistantPptx,
  } = paneProps;

  const paneRef = useRef<HTMLDivElement>(null);

  const remoteAvailable = useRemoteConversationAvailable();

  const {
    layer,
    sendCommand,
    attachmentPut,
    attachmentRead,
    attachmentReadRange,
    onRuntimeRestart,
    onRuntimeLifecycle,
    fileChanges,
    fileRewindPreview,
  } = useConversation();

  const { lingAgentService, modelSelectionService, lingSessionService, lingTaskService } =
    useServices();

  const { intl, locale, localeResolved } = useLingIntl();

  const slashCommands = useSlashCommands(workspacePath, workspaceIdentity);

  const baseWorkspaceServices = useBaseWorkspaceServices();

  const composerClientNamespace = useComposerClientNamespace();

  const composerProjectId = useLingSessionStore(
    (store) => store.getWorkspaceState(workspacePath, workspaceIdentity).draftProjectId,
  );

  const draftWorktreeEnabled = useLingSessionStore((store) =>
    Boolean(store.getWorkspaceState(workspacePath, workspaceIdentity).draftWorktree),
  );

  const viewWorktreeCreation = useLingSessionStore((state) => state.viewWorktreeCreation);

  // worktree 被删除后，任务按"工作区目录失效"规则只读（docs/git/worktree.md §3.12）。
  const {
    cwd: sessionCwd,
    worktreeRoot: sessionWorktreeRoot,
    worktreeAvailable,
  } = useTaskWorktreePlacement({ workspacePath, workspaceIdentity, remoteSessionId, sessionId });

  const readOnly = workspaceReadOnly || !worktreeAvailable;

  const readOnlyReason =
    workspaceReadOnlyReason ??
    (worktreeAvailable
      ? undefined
      : intl.formatMessage({ id: "workspaceSidebar.unavailableLocalDirectory" }));

  const newTaskComposerScope = useMemo(
    () => resolveComposerScope(composerProjectId, workspaceIdentity, composerClientNamespace),
    [composerProjectId, workspaceIdentity, composerClientNamespace],
  );

  const composerDraftGeneration = useLingSessionStore(
    (store) => store.getWorkspaceState(workspacePath, workspaceIdentity).draftFocusVersion,
  );

  const pendingAtEntry = useMemo(() => {
    if (sessionId !== null || newTaskComposerScope.projectId !== null) return null;
    const pending = readPendingTaskDraft(newTaskComposerScope);
    return pending?.workspacePath === workspacePath && pending.commandId
      ? { ...pending, generation: composerDraftGeneration }
      : null;
  }, [sessionId, workspacePath, newTaskComposerScope, composerDraftGeneration]);

  const [resolvedDraftCommand, setResolvedDraftCommand] = useState<string | null>(null);

  const recoveringDraft =
    pendingAtEntry?.commandId !== resolvedDraftCommand ? pendingAtEntry : null;

  const workspaceHomePath = useWorkspaceHomePath({
    workspacePath,
    workspaceIdentity,
    remoteSessionId,
  });

  // SessionPane 已位于目标 Workspace 的 ServiceProvider 内，直接订阅该 Host Service；
  // 不再从展示组件二次解析 workspace/remote 路由。
  const [lease, setLease] = useSessionPaneLease(sessionId, layer);

  const state = useConversationProjection(lease);

  const snapshot = state.snapshot;

  useEffect(() => {
    if (!lease || lease.sessionId !== sessionId || readOnly || selectionSideChat || !onRefreshGit)
      return;
    let previous = lease.store.getState();
    // 文件监听有 60 秒防抖，整轮成功必须立即刷新；直接订阅权威投影，避免 React
    // 合批漏掉 running 边沿。挂载历史、断连及日志换代只重置基线，不冒充新完成。
    return lease.store.subscribe(() => {
      const next = lease.store.getState();
      const completed =
        previous.status === "live" &&
        next.status === "live" &&
        previous.snapshot?.sessionId === sessionId &&
        next.snapshot?.sessionId === sessionId &&
        previous.snapshot?.logEpoch === next.snapshot?.logEpoch &&
        previous.snapshot?.control.phase === "running" &&
        next.snapshot?.control.phase === "completedSuccess";
      previous = next;
      if (completed) {
        logger.debug("[pane] 整轮成功完成，刷新 Git", { sessionId, workspacePath });
        onRefreshGit();
      }
    });
  }, [lease, onRefreshGit, readOnly, selectionSideChat, sessionId, workspacePath]);

  // 「冻结历史 + 尾轮」分区（spec：docs/ui/chat-virtual-scroll.md「每帧派生成本」）：
  // 下面随 snapshot 每帧执行的行扫描都按 history 引用缓存历史段，只扫尾轮。
  const rowsPartition = snapshot ? getConversationRowsPartition(snapshot.rows.window) : null;

  const confirmLifecycleRecovery = useConfirmDialog();

  const taskRestart = useSessionRuntimeRestart(
    workspacePath,
    sessionId,
    remoteSessionId,
    workspaceIdentity,
  );

  const runtimeReady =
    sessionId === null ||
    (state.status === "live" &&
      state.projectionReady !== false &&
      (!state.lifecycle || state.lifecycle.state === "ready") &&
      snapshot?.sessionId === sessionId &&
      (!snapshot.runtimeInitialization || snapshot.runtimeInitialization.status === "ready"));

  const sessionLeaseReady = lease?.sessionId === sessionId;

  const mobilePlanInteractionReconcileTimersRef = useRef(
    new Map<string, ReturnType<typeof setTimeout>>(),
  );

  useEffect(() => {
    const timers = mobilePlanInteractionReconcileTimersRef.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, [lease, sessionId]);

  const handleMobilePlanInteractionAccepted = useCallback(
    (interactionId: string) => {
      if (!compactForRemoteControl || !lease) return;
      const timers = mobilePlanInteractionReconcileTimersRef.current;
      if (timers.has(interactionId)) return;
      const timer = setTimeout(() => {
        timers.delete(interactionId);
        const authoritativeSnapshot = lease.store.getState().snapshot;
        const stillPending = authoritativeSnapshot?.pendingInteractions.some(
          (interaction) => interaction.interactionId === interactionId,
        );
        if (!stillPending) return;
        // Bug 根因：手机 Plan 回执 ACK 与 replayable 清场分属两条异步路径；清场帧
        // 丢失时旧 interaction 会永久驻留。只在 grace 后仍读到权威 pending 时复用
        // 既有 same-sub recovery，不本地隐藏弹窗，也不影响 desktop continuous。
        logger.warn("[pane] 手机 Plan ACK 后 pending 未收口，触发权威恢复", {
          interactionId,
          sessionId,
          workspaceKey: workspaceIdentity?.trim() || workspacePath,
        });
        lease.store.recoverFromStaleAuthority();
      }, MOBILE_PLAN_INTERACTION_RECONCILE_DELAY_MS);
      timers.set(interactionId, timer);
    },
    [compactForRemoteControl, lease, sessionId, workspaceIdentity, workspacePath],
  );

  const pluginReferenceIconsEnabled =
    isSessionPluginCatalogReady(state.status, sessionId, snapshot?.sessionId) &&
    rowsPartition !== null &&
    hasPluginReferenceRowsInPartition(rowsPartition);

  // send_result 的落定信号：用户消息真正画进对话历史。z-code 没有乐观渲染，
  // 气泡必须等投影回流出 userInput row 才出现，所以 ACK accepted 不能算发送完成。
  // 取 useEffect 而非 store 订阅回调 —— effect 在 DOM commit 之后跑，此刻气泡已在屏幕上。
  const { cache: fileChangesRequestCache } = useMemo(
    () => ({
      sessionId,
      fileChanges,
      logEpoch: snapshot?.logEpoch,
      cache: new Map<string, Promise<V4ConversationFileChangesResult>>(),
    }),
    [fileChanges, sessionId, snapshot?.logEpoch],
  );

  const [dismissedErrorKeys, setDismissedErrorKeys] = useState<readonly string[]>([]);

  const [sendSubmissionError, setSendSubmissionError] = useState<LingUiError | null>(null);

  const [dropTargetController, handleDropTargetControllerChange] = useConversationDropTarget(
    onDropTargetControllerChange,
  );

  const readOnlyDropTargetController = useMemo<ConversationDropTargetController>(
    () => ({
      active: false,
      kind: null,
      onDragLeave: () => {},
      onDragOver: (event) => {
        if (!isConversationFileDrag(event.dataTransfer)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "none";
      },
      onDrop: (event) => {
        if (!isConversationFileDrag(event.dataTransfer)) return;
        event.preventDefault();
        event.stopPropagation();
      },
    }),
    [],
  );

  const effectiveDropTargetController = readOnly
    ? readOnlyDropTargetController
    : dropTargetController;

  const isMobileTextInputViewport = useIsMobileTextInputViewport();

  // 稳定回调读取的最新值经 ref 透传，避免回调依赖高频变化的 snapshot/文本。
  const snapshotRef = useRef<ConversationSnapshot | null>(snapshot);

  const sessionIdRef = useRef(sessionId);

  const dispatchCommandRef = useRef<
    | ((
        type: CommandType,
        payload: Record<string, unknown>,
        targetSessionId: string | null,
        baseRevision?: number,
        baseLogEpoch?: string,
      ) => Promise<CommandAck>)
    | null
  >(null);

  const autoOpenedAssistantPptxKeysRef = useRef<Set<string>>(new Set());

  const assistantPreviewPptxGateRef = useRef(createAssistantPreviewPptxAutoOpenGateState());

  const [assistantPreviewPptxAutoOpenTarget, setAssistantPreviewPptxAutoOpenTarget] =
    useState<AssistantPreviewPptxAutoOpenTarget | null>(null);

  const autoLoadIncompleteTurnCursorRef = useRef<string | null>(null);

  snapshotRef.current = snapshot;

  sessionIdRef.current = sessionId;

  const handleAutoOpenAssistantPptx = useCallback(
    (request: AssistantPreviewCardsAutoOpenRequest) => {
      if (!onAutoOpenAssistantPptx || request.sources.length === 0) return;
      if (autoOpenedAssistantPptxKeysRef.current.has(request.key)) return;
      autoOpenedAssistantPptxKeysRef.current.add(request.key);
      onAutoOpenAssistantPptx(request);
    },
    [onAutoOpenAssistantPptx],
  );

  const composerDraftStateRef = useRef({ hasContent: false, busy: false });

  // composer 编辑态下用于判断「是否已改动」：只在切换编辑目标时读取。
  const composerTextRef = useRef("");

  const composerEditWorkspaceModeRef = useRef<"preserve" | "rewind">("preserve");

  const [composerEditSubmitRequest, setComposerEditSubmitRequest] = useState(0);

  const timelineScrollToBottomRef = useRef<(() => void) | null>(null);

  const timelineScrollToQueryRef = useRef<
    ((target: { unitIndex: number; rowId: number }) => void) | null
  >(null);

  const conversationLayoutContainerRef = useRef<HTMLDivElement>(null);

  const workspaceKey = workspaceIdentity?.trim() || workspacePath;

  // pane 每次重新绑定 Task / 工作区时递增代次：A → B → A 后 sessionId 相同但代次不同。
  // 与 sessionIdRef 一样在渲染期同步，供跨 await 的发送回调读取最新绑定。
  const paneBindingKey = `${workspaceKey}\u0000${sessionId ?? ""}`;

  const paneBindingRef = useRef({ key: paneBindingKey, generation: 0 });

  if (paneBindingRef.current.key !== paneBindingKey) {
    paneBindingRef.current = {
      key: paneBindingKey,
      generation: paneBindingRef.current.generation + 1,
    };
  }
  return {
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
    baseWorkspaceServices,
    newTaskComposerScope,
    layer,
    sendCommand,
    dispatchCommandRef,
    snapshotRef,
    fileChangesRequestCache,
    fileChanges,
    lease,
    fileRewindPreview,
    readOnly,
    state,
    rowsPartition,
    lingSessionService,
    isMobileTextInputViewport,
    slashCommands,
    taskRestart,
    sessionIdRef,
    workspaceHomePath,
    handleAutoOpenAssistantPptx,
    assistantPreviewPptxAutoOpenTarget,
    attachmentRead,
    attachmentReadRange,
    recoveringDraft,
    draftWorktreeEnabled,
    onRuntimeRestart,
    onRuntimeLifecycle,
    setResolvedDraftCommand,
    setLease,
    viewWorktreeCreation,
    timelineScrollToBottomRef,
    setSendSubmissionError,
    composerDraftStateRef,
    composerTextRef,
    composerEditWorkspaceModeRef,
    setComposerEditSubmitRequest,
    lingTaskService,
    paneRef,
    confirmLifecycleRecovery,
    autoLoadIncompleteTurnCursorRef,
    sessionWorktreeRoot,
    sessionLeaseReady,
    dismissedErrorKeys,
    sendSubmissionError,
    setDismissedErrorKeys,
    sessionCwd,
    attachmentPut,
    composerEditSubmitRequest,
    handleDropTargetControllerChange,
    readOnlyReason,
    handleMobilePlanInteractionAccepted,
    effectiveDropTargetController,
    conversationLayoutContainerRef,
    pluginReferenceIconsEnabled,
    timelineScrollToQueryRef,
    lingAgentService,
  };
}
