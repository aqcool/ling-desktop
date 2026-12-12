import type { RemoteConnectionOpenPreference } from "@/app-shell/types.js";
import { profileMatchesRemoteTarget } from "@/lib/remoteConnectionWizard.js";
import { useEffect, useEffectEvent, useMemo } from "react";
import {
  isSameSourceServerUpdateTarget,
  DEFAULT_REMOTE_ASSET_INSTALL_MODE,
  SOURCE_SERVER_UPDATE_IN_PROGRESS_ERROR_CODE,
  type ConnectionProfile,
  type RemoteTarget,
} from "@ling/shared";
import { getErrorMessage } from "@/lib/errorMessage.js";
import {
  buildRemoteTargetFromProfile,
  findPreferredSourceConnectionProfile,
  getRemoteWizardStepCopy,
} from "@/lib/remoteConnectionWizard.js";
import {
  classifyRemoteConnectionError,
  formatRemoteConnectionError,
} from "@/lib/remoteConnectionPresentation.js";
import { formatRemoteLinkRailTarget } from "@/remote-connection/RemoteLinkRail.js";
import { loadConnectionProfileCredentials } from "@/root/reconnectRemoteWorkspaceHistoryEntry.js";
import type { useConnectionState } from "./useConnectionState.js";
import type { useConnectionLifecycle } from "./useConnectionLifecycle.js";
import type { useConnectionAttempt } from "./useConnectionAttempt.js";

export function useConnectionIntents(
  connectionState: ReturnType<typeof useConnectionState>,
  connectionLifecycle: ReturnType<typeof useConnectionLifecycle>,
  connectionAttempt: ReturnType<typeof useConnectionAttempt>,
) {
  const {
    updatePendingRemoteTarget,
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
    setCurrentStep,
    setWorkspaceStepPath,
    resolveWorkspaceStepPath,
    pendingCompletionIntentRef,
    preferredDirectoryPath,
    setErrorCode,
    setRawError,
    setError,
    intl,
    setPendingInstallConfirmation,
    entryEpochRef,
    resetFeedback,
    setUpgradeProfileId,
    setDowngradeProfileId,
    setDirectoryPath,
    setActiveProfileName,
    setRecognizedSourceServerId,
    setRecognizedDeviceName,
    sourceManagementSnapshot,
    baseServices,
    minimizedRef,
    sourceManagement,
    refreshingIntentRef,
    setRefreshingIntent,
    applySourceManagementSnapshot,
    open,
    openIntentId,
    consumedOpenIntentIdRef,
    connecting,
    preferredKind,
    availableKinds,
    resetDraft,
    preferredWslDistro,
    preferredTarget,
    preferredProfileId,
    preferredSourceServerId,
    consumedKindPreferenceRef,
    setFocusCredentials,
    initialFailure,
    currentStep,
    pendingRemoteTarget,
    connectedSessionId,
    loading,
    consumedPreferredTargetRef,
    consumedPreferredProfileIdRef,
    refreshingIntent,
    consumedPreferredSourceServerIdRef,
    errorCode,
    kind,
    activeProfileName,
    recognizedDeviceName,
    error,
    upgradeLoading,
    cancelled,
    rawError,
    aliasCredentialsPending,
    upgradeProfileId,
  } = connectionState;
  const { closeDialog, resumeBackground } = connectionLifecycle;
  const { resumeRequiredServerUpdate, startRemoteConnection } = connectionAttempt;

  const acceptInitialFailure = (
    target: RemoteTarget,
    initialFailure?: RemoteConnectionOpenPreference["initialFailure"],
  ) => {
    if (!initialFailure) return false;
    if (initialFailure.code === "source-server-upgrade-required" && initialFailure.failedTarget) {
      target = { ...target, ...initialFailure.failedTarget };
    }
    if (
      (initialFailure.code === "source-server-install-required" ||
        initialFailure.code === "source-server-upgrade-required") &&
      target.kind === "wsl"
    ) {
      target = initialFailure.resolvedWslTarget ?? target;
    }
    updatePendingRemoteTarget(target);
    setKind(target.kind);
    if (target.kind === "ssh") {
      setHost(target.host);
      setPort(String(target.port ?? 22));
      setUsername(target.username);
      setPassword(target.password ?? "");
      setPrivateKeyPath(target.privateKeyPath ?? "");
      setPrivateKeyPassphrase(target.privateKeyPassphrase ?? "");
      setSshAuthMethod(target.privateKeyPath ? "privateKey" : "password");
      setAssetInstallMode(target.assetInstallMode ?? DEFAULT_REMOTE_ASSET_INSTALL_MODE);
    } else if (target.kind === "wsl") {
      setWslDistro(target.distro ?? "");
      setWslUser(target.user ?? "");
    } else if (target.kind === "docker") {
      setDockerContainer(target.container);
      setManualDockerContainer(target.container);
    } else {
      setServerUrl(target.url);
      setServerName(target.name ?? "");
      setServerToken(target.token ?? "");
    }
    setCurrentStep("connecting");
    setWorkspaceStepPath(
      resolveWorkspaceStepPath(
        pendingCompletionIntentRef.current.preferredDirectoryPath ?? preferredDirectoryPath,
      ),
    );
    setErrorCode(initialFailure.code);
    setRawError(initialFailure.message);
    setError(
      formatRemoteConnectionError({
        fallback: initialFailure.message,
        reasonCode: initialFailure.code,
        formatMessage: intl.formatMessage,
      }),
    );
    if (initialFailure.code === "source-server-install-required")
      setPendingInstallConfirmation(target);
    if (initialFailure.code === "source-server-upgrade-required" && target.kind !== "server") {
      void resumeRequiredServerUpdate(
        target,
        pendingCompletionIntentRef.current,
        entryEpochRef.current,
        false,
        initialFailure.profileId,
      );
    }
    return true;
  };

  const handleSelectProfile = (
    profile: ConnectionProfile,
    preferredDirectoryPath?: string,
    selectOptions?: {
      initialFailure?: RemoteConnectionOpenPreference["initialFailure"];
      directToDirectory?: boolean;
      localWorkspacePath?: string;
    },
  ) => {
    const entryEpoch = ++entryEpochRef.current;
    resetFeedback();
    setPendingInstallConfirmation(null);
    setUpgradeProfileId(null);
    setDowngradeProfileId(null);
    // 凭据缺失时也保留目录意图，不能等真正拨号才记录。
    pendingCompletionIntentRef.current = { preferredDirectoryPath, options: selectOptions };
    // Bug 原因：下面在拨号前就进入连接屏（读取或补凭据），阶段数必须同时按本次目录意图计算。
    setWorkspaceStepPath(resolveWorkspaceStepPath(preferredDirectoryPath));
    setDirectoryPath("");
    setActiveProfileName(profile.displayName);
    setRecognizedSourceServerId(profile.sourceServerId);
    setRecognizedDeviceName(
      sourceManagementSnapshot?.servers.find(
        (server) => server.sourceServerId === profile.sourceServerId,
      )?.displayName,
    );
    // Bug 原因：外部连接入口过去先在原界面直接执行 connectProfile，导致 toast、静默连接和
    // 弹窗进度三套反馈并存。精确 Profile intent 在加载凭据前就进入连接屏，后续安装/升级/
    // 失败/重试全部由同一个连接步骤承接。
    setCurrentStep("connecting");
    void (async () => {
      try {
        const target = buildRemoteTargetFromProfile(profile);
        const failure = selectOptions?.initialFailure;
        if (
          failure?.code === "source-server-upgrade-required" &&
          failure.failedTarget &&
          !isSameSourceServerUpdateTarget(target, failure.failedTarget)
        ) {
          // 新 Profile 的凭据也不能混入旧失败目标；先交回原身份，让恢复校验提供显式重试。
          acceptInitialFailure(failure.failedTarget, failure);
          return;
        }
        setKind(target.kind);
        // Bug 原因：设备首屏之前只把 Profile 的非敏感 metadata 传给 Host，
        // Host manager.connect 不会替 UI 解析 credential refs，密码线路因此必然认证失败。
        const credentials = await loadConnectionProfileCredentials({
          profile,
          loadCredential: baseServices.credentialService.load,
        });
        if (entryEpochRef.current !== entryEpoch) return;
        if (target.kind === "ssh") {
          const hasPasswordAuth = Boolean(credentials?.password);
          const expectsPrivateKeyPassphrase =
            profile.target.kind === "ssh" &&
            Boolean(profile.target.privateKeyPassphraseCredentialKey);
          const hasPrivateKeyAuth = Boolean(
            target.privateKeyPath &&
            (!expectsPrivateKeyPassphrase || credentials?.privateKeyPassphrase),
          );
          if (!hasPasswordAuth && !hasPrivateKeyAuth) {
            // Bug 原因：Profile ref 存在但 value 缺失时，旧路径仍以空认证 target 发起 SSH，
            // 把“需要交互凭据”误报成服务端认证失败。认证链不完整必须在网络调用前 fail closed。
            updatePendingRemoteTarget(target);
            // 补凭据时仍保留原线路配置，返回设置不能变成空白的新连接。
            setKind("ssh");
            // 自动换目标不能混用常驻表单中上一设备的凭据，缺凭据只能重新输入。
            setPassword("");
            setPrivateKeyPassphrase("");
            setServerToken("");
            setHost(target.host);
            setPort(String(target.port ?? 22));
            setUsername(target.username);
            setPrivateKeyPath(target.privateKeyPath ?? "");
            setSshAuthMethod(target.privateKeyPath ? "privateKey" : "password");
            setAssetInstallMode(target.assetInstallMode ?? DEFAULT_REMOTE_ASSET_INSTALL_MODE);
            setErrorCode("credentials-required");
            setError(intl.formatMessage({ id: "remote.error.credentialsRequired" }));
            return;
          }
        }
        const targetWithCredentials =
          target.kind === "ssh" && credentials
            ? {
                ...target,
                ...(credentials.password ? { password: credentials.password } : {}),
                ...(credentials.privateKeyPassphrase
                  ? {
                      privateKeyPassphrase: credentials.privateKeyPassphrase,
                    }
                  : {}),
              }
            : target;
        // 已保存线路可能直接进入连接屏；返回修改用户名/密钥时必须编辑这条线路，而非旧表单草稿。
        if (targetWithCredentials.kind === "ssh") {
          setHost(targetWithCredentials.host);
          setPort(String(targetWithCredentials.port ?? 22));
          setUsername(targetWithCredentials.username);
          setPrivateKeyPath(targetWithCredentials.privateKeyPath ?? "");
          setSshAuthMethod(targetWithCredentials.privateKeyPath ? "privateKey" : "password");
          setPassword(targetWithCredentials.password ?? "");
          setPrivateKeyPassphrase(targetWithCredentials.privateKeyPassphrase ?? "");
          setAssetInstallMode(
            targetWithCredentials.assetInstallMode ?? DEFAULT_REMOTE_ASSET_INSTALL_MODE,
          );
        }
        updatePendingRemoteTarget(targetWithCredentials);
        if (acceptInitialFailure(targetWithCredentials, selectOptions?.initialFailure)) return;
        await startRemoteConnection(
          targetWithCredentials,
          false,
          preferredDirectoryPath,
          selectOptions,
        );
      } catch (cause) {
        if (entryEpochRef.current !== entryEpoch) return;
        setError(getErrorMessage(cause));
        setCurrentStep("connecting");
      }
    })();
  };

  const acceptOpenIntent = useEffectEvent(() => {
    // 新入口先撤销旧 epoch/等待点，再由下面的偏好 effect 消费；恢复卡片不走这里。
    const wasBackground = minimizedRef.current;
    closeDialog({ keepOpen: true });
    if (wasBackground && sourceManagement) {
      const epoch = entryEpochRef.current;
      refreshingIntentRef.current = epoch;
      setRefreshingIntent(true);
      // 后台订阅保持存活，新入口仍须先读最新 Profile，不能消费旧快照的已编辑线路。
      void sourceManagement
        .getSnapshot()
        .then((snapshot) => {
          if (entryEpochRef.current === epoch) applySourceManagementSnapshot(snapshot);
        })
        .catch((cause) => {
          if (entryEpochRef.current === epoch) setError(getErrorMessage(cause));
        })
        .finally(() => {
          if (refreshingIntentRef.current !== epoch) return;
          refreshingIntentRef.current = null;
          setRefreshingIntent(false);
        });
    }
  });

  useEffect(() => {
    if (!open || openIntentId === undefined || consumedOpenIntentIdRef.current === openIntentId)
      return;
    consumedOpenIntentIdRef.current = openIntentId;
    // Root 用 flowActive 拒绝新增意图；显式替换已有 openIntentId 仍需撤销等待中的完成动作。
    if (connecting) return;
    acceptOpenIntent();
  }, [open, openIntentId, connecting, consumedOpenIntentIdRef]);

  const applyKindPreference = useEffectEvent(() => {
    if (!preferredKind || !availableKinds.includes(preferredKind)) return;
    // 外部 WSL/UNC 意图只在新入口消费一次；恢复收起的表单不能覆盖用户草稿。
    resetDraft();
    setKind(preferredKind);
    if (preferredKind === "wsl") setWslDistro(preferredWslDistro ?? "");
    setCurrentStep("settings");
  });

  useEffect(() => {
    if (!open || !preferredKind || preferredTarget || preferredProfileId || preferredSourceServerId)
      return;
    const key = `${preferredKind}:${preferredWslDistro ?? ""}`;
    if (consumedKindPreferenceRef.current === key) return;
    consumedKindPreferenceRef.current = key;
    applyKindPreference();
  }, [
    open,
    preferredKind,
    preferredWslDistro,
    preferredTarget,
    preferredProfileId,
    preferredSourceServerId,
    openIntentId,
    consumedKindPreferenceRef,
  ]);

  const applyPreferredTarget = useEffectEvent((target: RemoteTarget) => {
    entryEpochRef.current += 1;
    setFocusCredentials(false);
    // 只替换地址会把上一目标的密码/token 带进新请求；清理发生在换目标而非收起时。
    setPassword("");
    setPrivateKeyPassphrase("");
    setServerToken("");
    setKind(target.kind);
    updatePendingRemoteTarget(target);
    pendingCompletionIntentRef.current = {
      preferredDirectoryPath,
      options: { directToDirectory: true },
    };
    if (target.kind === "ssh") {
      setHost(target.host);
      setPort(String(target.port ?? 22));
      setUsername(target.username);
      setPrivateKeyPath(target.privateKeyPath ?? "");
      setSshAuthMethod(target.privateKeyPath ? "privateKey" : "password");
      // 已有线路必须沿用保存的下载侧，不能被新建表单的默认值覆盖。
      setAssetInstallMode(target.assetInstallMode ?? DEFAULT_REMOTE_ASSET_INSTALL_MODE);
    } else if (target.kind === "wsl") {
      setWslDistro(target.distro ?? "");
      setWslUser(target.user ?? "");
    } else if (target.kind === "docker") {
      setManualDockerContainer(target.container);
      setDockerContainer(target.container);
    } else {
      setServerUrl(target.url);
      setServerName(target.name ?? "");
    }
    if (!acceptInitialFailure(target, initialFailure)) setCurrentStep("settings");
  });

  useEffect(() => {
    if (
      !open &&
      currentStep === "device" &&
      !pendingRemoteTarget &&
      !connectedSessionId &&
      !loading
    )
      consumedPreferredTargetRef.current = null;
    if (
      !open ||
      !preferredTarget ||
      preferredProfileId ||
      loading ||
      connectedSessionId ||
      consumedPreferredTargetRef.current === preferredTarget
    )
      return;
    consumedPreferredTargetRef.current = preferredTarget;
    applyPreferredTarget(preferredTarget);
  }, [
    open,
    preferredTarget,
    preferredProfileId,
    loading,
    connectedSessionId,
    currentStep,
    pendingRemoteTarget,
    openIntentId,
    consumedPreferredTargetRef,
  ]);

  const openPreferredSourceDirectory = useEffectEvent((profile: ConnectionProfile) => {
    handleSelectProfile(profile, undefined, { directToDirectory: true });
  });

  const openPreferredProfile = useEffectEvent((profile: ConnectionProfile) => {
    handleSelectProfile(profile, preferredDirectoryPath, {
      directToDirectory: true,
      initialFailure,
    });
  });

  useEffect(() => {
    if (
      !open ||
      !preferredProfileId ||
      refreshingIntentRef.current !== null ||
      loading ||
      connectedSessionId ||
      consumedPreferredProfileIdRef.current === preferredProfileId ||
      !sourceManagementSnapshot
    ) {
      return;
    }
    const profile = sourceManagementSnapshot.profiles.find(
      (candidate) =>
        candidate.profileId === preferredProfileId && candidate.lifecycleState !== "retired",
    );
    if (!profile) return;

    consumedPreferredProfileIdRef.current = preferredProfileId;
    openPreferredProfile(profile);
  }, [
    connectedSessionId,
    loading,
    open,
    openIntentId,
    preferredProfileId,
    refreshingIntent,
    sourceManagementSnapshot,
    refreshingIntentRef,
    consumedPreferredProfileIdRef,
  ]);

  useEffect(() => {
    if (
      !open ||
      !preferredSourceServerId ||
      refreshingIntentRef.current !== null ||
      loading ||
      connectedSessionId ||
      consumedPreferredSourceServerIdRef.current === preferredSourceServerId ||
      !sourceManagementSnapshot
    ) {
      return;
    }
    const profile = findPreferredSourceConnectionProfile(
      sourceManagementSnapshot,
      preferredSourceServerId,
    );
    if (!profile) return;

    // Bug 原因：侧栏设备组虽然已知 sourceServerId，弹窗入口过去只接受连接类型，
    // 打开后只能重置到设备首屏。这里一次性消费设备意图，并复用设备卡既有直达目录链路。
    consumedPreferredSourceServerIdRef.current = preferredSourceServerId;
    openPreferredSourceDirectory(profile);
  }, [
    connectedSessionId,
    loading,
    open,
    openIntentId,
    preferredSourceServerId,
    refreshingIntent,
    sourceManagementSnapshot,
    refreshingIntentRef,
    consumedPreferredSourceServerIdRef,
  ]);

  // Bug 原因（ZCT-2116085848489570304 复审）：更新由其他入口发起时，Host 拒绝本次连接
  // （source-server-update-in-progress，R3 §6.3）。它是等待点，但副题与后台卡片只看 error 是否为空，
  // 显示成“连接失败”。等待点按“正在更新远端服务”展示，卡片按等待处理，与连接屏的状态一致。
  const waitingForSourceUpdate = errorCode === SOURCE_SERVER_UPDATE_IN_PROGRESS_ERROR_CODE;

  const stepCopy = getRemoteWizardStepCopy(intl, currentStep, kind, {
    lineName:
      activeProfileName ??
      (pendingRemoteTarget ? formatRemoteLinkRailTarget(pendingRemoteTarget) : undefined),
    deviceName: recognizedDeviceName,
    connectionReady: Boolean(connectedSessionId) && !error,
    hasError: Boolean(error),
    updating: upgradeLoading || waitingForSourceUpdate,
    cancelled,
  });

  const credentialCategory = classifyRemoteConnectionError({
    errorCode,
    error: rawError ?? error,
  }).category;

  const needsCredentials =
    aliasCredentialsPending ||
    credentialCategory === "credentials" ||
    credentialCategory === "authentication";

  const passphraseRequired =
    pendingRemoteTarget?.kind === "ssh" && Boolean(pendingRemoteTarget.privateKeyPath);

  const currentConnectionState = sourceManagementSnapshot?.states.find(
    (state) =>
      state.profileId === upgradeProfileId ||
      sourceManagementSnapshot.profiles.some(
        (profile) =>
          profile.profileId === state.profileId &&
          pendingRemoteTarget &&
          pendingRemoteTarget.kind !== "server" &&
          profileMatchesRemoteTarget(profile, pendingRemoteTarget),
      ),
  );

  const resumeOpenedBackground = useEffectEvent(() => {
    // 普通入口只更新受控 open，曾绕过后台恢复，导致已完成结果挂在没有继续入口的连接页。
    // 复用同一恢复动作：在途时解除后台标记，完成后一次消费结果，保留取消与代际保护。
    if (minimizedRef.current) resumeBackground();
  });

  useEffect(() => {
    if (open) resumeOpenedBackground();
  }, [open]);

  const displayTarget = useMemo(
    () =>
      pendingRemoteTarget?.kind === "ssh"
        ? {
            kind: "ssh" as const,
            host: pendingRemoteTarget.host,
            username: pendingRemoteTarget.username,
            port: pendingRemoteTarget.port,
          }
        : pendingRemoteTarget?.kind === "server"
          ? {
              kind: "server" as const,
              url: pendingRemoteTarget.url,
              name: pendingRemoteTarget.name,
            }
          : pendingRemoteTarget,
    [pendingRemoteTarget],
  );

  const directoryEpoch = entryEpochRef.current;
  return {
    stepCopy,
    directoryEpoch,
    displayTarget,
    waitingForSourceUpdate,
    handleSelectProfile,
    needsCredentials,
    passphraseRequired,
    currentConnectionState,
  };
}
