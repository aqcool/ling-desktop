import { useCallback } from "react";
import { LING_VERSION } from "@ling/shared";
import { getErrorMessage } from "@/lib/errorMessage.js";
import { buildRemoteTarget } from "@/lib/remoteConnectionWizard.js";
import { getRemoteConnectionDirectoryFailureState } from "@/lib/remoteConnectionDialogState.js";
import { logger } from "@/logger.js";
import {
  getRemoteDevicePresentationInput,
  resolveRemoteConnectionPresentation,
} from "@/lib/remoteConnectionPresentation.js";
import {
  getSourceServerDowngradeConfirmation,
  getSourceServerReinstallConfirmation,
  resolveSourceServerReinstallAvailability,
} from "@/lib/sourceServerUpdateAction.js";
import { formatRemoteLinkRailTarget } from "@/remote-connection/RemoteLinkRail.js";
import { useRemoteWorkspaceSessionStore } from "@/store/remoteWorkspaceSessionStore.js";
import type { useConnectionState } from "./useConnectionState.js";
import type { useConnectionLifecycle } from "./useConnectionLifecycle.js";
import type { useConnectionAttempt } from "./useConnectionAttempt.js";

export function useConnectionActions(
  connectionState: ReturnType<typeof useConnectionState>,
  connectionLifecycle: ReturnType<typeof useConnectionLifecycle>,
  connectionAttempt: ReturnType<typeof useConnectionAttempt>,
) {
  const {
    kind,
    host,
    port,
    username,
    sshAuthMethod,
    assetInstallMode,
    password,
    privateKeyPath,
    privateKeyPassphrase,
    selectedSshConfigAlias,
    wslDistro,
    wslUser,
    dockerContainer,
    manualDockerContainer,
    serverUrl,
    serverName,
    serverToken,
    serverWorkspacePath,
    loading,
    intl,
    setValidationAttempt,
    resetFeedback,
    setAliasCredentialsPending,
    updatePendingRemoteTarget,
    setActiveProfileName,
    pendingCompletionIntentRef,
    pendingInstallConfirmation,
    activeRequestIdRef,
    setPendingInstallConfirmation,
    completion,
    onCancelled,
    minimizedRef,
    entryEpochRef,
    setCancelled,
    sourceManagement,
    updateProfileId,
    ownedUpdateEpochRef,
    settleForceUpdate,
    setBlockedCompletion,
    setCompletionRunning,
    connectedSessionIdRef,
    ownsConnectedSessionRef,
    handleCancelSession,
    setConnectedSessionId,
    updateConnectingRequestId,
    setLoading,
    setUpgradeLoading,
    cancelPendingRemoteConnection,
    updateCancelable,
    pendingRemoteTarget,
    upgradeProfileId,
    downgradeProfileId,
    sourceManagementSnapshot,
    confirmDialog,
    reinstallProfile,
    recognizedDeviceName,
    activeProfileName,
    connectedSessionId,
    onCancelSession,
    resetConnectionLogs,
    setCurrentStep,
    setError,
    selectingDirectoryRef,
    setSelectingDirectory,
    onSelectProject,
    localWorkspacePath,
    setDirectoryPath,
    applyOpenState,
    resetDirectorySelectionState,
  } = connectionState;
  const { closeDialog, updateRequiredServer } = connectionLifecycle;
  const { startRemoteConnection } = connectionAttempt;

  const formSnapshot = {
    kind,
    host,
    port,
    username,
    sshAuthMethod,
    assetInstallMode,
    password,
    privateKeyPath,
    privateKeyPassphrase,
    selectedSshConfigAlias,
    wslDistro,
    wslUser,
    dockerContainer,
    manualDockerContainer,
    serverUrl,
    serverName,
    serverToken,
    serverWorkspacePath,
  };

  const handleConnect = async () => {
    if (loading) {
      // Bugfix: React 还没来得及把按钮置 disabled 时，快速重复点击会启动多个 SSH host process。
      // 这里在事件入口再做一次并发保护，避免同一个 dialog 产生多条部署流并把上传进度混在一起。
      return;
    }

    const { target: nextTarget } = buildRemoteTarget(intl, formSnapshot);
    if (!nextTarget) {
      // Bugfix: 必填项缺失属于表单校验，不应该和真实连接失败共用顶部错误条。
      // 错误改为显示在对应字段下方（RDUX-27），这里只记录一次失败提交。
      setValidationAttempt((attempt) => attempt + 1);
      return;
    }

    resetFeedback();
    setAliasCredentialsPending(false);
    updatePendingRemoteTarget(nextTarget);
    setActiveProfileName(selectedSshConfigAlias?.trim() || undefined);
    // 手动设备连接完成后统一选目录；已有项目保持原来的明确目录意图。
    await startRemoteConnection(
      nextTarget,
      false,
      // 外部偏好只在入口初始化；重新读取 props 会让「新建连接」复活旧设备目录。
      pendingCompletionIntentRef.current.preferredDirectoryPath,
      {
        ...pendingCompletionIntentRef.current.options,
        directToDirectory: true,
      },
    );
  };

  const handleConfirmInstall = () => {
    logger.lifecycle.info("[remote-connection] 用户确认安装", {
      hasTarget: Boolean(pendingInstallConfirmation),
      activeRequestId: activeRequestIdRef.current,
      loading,
    });
    if (!pendingInstallConfirmation) return;
    const target = pendingInstallConfirmation;
    const intent = pendingCompletionIntentRef.current;
    setPendingInstallConfirmation(null);
    void startRemoteConnection(target, true, intent.preferredDirectoryPath, intent.options);
  };

  const handleCancelInstall = useCallback(() => {
    if (completion === "device-management" && onCancelled) {
      const background = minimizedRef.current;
      closeDialog();
      onCancelled(background);
      return;
    }
    // 安装确认可能已排入事件队列；取消先撤销归属，旧确认不能重新发起连接。
    entryEpochRef.current += 1;
    setPendingInstallConfirmation(null);
    resetFeedback();
    setCancelled(true);
  }, [
    closeDialog,
    completion,
    onCancelled,
    resetFeedback,
    setCancelled,
    setPendingInstallConfirmation,
    entryEpochRef,
    minimizedRef,
  ]);

  // 向导持有的更新在本机阶段可取消（R3 §6.3），是否取消以 Host 返回为准；远端阶段 Host 不取消。
  // 必须在撤销 epoch 之前调用：归属按当前 epoch 判断，其他入口发起的更新不受向导取消影响。
  const cancelOwnedSourceUpdate = useCallback(async (): Promise<boolean> => {
    if (!sourceManagement || !updateProfileId) return false;
    if (ownedUpdateEpochRef.current !== entryEpochRef.current) return false;
    try {
      return (await sourceManagement.cancelSourceUpdate(updateProfileId)).canceled;
    } catch (error) {
      logger.warn("[remote-connection] 取消远端服务更新失败", error);
      return false;
    }
  }, [sourceManagement, updateProfileId, ownedUpdateEpochRef, entryEpochRef]);

  const abandonConnection = useCallback(() => {
    if (completion === "device-management" && onCancelled) {
      const background = minimizedRef.current;
      closeDialog();
      onCancelled(background);
      return;
    }
    settleForceUpdate(false);
    const requestId = activeRequestIdRef.current;
    entryEpochRef.current += 1;
    setBlockedCompletion(null);
    setCompletionRunning(false);
    const sessionId = connectedSessionIdRef.current;
    if (sessionId && ownsConnectedSessionRef.current) void handleCancelSession(sessionId);
    setConnectedSessionId(null);
    updateConnectingRequestId(null);
    setLoading(false);
    // 取消先撤销 epoch，旧更新的 finally 不再有权清理 busy；在 owner 的取消入口同步收口。
    setUpgradeLoading(false);
    setPendingInstallConfirmation(null);
    setAliasCredentialsPending(false);
    resetFeedback();
    setCancelled(true);
    if (requestId) void cancelPendingRemoteConnection(requestId);
  }, [
    cancelPendingRemoteConnection,
    closeDialog,
    completion,
    onCancelled,
    updateConnectingRequestId,
    setConnectedSessionId,
    handleCancelSession,
    setCompletionRunning,
    activeRequestIdRef,
    entryEpochRef,
    minimizedRef,
    ownsConnectedSessionRef,
    resetFeedback,
    connectedSessionIdRef,
    setLoading,
    setBlockedCompletion,
    settleForceUpdate,
    setCancelled,
    setAliasCredentialsPending,
    setPendingInstallConfirmation,
    setUpgradeLoading,
  ]);

  const handleCancelConnection = useCallback(() => {
    if (!updateCancelable) {
      abandonConnection();
      return;
    }
    // Host 进入远端阶段时同步去掉可取消标记，快照稍后才到。以 Host 的取消结果为准：未取消就保持
    // 更新中，更新完成后照常继续原意图，按钮随下一份快照禁用。
    const epoch = entryEpochRef.current;
    void cancelOwnedSourceUpdate().then((canceled) => {
      if (canceled && entryEpochRef.current === epoch) abandonConnection();
    });
  }, [abandonConnection, cancelOwnedSourceUpdate, updateCancelable, entryEpochRef]);

  const handleStartPendingRemoteConnection = (automaticServerUpdateAttempted = false) => {
    if (!pendingRemoteTarget) {
      void handleConnect();
      return;
    }

    if (
      pendingRemoteTarget.kind === "ssh" &&
      !pendingRemoteTarget.password &&
      !pendingRemoteTarget.privateKeyPath
    ) {
      resetFeedback();
      setAliasCredentialsPending(true);
      return;
    }
    const intent = pendingCompletionIntentRef.current;
    void startRemoteConnection(
      pendingRemoteTarget,
      false,
      intent.preferredDirectoryPath,
      intent.options,
      automaticServerUpdateAttempted,
    );
  };

  const handleUpgradeRequiredServer = async () => {
    if (!upgradeProfileId || !pendingRemoteTarget || pendingRemoteTarget.kind === "server") return;
    if (await updateRequiredServer(upgradeProfileId, pendingRemoteTarget)) {
      handleStartPendingRemoteConnection(true);
    }
  };

  const handleDowngradeServer = async () => {
    if (!downgradeProfileId || !pendingRemoteTarget || pendingRemoteTarget.kind === "server")
      return;
    const state = sourceManagementSnapshot?.states.find(
      (candidate) => candidate.profileId === downgradeProfileId,
    );
    if (!state) return;
    const epoch = entryEpochRef.current;
    const confirmed = await confirmDialog(
      getSourceServerDowngradeConfirmation(state, intl.formatMessage),
    );
    // 确认框打开期间用户可能已取消或改选目标，旧确认不能再发起降级。
    if (!confirmed || entryEpochRef.current !== epoch) return;
    if (await updateRequiredServer(downgradeProfileId, pendingRemoteTarget, true)) {
      handleStartPendingRemoteConnection(true);
    }
  };

  const reinstallServer = reinstallProfile?.sourceServerId
    ? sourceManagementSnapshot?.servers.find(
        (server) => server.sourceServerId === reinstallProfile.sourceServerId,
      )
    : undefined;

  // Bug 原因（CR-01）：这里曾固定 deviceBusy=false 且只看 visible。设备卡或另一窗口正在更新/重启同一设备时，
  // 过时的失败页仍可再发 updateSource；Host 允许更新并存，会真的再跑一次安装。
  // 设备是否忙改读 Host 管理快照，与设备卡同一投影（更新中、重启、其他入口连接中均为“连接中”）；
  // 按 RDRI-01，此时失败页不提供入口。入口只在失败面板渲染，状态仍按“连接失败”判断。
  const reinstallDeviceBusy =
    Boolean(reinstallProfile) &&
    resolveRemoteConnectionPresentation(
      reinstallProfile?.sourceServerId
        ? getRemoteDevicePresentationInput(
            sourceManagementSnapshot,
            reinstallProfile.sourceServerId,
          )
        : (sourceManagementSnapshot?.states.find(
            (state) => state.profileId === reinstallProfile?.profileId,
          ) ?? {}),
    ).status === "connecting";

  const reinstallAvailability = resolveSourceServerReinstallAvailability({
    status: "failed",
    deviceBusy: reinstallDeviceBusy,
    installState: reinstallServer?.installState,
    lastSeenVersion: reinstallServer?.lastSeenVersion,
    localVersion: LING_VERSION,
  });

  const reinstallAvailable =
    Boolean(reinstallProfile) && reinstallAvailability.visible && reinstallAvailability.enabled;

  const handleReinstallServer = async () => {
    if (!reinstallProfile || !pendingRemoteTarget || pendingRemoteTarget.kind === "server") return;
    const epoch = entryEpochRef.current;
    const confirmed = await confirmDialog(
      getSourceServerReinstallConfirmation({
        source:
          recognizedDeviceName ??
          activeProfileName ??
          formatRemoteLinkRailTarget(pendingRemoteTarget),
        version: LING_VERSION,
        formatMessage: intl.formatMessage,
      }),
    );
    // 确认框打开期间用户可能已取消或改选目标，旧确认不能再发起重装。
    if (!confirmed || entryEpochRef.current !== epoch) return;
    // 复用更新链：运行中任务守卫与强制确认沿用更新；成功后按更新后的规则继续原连接，不再触发自动更新。
    if (await updateRequiredServer(reinstallProfile.profileId, pendingRemoteTarget)) {
      handleStartPendingRemoteConnection(true);
    }
  };

  const handleBackToConnection = useCallback(async () => {
    if (!connectedSessionId) {
      return;
    }

    resetFeedback();
    try {
      await onCancelSession(connectedSessionId);
      setConnectedSessionId(null);
      updateConnectingRequestId(null);
      resetConnectionLogs();
      setCurrentStep("settings");
    } catch (sessionError) {
      setError(getErrorMessage(sessionError));
    }
  }, [
    connectedSessionId,
    onCancelSession,
    updateConnectingRequestId,
    resetConnectionLogs,
    setConnectedSessionId,
    setCurrentStep,
    setError,
    resetFeedback,
  ]);

  const handleSelectDirectory = useCallback(
    async (path: string) => {
      if (!connectedSessionId || selectingDirectoryRef.current) {
        return;
      }

      // Bugfix: 选中远程目录后还要做 realpath、provider 同步、session 持久化和任务列表刷新。
      // 这些异步步骤之前没有独立的提交中状态，用户会看到按钮无响应；这里在入口设置状态并用 ref 防重复提交。
      const epoch = entryEpochRef.current;
      selectingDirectoryRef.current = true;
      setSelectingDirectory(true);
      resetFeedback();
      try {
        await onSelectProject(connectedSessionId, path, localWorkspacePath);
        if (entryEpochRef.current !== epoch) return;
        pendingCompletionIntentRef.current = {};
        minimizedRef.current = false;
        setDirectoryPath("");
        resetConnectionLogs();
        setCurrentStep("device");
        setConnectedSessionId(null);
        updatePendingRemoteTarget(null);
        updateConnectingRequestId(null);
        applyOpenState(false);
      } catch (selectionError) {
        if (entryEpochRef.current !== epoch) return;
        const failureState = getRemoteConnectionDirectoryFailureState({
          connectedSessionId,
          // 事件处理器只在失败时读取一次最新 snapshot，避免为了回调判断新增重复 Zustand 订阅。
          sessionStillRegistered: Boolean(
            useRemoteWorkspaceSessionStore.getState().sessionsById[connectedSessionId],
          ),
        });
        if (!failureState.connectedSessionId) {
          setConnectedSessionId(null);
          setCurrentStep(failureState.step);
          updateConnectingRequestId(null);
        }
        setError(getErrorMessage(selectionError));
      } finally {
        if (entryEpochRef.current === epoch) resetDirectorySelectionState();
      }
    },
    [
      connectedSessionId,
      localWorkspacePath,
      onSelectProject,
      resetDirectorySelectionState,
      updateConnectingRequestId,
      updatePendingRemoteTarget,
      applyOpenState,
      resetConnectionLogs,
      setConnectedSessionId,
      pendingCompletionIntentRef,
      entryEpochRef,
      setError,
      minimizedRef,
      setSelectingDirectory,
      selectingDirectoryRef,
      setCurrentStep,
      resetFeedback,
      setDirectoryPath,
    ],
  );
  return {
    formSnapshot,
    cancelOwnedSourceUpdate,
    handleConnect,
    handleCancelConnection,
    handleUpgradeRequiredServer,
    handleDowngradeServer,
    reinstallAvailable,
    handleReinstallServer,
    handleConfirmInstall,
    handleCancelInstall,
    handleStartPendingRemoteConnection,
    handleSelectDirectory,
    handleBackToConnection,
  };
}
