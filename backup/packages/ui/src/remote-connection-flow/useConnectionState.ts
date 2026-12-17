import { profileMatchesRemoteTarget } from "@/lib/remoteConnectionWizard.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { resolveWorkspaceKey, type SourceServerRunningTask, type RemoteTarget } from "@ling/shared";
import { useCancelPendingRemoteConnection } from "@/hooks/useCancelPendingRemoteConnection.js";
import { useConfirmDialogStore } from "@/store/confirmDialogStore.js";
import { useConfirmDialog } from "@/hooks/useConfirmDialog.js";
import { useRemoteConnectionForm } from "@/hooks/useRemoteConnectionForm.js";
import { useRemoteConnectionLogs } from "@/hooks/useRemoteConnectionLogs.js";
import { useSourceServerManagementSnapshot } from "@/hooks/useSourceServerManagementSnapshot.js";
import { useSourceServerOperationLogs } from "@/hooks/useSourceServerOperationLogs.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { getErrorMessage } from "@/lib/errorMessage.js";
import { formatTaskRelativeTime } from "@/lib/taskListItemPresentation.js";
import { isRemoteConnectionFlowActive } from "@/lib/remoteConnectionDialogState.js";
import { logger } from "@/logger.js";
import { useRemoteBoundaryAcknowledgement } from "@/RemoteConnectionDialogContent.js";
import { type RemoteWizardStep } from "@/RemoteConnectionWizardChrome.js";
import { useRemoteWorkspaceSessionStore } from "@/store/remoteWorkspaceSessionStore.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import {
  normalizeRemoteConnectionOptions,
  type RemoteConnectionFlowOptions,
} from "@/remote-connection-flow/contract.js";
import type { RemoteConnectionCompletionIntent } from "./completionIntent.js";

export function useConnectionState(options: RemoteConnectionFlowOptions) {
  const {
    openIntentId,
    completion,
    onDeviceConnected,
    onCancelled,
    onConnect,
    onConnectionReady,
    onSelectProject,
    onCancelSession,
    localWorkspacePath,
    controlledOpen,
    onOpenChange,
    isWindowsDesktop,
    remoteWorkspaceSessions,
    onFlowActiveChange,
    onFlowRequestIdChange,
    onFlowTargetChange,
    preferredKind,
    preferredWslDistro,
    preferredSourceServerId,
    preferredProfileId,
    preferredDirectoryPath,
    preferredTarget,
    onProjectIntentCleared,
    initialFailure,
  } = normalizeRemoteConnectionOptions(options);

  const addingDevice =
    completion === "device-management" &&
    !preferredSourceServerId &&
    !preferredProfileId &&
    !preferredTarget;

  const { intl, locale } = useLingIntl();

  const confirmDialog = useConfirmDialog();

  const acknowledgeBoundary = useRemoteBoundaryAcknowledgement();

  const cancelPendingRemoteConnection = useCancelPendingRemoteConnection();

  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);

  const [loading, setLoading] = useState(false);

  const minimizedRef = useRef(false);

  const confirmationPending = useConfirmDialogStore((state) => Boolean(state.pendingRequest));

  const [discardPending, setDiscardPending] = useState(false);

  const [completionRunning, setCompletionRunning] = useState(false);

  const [blockedCompletion, setBlockedCompletion] = useState<(() => Promise<void>) | null>(null);

  const applyOpenState = useCallback(
    (nextOpen: boolean) => {
      onOpenChange?.(nextOpen);
      if (controlledOpen === undefined) {
        setUncontrolledOpen(nextOpen);
      }
    },
    [onOpenChange, controlledOpen],
  );

  useEffect(() => {
    if (confirmationPending || discardPending || !blockedCompletion) return;
    // 在关闭确认的 owner 处理完选择后重入，避免确认关闭与完成回调抢跑。
    setBlockedCompletion(null);
    const epoch = entryEpochRef.current;
    setCompletionRunning(true);
    void blockedCompletion()
      .catch((cause) => {
        if (entryEpochRef.current !== epoch) return;
        setError(getErrorMessage(cause));
        setCurrentStep("connecting");
        applyOpenState(true);
      })
      .finally(() => {
        if (entryEpochRef.current === epoch) setCompletionRunning(false);
      });
  }, [confirmationPending, discardPending, blockedCompletion, applyOpenState]);

  const pendingBackgroundCompletion = useRef<(() => Promise<void>) | null>(null);

  const [backgroundReady, setBackgroundReady] = useState(false);

  const [aliasCredentialsPending, setAliasCredentialsPending] = useState(false);

  const activeRequestIdRef = useRef<string | null>(null);

  const entryEpochRef = useRef(0);

  const refreshingIntentRef = useRef<number | null>(null);

  const [refreshingIntent, setRefreshingIntent] = useState(false);

  const consumedOpenIntentIdRef = useRef<number | undefined>(undefined);

  const [cancelled, setCancelled] = useState(false);

  const [error, setError] = useState("");

  const [errorCode, setErrorCode] = useState<string>();

  const [rawError, setRawError] = useState<string>();

  // 0 表示尚未提交；每次提交校验失败递增，表单据此显示内联错误并聚焦第一个出错字段（RDUX-27）。
  const [validationAttempt, setValidationAttempt] = useState(0);

  const [focusCredentials, setFocusCredentials] = useState(false);

  const [directoryPath, setDirectoryPath] = useState("");

  const consumedKindPreferenceRef = useRef<string | null>(null);

  const [step, setCurrentStep] = useState<RemoteWizardStep>("device");

  // Root 常驻挂载，设置入口的首帧也直接展示分类表单，不等待 effect 隐藏旧选择屏。
  const currentStep = addingDevice && step === "device" ? "settings" : step;

  const ownsConnectedSessionRef = useRef(false);

  const [connectedSessionId, setConnectedSessionIdState] = useState<string | null>(null);

  const connectedSessionIdRef = useRef<string | null>(null);

  const setConnectedSessionId = useCallback((sessionId: string | null) => {
    connectedSessionIdRef.current = sessionId;
    setConnectedSessionIdState(sessionId);
  }, []);

  const [connectingRequestId, setConnectingRequestId] = useState<string | null>(null);

  const [pendingRemoteTarget, setPendingRemoteTarget] = useState<RemoteTarget | null>(null);

  const [pendingInstallConfirmation, setPendingInstallConfirmation] = useState<RemoteTarget | null>(
    null,
  );

  const [upgradeProfileId, setUpgradeProfileId] = useState<string | null>(null);

  // Desktop 较旧时可显式切换的线路；与 upgradeProfileId 互斥，由同一份 Host 快照定位。
  // Bug 原因：关闭向导、改选线路等重置点曾只清空 upgradeProfileId，项目入口以非升级失败
  // 打开另一条线路时不会重新定位，旧线路的切换入口和更新日志会带过去。两者同属当前连接
  // 意图，凡清空 upgradeProfileId 处必须同时清空它。
  const [downgradeProfileId, setDowngradeProfileId] = useState<string | null>(null);

  const [upgradeLoading, setUpgradeLoading] = useState(false);

  // 本向导发起的更新所属的意图 epoch。确认身份也借 upgradeLoading 显示进行中，但它只是一次连接，
  // 不是“向导持有的更新”；关闭是否等同收起只看这里（RDUX-10 例外）。
  const ownedUpdateEpochRef = useRef<number | null>(null);

  const [pendingForceUpdate, setPendingForceUpdate] = useState<{
    tasks?: SourceServerRunningTask[];
  } | null>(null);

  const forceDecisionRef = useRef<((confirmed: boolean) => void) | null>(null);

  const settleForceUpdate = useCallback((confirmed: boolean) => {
    const resolve = forceDecisionRef.current;
    forceDecisionRef.current = null;
    setPendingForceUpdate(null);
    resolve?.(confirmed);
  }, []);

  useEffect(
    () => () => {
      forceDecisionRef.current?.(false);
      forceDecisionRef.current = null;
    },
    [],
  );

  const [recognizedDeviceName, setRecognizedDeviceName] = useState<string | undefined>();

  const [recognizedSourceServerId, setRecognizedSourceServerId] = useState<string | undefined>();

  const [
    remoteConversationWorkspaceBySourceServerId,
    setRemoteConversationWorkspaceBySourceServerId,
  ] = useState<Record<string, { workspacePath: string; lastResolvedAt: number }>>({});

  /** 当前连接使用的线路名（SSH alias / 线路 displayName）；无名线路由消费方回退 user@host:port。 */
  const [activeProfileName, setActiveProfileName] = useState<string | undefined>();

  const consumedPreferredSourceServerIdRef = useRef<string | null>(null);

  const consumedPreferredProfileIdRef = useRef<string | null>(null);

  const consumedPreferredTargetRef = useRef<RemoteTarget | null>(null);

  const pendingCompletionIntentRef = useRef<RemoteConnectionCompletionIntent>({});

  const [selectingDirectory, setSelectingDirectory] = useState(false);

  const selectingDirectoryRef = useRef(false);

  const { connectionLogs, resetConnectionLogs, appendConnectionLog } =
    useRemoteConnectionLogs(connectingRequestId);

  // 连接成功后要打开的项目目录；有值时连接屏多一步“打开项目目录”。
  const [workspaceStepPath, setWorkspaceStepPath] = useState<string>();

  const open = controlledOpen ?? uncontrolledOpen;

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
    wslDistro,
    wslUser,
    dockerContainer,
    manualDockerContainer,
    serverUrl,
    serverName,
    serverToken,
    serverWorkspacePath,
    sshConfigAliases,
    sshConfigAliasesLoading,
    sshConfigAliasesError,
    selectedSshConfigAlias,
    dockerAvailable,
    wslDistros,
    dockerContainers,
    availableKinds,
    setKind,
    setHost,
    setPort,
    setUsername,
    setSshAuthMethod,
    setAssetInstallMode,
    setPassword,
    setPrivateKeyPath,
    setPrivateKeyPassphrase,
    setWslDistro,
    setWslUser,
    setDockerContainer,
    setManualDockerContainer,
    setServerUrl,
    setServerName,
    setServerToken,
    setServerWorkspacePath,
    refreshDockerContainers,
    applySshConfigAlias,
    clearSelectedSshConfigAlias,
    currentRuntimeOptionsLoading,
    currentRuntimeOptionsError,
    resetDraft,
    discoveryLoading,
    discoveryError,
  } = useRemoteConnectionForm({
    open,
    isWindowsDesktop,
    preferredKind,
    preferredWslDistro,
    preserveDraftOnOpen: true,
    discoverAll: !addingDevice,
  });

  const directoryBrowserServices = useRemoteWorkspaceSessionStore((state) =>
    connectedSessionId ? (state.sessionsById[connectedSessionId]?.services ?? null) : null,
  );

  const baseServices = useBaseWorkspaceServices();

  const sourceManagement = baseServices.sourceServerManagementService;

  // 合同层：管理快照统一走 useSourceServerManagementSnapshot（双事件订阅 + in-flight/queued 队列 + generation 判序），
  // 不再各自手写订阅（§8.1.4 全部消费方收敛为统一 hook）。
  const { snapshot: sourceManagementSnapshot, applySnapshot: applySourceManagementSnapshot } =
    useSourceServerManagementSnapshot(sourceManagement, { enabled: open || minimizedRef.current });

  // RDRI-01：重新安装按“重试”的同一规则定位线路。更新日志只在 Host 报告该线路正在更新时并入，
  // 不新增需要在各重置点清空的向导状态。
  const reinstallProfile = useMemo(() => {
    if (!pendingRemoteTarget || pendingRemoteTarget.kind === "server") return undefined;
    const profiles = (sourceManagementSnapshot?.profiles ?? []).filter(
      (profile) => profile.lifecycleState !== "retired",
    );
    return (
      profiles.find((profile) => profile.profileId === preferredProfileId) ??
      profiles.find((profile) => profileMatchesRemoteTarget(profile, pendingRemoteTarget))
    );
  }, [pendingRemoteTarget, preferredProfileId, sourceManagementSnapshot]);

  const reinstallUpdating = Boolean(
    reinstallProfile &&
    sourceManagementSnapshot?.states.some(
      (state) => state.profileId === reinstallProfile.profileId && state.state === "updating",
    ),
  );

  // 升级与切换远端互斥，二者都走 Host 更新链，向导展示同一线路的操作日志。
  const updateProfileId =
    upgradeProfileId ??
    downgradeProfileId ??
    (reinstallUpdating ? (reinstallProfile?.profileId ?? null) : null);

  const { logsByProfileId: sourceOperationLogs } = useSourceServerOperationLogs(
    sourceManagement,
    updateProfileId ? [updateProfileId] : [],
  );

  // R3 §6.3：更新是否处于可取消的本机阶段只读 Host 快照，Renderer 不按日志阶段自行推断。
  const updateCancelable =
    upgradeLoading &&
    Boolean(
      updateProfileId &&
      sourceManagementSnapshot?.states.some(
        (state) => state.profileId === updateProfileId && state.updateCancelable === true,
      ),
    );

  useEffect(() => {
    if (
      !open &&
      currentStep === "device" &&
      !pendingRemoteTarget &&
      !connectedSessionId &&
      !loading
    ) {
      consumedKindPreferenceRef.current = null;
      consumedPreferredSourceServerIdRef.current = null;
      consumedPreferredProfileIdRef.current = null;
    }
  }, [open, currentStep, pendingRemoteTarget, connectedSessionId, loading]);

  useEffect(() => {
    if (!open) return;
    let disposed = false;
    void baseServices.settingService
      .get()
      .then((settings) => {
        if (!disposed) {
          setRemoteConversationWorkspaceBySourceServerId(
            settings.remoteConversationWorkspaceBySourceServerId ?? {},
          );
        }
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
    };
  }, [baseServices.settingService, open]);

  const flowSnapshot = useMemo(
    () => ({
      currentStep,
      loading,
      connectedSessionId,
    }),
    [connectedSessionId, currentStep, loading],
  );

  const connecting = isRemoteConnectionFlowActive(flowSnapshot) || upgradeLoading;

  const flowActive = connecting || Boolean(blockedCompletion) || completionRunning;

  const recognizedServer = useMemo(
    () =>
      recognizedSourceServerId
        ? (sourceManagementSnapshot?.servers.find(
            (server) => server.sourceServerId === recognizedSourceServerId,
          ) ?? null)
        : null,
    [recognizedSourceServerId, sourceManagementSnapshot],
  );

  const visibleConnectionLogs = useMemo(() => {
    const updateLogs = updateProfileId ? (sourceOperationLogs[updateProfileId] ?? []) : [];
    return [
      ...(connectingRequestId
        ? connectionLogs
        : rawError === initialFailure?.message
          ? (initialFailure?.logs ?? [])
          : []),
      ...updateLogs.map((entry, index) => ({
        id: `source-update-${entry.timestamp}-${entry.phase}-${index}`,
        level: entry.level,
        message: `[source-server:${entry.phase}] ${entry.message}${
          entry.progress === undefined || /^(?:upload|download) progress:/u.test(entry.message)
            ? ""
            : ` ${(entry.progress * 100).toFixed(1)}%`
        }`,
        timestamp: new Date(entry.timestamp).toLocaleTimeString(locale, {
          hour12: false,
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      })),
    ];
  }, [
    connectionLogs,
    connectingRequestId,
    initialFailure,
    rawError,
    locale,
    sourceOperationLogs,
    updateProfileId,
  ]);

  const quickOpenDirectoryData = useMemo(() => {
    if (!recognizedSourceServerId || !sourceManagementSnapshot) {
      return {
        paths: [] as Array<{ path: string; label?: string }>,
        entries: [] as Array<{ path: string; label?: string }>,
      };
    }
    const localEntries = sourceManagementSnapshot.workspaceHistory
      .filter(
        (entry) =>
          entry.sourceServerId === recognizedSourceServerId &&
          remoteConversationWorkspaceBySourceServerId[recognizedSourceServerId]?.workspacePath !==
            entry.workspacePath,
      )
      .sort((left, right) => right.lastOpenedAt - left.lastOpenedAt);
    const localKeys = new Set(localEntries.map((entry) => resolveWorkspaceKey(entry)));
    const server = sourceManagementSnapshot.servers.find(
      (candidate) => candidate.sourceServerId === recognizedSourceServerId,
    );
    return {
      paths: localEntries.slice(0, 3).map((entry) => ({
        path: entry.workspacePath,
        // 原型 q-time：本地记录显示相对时间（昨天 / 8月20日），远端记录显示「远端记录」。
        label: formatTaskRelativeTime(entry.lastOpenedAt, intl),
      })),
      entries: (server?.declaredWorkspaces ?? [])
        .filter((entry) => !localKeys.has(resolveWorkspaceKey(entry)))
        .map((entry) => ({
          path: entry.workspacePath,
          label: intl.formatMessage({ id: "remote.remoteRecord" }),
        })),
    };
  }, [
    intl,
    recognizedSourceServerId,
    remoteConversationWorkspaceBySourceServerId,
    sourceManagementSnapshot,
  ]);

  const backgroundActive = minimizedRef.current;

  useEffect(() => {
    // 后台完成消费后即使 loading/open 都未改变，也必须释放 Root 的入口门禁。
    onFlowActiveChange?.(flowActive || backgroundActive);
  }, [flowActive, backgroundActive, onFlowActiveChange]);

  const updateConnectingRequestId = useCallback(
    (requestId: string | null) => {
      activeRequestIdRef.current = requestId;
      setConnectingRequestId(requestId);
      onFlowRequestIdChange?.(requestId);
    },
    [onFlowRequestIdChange],
  );

  const updatePendingRemoteTarget = useCallback(
    (target: RemoteTarget | null) => {
      setPendingRemoteTarget(target);
      // 已保存 WSL 线路曾只更新连接目标，返回配置却使用空值或上一线路的表单。
      // 在接受目标的同一入口回填两项，省略参数也必须清空旧输入。
      if (target?.kind === "wsl") {
        setWslDistro(target.distro ?? "");
        setWslUser(target.user ?? "");
      }
      // 在 onConnect 前同步告知通知层；最小化不清空目标，退出或改选沿用同一清理入口。
      onFlowTargetChange?.(target);
    },
    [onFlowTargetChange, setWslDistro, setWslUser],
  );

  useEffect(() => () => onFlowTargetChange?.(null), [onFlowTargetChange]);

  /** 连接成功后由本 flow 打开指定目录时才有“打开项目目录”这一步；设备管理和交给调用方的完成没有。 */
  const resolveWorkspaceStepPath = (path?: string) =>
    completion !== "device-management" && !onConnectionReady && path?.trim()
      ? path.trim()
      : undefined;

  const resetFeedback = useCallback(() => {
    setCancelled(false);
    setError("");
    setErrorCode(undefined);
    setRawError(undefined);
    setValidationAttempt(0);
  }, []);

  const resetDirectorySelectionState = useCallback(() => {
    selectingDirectoryRef.current = false;
    setSelectingDirectory(false);
  }, []);

  const handleCancelSession = useCallback(
    async (sessionId: string) => {
      try {
        await onCancelSession(sessionId);
      } catch (sessionError) {
        logger.warn("[SSHDialog] 释放未确认的远程 session 失败:", {
          sessionId,
          error: sessionError,
        });
      }
    },
    [onCancelSession],
  );
  return {
    settleForceUpdate,
    entryEpochRef,
    setBlockedCompletion,
    setCompletionRunning,
    minimizedRef,
    pendingBackgroundCompletion,
    setBackgroundReady,
    refreshingIntentRef,
    setRefreshingIntent,
    resetDraft,
    setDirectoryPath,
    consumedKindPreferenceRef,
    consumedPreferredSourceServerIdRef,
    consumedPreferredProfileIdRef,
    consumedPreferredTargetRef,
    setAliasCredentialsPending,
    setFocusCredentials,
    connectedSessionIdRef,
    ownsConnectedSessionRef,
    handleCancelSession,
    loading,
    currentStep,
    cancelPendingRemoteConnection,
    connectingRequestId,
    resetFeedback,
    setLoading,
    resetDirectorySelectionState,
    resetConnectionLogs,
    setCurrentStep,
    addingDevice,
    setConnectedSessionId,
    updatePendingRemoteTarget,
    setPendingInstallConfirmation,
    setUpgradeProfileId,
    setDowngradeProfileId,
    setUpgradeLoading,
    setRecognizedDeviceName,
    setRecognizedSourceServerId,
    setActiveProfileName,
    pendingCompletionIntentRef,
    setWorkspaceStepPath,
    updateConnectingRequestId,
    applyOpenState,
    confirmDialog,
    intl,
    connectedSessionId,
    setDiscardPending,
    onCancelled,
    upgradeLoading,
    ownedUpdateEpochRef,
    sourceManagement,
    applySourceManagementSnapshot,
    setPendingForceUpdate,
    forceDecisionRef,
    setError,
    setErrorCode,
    setRawError,
    activeRequestIdRef,
    resolveWorkspaceStepPath,
    onConnect,
    completion,
    acknowledgeBoundary,
    onDeviceConnected,
    onConnectionReady,
    appendConnectionLog,
    onSelectProject,
    localWorkspacePath,
    onProjectIntentCleared,
    setCancelled,
    openIntentId,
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
    setValidationAttempt,
    pendingInstallConfirmation,
    updateProfileId,
    updateCancelable,
    pendingRemoteTarget,
    upgradeProfileId,
    downgradeProfileId,
    sourceManagementSnapshot,
    reinstallProfile,
    recognizedDeviceName,
    activeProfileName,
    onCancelSession,
    selectingDirectoryRef,
    setSelectingDirectory,
    setKind,
    setHost,
    setPort,
    setUsername,
    setPassword,
    setPrivateKeyPath,
    setPrivateKeyPassphrase,
    setSshAuthMethod,
    setAssetInstallMode,
    setWslDistro,
    setWslUser,
    setDockerContainer,
    setManualDockerContainer,
    setServerUrl,
    setServerName,
    setServerToken,
    preferredDirectoryPath,
    baseServices,
    open,
    consumedOpenIntentIdRef,
    connecting,
    preferredKind,
    availableKinds,
    preferredWslDistro,
    preferredTarget,
    preferredProfileId,
    preferredSourceServerId,
    initialFailure,
    refreshingIntent,
    errorCode,
    error,
    cancelled,
    rawError,
    aliasCredentialsPending,
    visibleConnectionLogs,
    workspaceStepPath,
    pendingForceUpdate,
    backgroundReady,
    recognizedSourceServerId,
    sshConfigAliases,
    wslDistros,
    dockerContainers,
    dockerAvailable,
    discoveryLoading,
    discoveryError,
    remoteConversationWorkspaceBySourceServerId,
    applySshConfigAlias,
    sshConfigAliasesLoading,
    sshConfigAliasesError,
    currentRuntimeOptionsLoading,
    currentRuntimeOptionsError,
    remoteWorkspaceSessions,
    validationAttempt,
    focusCredentials,
    setServerWorkspacePath,
    refreshDockerContainers,
    clearSelectedSshConfigAlias,
    recognizedServer,
    directoryPath,
    directoryBrowserServices,
    selectingDirectory,
    quickOpenDirectoryData,
  };
}
