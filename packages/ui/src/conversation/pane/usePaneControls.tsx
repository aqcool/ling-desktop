import { useIsOfficeMode } from "@/hooks/useInterfaceMode.js";
import { useCallback, useEffect, useMemo } from "react";
import { LING_AGENT_PROVIDER } from "@ling/shared";
import { logger } from "@/logger.js";
import { toast } from "@/components/ui/toast.js";
import { useLingSessionStore } from "@/store/lingSessionStore.js";
import { shouldIgnoreEscapeForStopGeneration } from "@/composer/escapeStop.js";
import {
  AgentRuntimeExitBanner,
  useAgentRuntimeExitNotice,
} from "@/conversation/AgentRuntimeExitBanner.js";
import { shouldAutoLoadIncompleteLeadingTurn } from "@/sessions/conversationProjectionStore.js";
import { useWorktreeSupport } from "@/managed-worktrees/index.js";
import { useSelectionCommentSupport } from "@/selection-comment/index.js";
import { setSelectionSideChatBlocked } from "@/lib/selectionSideChatRuntime.js";
import {
  createSessionErrorKey,
  EMPTY_SUBAGENT_PROJECTION,
  toComposerUiError,
  isKeyboardEventForPane,
} from "./paneSupport.js";
import type { resolvePaneProps } from "./resolvePaneProps.js";
import type { usePaneSession } from "./usePaneSession.js";
import type { usePanePresentation } from "./usePanePresentation.js";
import type { usePaneCommands } from "./usePaneCommands.js";
import type { usePaneRuntime } from "./usePaneRuntime.js";
import type { usePaneEditing } from "./usePaneEditing.js";

export function usePaneControls(
  paneProps: ReturnType<typeof resolvePaneProps>,
  paneSession: ReturnType<typeof usePaneSession>,
  panePresentation: ReturnType<typeof usePanePresentation>,
  paneCommands: ReturnType<typeof usePaneCommands>,
  paneRuntime: ReturnType<typeof usePaneRuntime>,
  paneEditing: ReturnType<typeof usePaneEditing>,
) {
  const {
    sessionId,
    focused,
    allowEscapeStopOutsidePane,
    workspacePath,
    workspaceIdentity,
    provider,
    selectionSideChat,
    compactForRemoteControl,
    onSyncSubagentSessionTabs,
    rootSessionId,
  } = paneProps;
  const {
    snapshotRef,
    paneRef,
    readOnly,
    snapshot,
    state,
    lease,
    confirmLifecycleRecovery,
    intl,
    lingTaskService,
    autoLoadIncompleteTurnCursorRef,
    runtimeReady,
    isMobileTextInputViewport,
    sessionWorktreeRoot,
    sessionLeaseReady,
    dismissedErrorKeys,
  } = paneSession;
  const { resolveInitialDraftConfig, blockingInteractionId } = panePresentation;
  const { dispatchCommand } = paneCommands;
  const { pendingSubagentStopsRef, setPendingSubagentStops, pendingSubagentStops } = paneRuntime;
  const { handleForkToWorktree } = paneEditing;

  // 误停排障需要区分按钮与 Esc；普通 info 在生产禁用，必须走生命周期日志。
  const handleStop = useCallback(
    (source: "button" | "escape") => {
      const current = snapshotRef.current;
      if (!sessionId || !current?.control.canStop) {
        logger.lifecycle.info("[pane] stop 命令被跳过（无可停执行）", {
          source,
          sessionId: sessionId ?? "",
        });
        return;
      }
      const foregroundExecutionId = current.control.activeWorks.find(
        (work) => work.foregroundExecutionId,
      )?.foregroundExecutionId;
      logger.lifecycle.info("[pane] stop 命令发出", {
        source,
        sessionId,
        foregroundExecutionId: foregroundExecutionId ?? "",
      });
      void dispatchCommand(
        "stop",
        foregroundExecutionId ? { expectedForegroundExecutionId: foregroundExecutionId } : {},
        sessionId,
      ).catch((error) => {
        logger.lifecycle.warn(`[pane] stop 失败: ${String(error)}`);
      });
    },
    [dispatchCommand, sessionId, snapshotRef],
  );

  const handlePauseGoal = useCallback(() => {
    const current = snapshotRef.current;
    if (!sessionId || !current?.availability.pauseGoal.allowed) return;
    void dispatchCommand("pauseGoal", {}, sessionId, current.revision).then((ack) => {
      if (ack.status !== "accepted" && ack.status !== "noop") {
        logger.warn(`[pane] pauseGoal 被拒绝: ${ack.status} ${ack.reasonCode ?? ""}`);
      }
    });
  }, [dispatchCommand, sessionId, snapshotRef]);

  const handleResumeGoal = useCallback(() => {
    const current = snapshotRef.current;
    if (!sessionId || !current?.availability.resumeGoal.allowed) return;
    void dispatchCommand("resumeGoal", {}, sessionId, current.revision).then((ack) => {
      if (ack.status !== "accepted" && ack.status !== "noop") {
        logger.warn(`[pane] resumeGoal 被拒绝: ${ack.status} ${ack.reasonCode ?? ""}`);
      }
    });
  }, [dispatchCommand, sessionId, snapshotRef]);

  // 主、辅对话可同时 focused（各自布局的可见态），不能据此争抢窗口 Esc。
  // 面板打开时按 DOM 归属隔离；关闭时由 Shell 授权主区接收对话外 Esc，避免焦点离开输入框后无法停止。
  // 保留窗口冒泡阶段，让 mention/slash 的 preventDefault 和 dialog 优先处理。
  // 语音输入快捷键沿用同一归属判定：区域内按事件目标归属，区域外只归焦点主区（isKeyboardEventForPane）。
  const ownsComposerKeyboardShortcut = useCallback(
    (event: KeyboardEvent) =>
      isKeyboardEventForPane(event, paneRef.current, focused && allowEscapeStopOutsidePane),
    [allowEscapeStopOutsidePane, focused, paneRef],
  );

  useEffect(() => {
    if (!focused || readOnly) return;
    if (!sessionId || !snapshot?.control.canStop) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (!paneRef.current) return;
      if (!allowEscapeStopOutsidePane && !event.composedPath().includes(paneRef.current)) return;
      if (shouldIgnoreEscapeForStopGeneration(event)) return;
      event.preventDefault();
      handleStop("escape");
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    allowEscapeStopOutsidePane,
    focused,
    handleStop,
    readOnly,
    sessionId,
    snapshot?.control.canStop,
    paneRef,
  ]);

  // handleStop 带 source 参数（button / escape 两个调用点），但 ConversationComposer 是 memo：
  // 直接写 onStop={() => handleStop("button")} 每次 render 都换引用，memo 白做，而 composer
  // 恰好是每次输入都可能重渲染的组件。这里固定 button 版的引用，不动 handleStop 的双入口设计。
  const handleStopFromButton = useCallback(() => handleStop("button"), [handleStop]);

  const handleRetrySubscribe = useCallback(() => {
    if (state.lifecycle?.state !== "faulted") {
      void lease?.store.retry();
      return;
    }
    // faulted 不能通过重复单任务 close 恢复；扩大到工作区必须由用户明确选择。
    void (async () => {
      if (
        !(await confirmLifecycleRecovery({
          title: intl.formatMessage({ id: "taskList.recoverWorkspace" }),
          description: intl.formatMessage({ id: "taskList.recoverWorkspaceDescription" }),
          confirmLabel: intl.formatMessage({ id: "taskList.recoverWorkspace" }),
        }))
      )
        return;
      try {
        await lingTaskService.restartWorkspaceProcess({
          workspacePath,
          workspaceIdentity,
          provider: provider ?? LING_AGENT_PROVIDER,
          bumpRuntimeEpoch: true,
        });
        await lease?.store.retry();
      } catch (error) {
        logger.warn("[session-lifecycle] 工作区恢复失败", { workspacePath, error });
        toast(intl.formatMessage({ id: "taskList.restartFailed" }));
      }
    })();
  }, [
    lease,
    state.lifecycle?.state,
    confirmLifecycleRecovery,
    intl,
    lingTaskService,
    workspacePath,
    workspaceIdentity,
    provider,
  ]);

  // loadOlder 触发（接近顶部自动预取）。store 内部单飞防重入。
  const handleLoadOlder = useCallback(() => {
    return lease?.store.loadOlder();
  }, [lease]);

  const handleLoadAllOlder = useCallback(() => {
    return lease
      ? lease.store.loadAllOlder()
      : Promise.resolve({
          status: "stale" as const,
          logEpoch: snapshot?.logEpoch ?? "unknown",
        });
  }, [lease, snapshot?.logEpoch]);

  useEffect(() => {
    if (
      !sessionId ||
      !lease?.store ||
      !shouldAutoLoadIncompleteLeadingTurn(snapshot, state.loadingOlder)
    ) {
      return;
    }
    const firstRowId = snapshot?.rows.window[0]?.rowId;
    if (firstRowId === undefined) return;
    const cursorKey = `${sessionId}:${state.subscriptionId ?? "connecting"}:${firstRowId}`;
    if (autoLoadIncompleteTurnCursorRef.current === cursorKey) return;
    autoLoadIncompleteTurnCursorRef.current = cursorKey;

    // snapshotTailWindowRows 按 row 截尾，可能把一个长 turn 的 header/user
    // 留在窗口外。旧 UI 只在 scroll 事件到达顶边时 loadOlder；内容不足一屏或 scrollTop
    // 已经为 0 时不会再产生事件，于是只渲染 assistant，必须先下滚再上滚。检测到首 turn
    // 缺 header 后立即逐窗补齐；cursor 去重避免空 range 或失败时 effect 自旋。
    logger.debug("[pane] 冷快照首 turn 不完整，自动补拉更早行", {
      firstRowId,
      sessionId,
      turnId: snapshot?.rows.window[0]?.turnId,
    });
    void lease.store.loadOlder();
  }, [
    lease,
    sessionId,
    snapshot,
    state.loadingOlder,
    state.subscriptionId,
    autoLoadIncompleteTurnCursorRef,
  ]);

  // subscribe ACK 会先把 store 置 live，initial snapshot 稍后才到；只看
  // status 会在无投影窗口提前启用编辑器。正式 session 必须等首个 snapshot 才可输入。
  const connecting =
    sessionId !== null &&
    (snapshot === null || (state.status === "connecting" && !snapshot.runtimeInitialization));

  const errored = sessionId !== null && state.status === "error";

  // runtime 不在线（崩溃后重连中或重连失败）时，旧快照里的运行项已经没有执行者：胶囊计时停在
  // 断开前、停止入口隐藏；重连后的 CLI 投影给出真正的终态。
  const runtimeOffline = sessionId !== null && snapshot !== null && state.status !== "live";

  const runtimeExitNotice = useAgentRuntimeExitNotice({ workspacePath, workspaceIdentity });

  const runtimeExitBanner = runtimeExitNotice.exit ? (
    <AgentRuntimeExitBanner exit={runtimeExitNotice.exit} onDismiss={runtimeExitNotice.dismiss} />
  ) : null;

  // retry 的产品裁决属于行级权威投影。这里仅提供命令能力，入口是否展示
  // 完全读取 row.actions.canRetry，禁止再用 pane phase 形成第二套 guard。
  const retryActionsEnabled = runtimeReady && !readOnly && !selectionSideChat && Boolean(sessionId);

  // fork 可用性由行级 row.actions.canFork（CLI stable resolver 投影）与 session 锁
  // availability.fork（compact）共同裁决；pane 只在锁关闭时提供命令回调。
  const forkActionsEnabled =
    runtimeReady &&
    !readOnly &&
    !selectionSideChat &&
    Boolean(sessionId) &&
    snapshot?.availability.fork.allowed !== false;

  const forkToWorktreeSupport = useWorktreeSupport(
    workspacePath,
    workspaceIdentity,
    forkActionsEnabled && !compactForRemoteControl,
  );

  // 辅助对话复用主对话的注释能力：注释写入本 pane（子会话）自己的 composer，不再排除辅助对话。
  const selectionCommentSupported = useSelectionCommentSupport(
    workspacePath,
    workspaceIdentity,
    Boolean(sessionId) && !readOnly && !isMobileTextInputViewport,
  );

  // value 保持稳定引用，避免每次渲染让所有行组件的 memo 失效。
  const forkDestinationValue = useMemo(
    () => ({
      forkToWorktree: forkToWorktreeSupport.visible ? handleForkToWorktree : null,
      available: forkToWorktreeSupport.available,
      inWorktree: Boolean(sessionWorktreeRoot),
    }),
    [
      forkToWorktreeSupport.available,
      forkToWorktreeSupport.visible,
      handleForkToWorktree,
      sessionWorktreeRoot,
    ],
  );

  // editUserQuery 已由 command 层防御 latest real user query，并在 running
  // 提交时先 stop barrier 再 rewind/rerun；UI 不应再用 completed gate 把入口整轮隐藏。
  const editActionsEnabled = runtimeReady && !readOnly && !selectionSideChat && Boolean(sessionId);

  const isDraft = sessionId === null;

  // 滚动恢复必须使用与 sessionId 匹配的 lease projection。切换 session 的 render 与
  // passive effect 不在同一时刻，旧 lease 的 rows 若提前交给 timeline，会让新记忆按旧
  // 内容高度 clamp，后续目标 rows 到达时也无法区分这次临时落点。
  const timelineSnapshot =
    !isDraft && (lease === null || sessionLeaseReady) && snapshot?.sessionId === sessionId
      ? snapshot
      : null;

  const timelineRows = timelineSnapshot
    ? (state.editPresentation?.rows ?? timelineSnapshot.rows)
    : null;

  // worktree 创建视图盖在本会话上，直到时间线出现内容或订阅出错（docs/git/worktree.md §3.3）。
  const finishWorktreeHandoff = useLingSessionStore((store) => store.finishWorktreeHandoff);

  const timelineHasRows = (timelineRows?.totalCount ?? 0) > 0;

  useEffect(() => {
    if (sessionId && (timelineHasRows || errored))
      finishWorktreeHandoff(workspacePath, sessionId, workspaceIdentity);
  }, [
    errored,
    finishWorktreeHandoff,
    sessionId,
    timelineHasRows,
    workspaceIdentity,
    workspacePath,
  ]);

  const initialDraftConfigForDiagnostics = isDraft ? resolveInitialDraftConfig() : undefined;

  // CLI V4 projection 是 running/count/manifest 的唯一权威；renderer 不再在 spawn
  // 事件后另发查询拼接第二份状态，避免并发 child 的 in-flight refresh 丢更新。
  const subagents = snapshot?.subagents ?? EMPTY_SUBAGENT_PROJECTION;

  useEffect(() => {
    const next = new Map(
      [...pendingSubagentStopsRef.current].filter(([, pending]) => {
        if (pending.sessionId !== sessionId) return false;
        if (subagents.revision <= pending.revision) return true;
        const row = subagents.running.find(
          (candidate) => candidate.childSessionId === pending.childSessionId,
        );
        return row && (!row.stopControl || row.stopControl.executionId === pending.executionId);
      }),
    );
    if (next.size === pendingSubagentStopsRef.current.size) return;
    pendingSubagentStopsRef.current = next;
    setPendingSubagentStops(next);
  }, [
    sessionId,
    subagents.running,
    subagents.revision,
    setPendingSubagentStops,
    pendingSubagentStopsRef,
  ]);

  const panelPendingSubagentStops = useMemo(
    () =>
      new Set(
        subagents.running.flatMap((row) => {
          const control = row.stopControl;
          return control &&
            sessionId &&
            pendingSubagentStops.has(
              JSON.stringify([sessionId, row.childSessionId, control.taskId, control.executionId]),
            )
            ? [JSON.stringify([control.taskId, control.executionId])]
            : [];
        }),
      ),
    [pendingSubagentStops, sessionId, subagents.running],
  );

  useEffect(() => {
    if (!sessionId || subagents.revision === 0 || !onSyncSubagentSessionTabs) return;
    onSyncSubagentSessionTabs({
      rootSessionId: rootSessionId ?? sessionId,
      parentSessionId: sessionId,
      validChildSessionIds: subagents.childSessionIds,
    });
  }, [
    onSyncSubagentSessionTabs,
    rootSessionId,
    sessionId,
    subagents.childSessionIds,
    subagents.revision,
  ]);

  useEffect(() => {
    if (!selectionSideChat || !sessionId) return;
    setSelectionSideChatBlocked(sessionId, Boolean(blockingInteractionId));
    return () => setSelectionSideChatBlocked(sessionId, false);
  }, [blockingInteractionId, selectionSideChat, sessionId]);

  const isOfficeMode = useIsOfficeMode();

  const controlLastError = snapshot?.control.lastError ?? null;

  const controlLastErrorKey = controlLastError
    ? createSessionErrorKey(snapshot?.sessionId ?? sessionId, controlLastError)
    : null;

  const projectedComposerError =
    controlLastError && controlLastErrorKey && !dismissedErrorKeys.includes(controlLastErrorKey)
      ? toComposerUiError(snapshot?.sessionId ?? sessionId, controlLastError)
      : null;

  return {
    projectedComposerError,
    controlLastErrorKey,
    retryActionsEnabled,
    isDraft,
    subagents,
    handlePauseGoal,
    handleResumeGoal,
    runtimeOffline,
    panelPendingSubagentStops,
    selectionCommentSupported,
    ownsComposerKeyboardShortcut,
    connecting,
    handleStopFromButton,
    handleRetrySubscribe,
    runtimeExitBanner,
    isOfficeMode,
    initialDraftConfigForDiagnostics,
    controlLastError,
    errored,
    forkDestinationValue,
    timelineRows,
    timelineSnapshot,
    forkActionsEnabled,
    editActionsEnabled,
    handleLoadOlder,
    handleLoadAllOlder,
  };
}
