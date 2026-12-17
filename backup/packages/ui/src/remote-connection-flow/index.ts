import { RemoteConnectionSelection } from "@/remote-connection/RemoteConnectionSelection.js";
import { profileMatchesRemoteTarget } from "@/lib/remoteConnectionWizard.js";
import { type ComponentProps } from "react";
import { DEFAULT_REMOTE_ASSET_INSTALL_MODE, LING_VERSION, type RemoteTarget } from "@ling/shared";
import { getErrorMessage } from "@/lib/errorMessage.js";
import {
  collectRemoteFormFieldErrors,
  formatRemoteDraftPreview,
} from "@/lib/remoteConnectionWizard.js";
import { classifyRemoteConnectionError } from "@/lib/remoteConnectionPresentation.js";
import {
  RemoteConnectionConnectingStep,
  RemoteConnectionDirectoryStep,
  RemoteConnectionSettingsStep,
  formatDeviceCardMeta,
} from "@/RemoteConnectionDialogContent.js";
import { RemoteConnectionWizardHeader } from "@/RemoteConnectionWizardChrome.js";
import { type RemoteConnectionFlowOptions } from "@/remote-connection-flow/contract.js";
import { useConnectionState } from "./useConnectionState.js";
import { useConnectionLifecycle } from "./useConnectionLifecycle.js";
import { useConnectionAttempt } from "./useConnectionAttempt.js";
import { useConnectionActions } from "./useConnectionActions.js";
import { useConnectionIntents } from "./useConnectionIntents.js";
export type { RemoteConnectionFlowOptions } from "@/remote-connection-flow/contract.js";

export function useRemoteConnectionFlow(options: RemoteConnectionFlowOptions) {
  const connectionState = useConnectionState(options);
  const connectionLifecycle = useConnectionLifecycle(connectionState);
  const connectionAttempt = useConnectionAttempt(connectionState, connectionLifecycle);
  const connectionActions = useConnectionActions(
    connectionState,
    connectionLifecycle,
    connectionAttempt,
  );
  const connectionIntents = useConnectionIntents(
    connectionState,
    connectionLifecycle,
    connectionAttempt,
  );
  const {
    open,
    currentStep,
    error,
    completion,
    cancelled,
    kind,
    minimizedRef,
    applyOpenState,
    openIntentId,
    recognizedDeviceName,
    activeProfileName,
    visibleConnectionLogs,
    workspaceStepPath,
    upgradeLoading,
    errorCode,
    intl,
    pendingRemoteTarget,
    aliasCredentialsPending,
    pendingInstallConfirmation,
    pendingForceUpdate,
    backgroundReady,
    recognizedSourceServerId,
    preferredSourceServerId,
    preferredProfileId,
    sourceManagementSnapshot,
    entryEpochRef,
    pendingBackgroundCompletion,
    password,
    setPassword,
    sshConfigAliases,
    wslDistros,
    dockerContainers,
    availableKinds,
    dockerAvailable,
    discoveryLoading,
    discoveryError,
    remoteConversationWorkspaceBySourceServerId,
    onProjectIntentCleared,
    pendingCompletionIntentRef,
    updatePendingRemoteTarget,
    resetDraft,
    setDirectoryPath,
    setRecognizedDeviceName,
    setRecognizedSourceServerId,
    setKind,
    setActiveProfileName,
    setAliasCredentialsPending,
    setFocusCredentials,
    resetFeedback,
    setCurrentStep,
    setWslDistro,
    setDockerContainer,
    applySshConfigAlias,
    addingDevice,
    host,
    port,
    username,
    sshAuthMethod,
    assetInstallMode,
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
    sshConfigAliasesLoading,
    sshConfigAliasesError,
    selectedSshConfigAlias,
    currentRuntimeOptionsLoading,
    currentRuntimeOptionsError,
    remoteWorkspaceSessions,
    validationAttempt,
    focusCredentials,
    loading,
    setHost,
    setPort,
    setUsername,
    setSshAuthMethod,
    setAssetInstallMode,
    setPrivateKeyPath,
    setPrivateKeyPassphrase,
    setWslUser,
    setManualDockerContainer,
    setServerUrl,
    setServerName,
    setServerToken,
    setServerWorkspacePath,
    refreshDockerContainers,
    clearSelectedSshConfigAlias,
    consumedKindPreferenceRef,
    preferredKind,
    preferredWslDistro,
    consumedPreferredSourceServerIdRef,
    consumedPreferredProfileIdRef,
    consumedPreferredTargetRef,
    preferredTarget,
    settleForceUpdate,
    rawError,
    upgradeProfileId,
    updateCancelable,
    downgradeProfileId,
    connectedSessionId,
    recognizedServer,
    setBlockedCompletion,
    setCompletionRunning,
    connectedSessionIdRef,
    ownsConnectedSessionRef,
    handleCancelSession,
    setConnectedSessionId,
    activeRequestIdRef,
    cancelPendingRemoteConnection,
    connectingRequestId,
    setLoading,
    setPendingInstallConfirmation,
    updateConnectingRequestId,
    sourceManagement,
    setUpgradeLoading,
    applySourceManagementSnapshot,
    setError,
    directoryPath,
    directoryBrowserServices,
    localWorkspacePath,
    selectingDirectory,
    selectingDirectoryRef,
    quickOpenDirectoryData,
  } = connectionState;
  const {
    handleOpenChange,
    handleDismissRequest,
    handleCloseRequest,
    resumeBackground,
    closeDialog,
    withConfirmedDiscard,
  } = connectionLifecycle;
  const { startRemoteConnection } = connectionAttempt;
  const {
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
  } = connectionActions;
  const {
    stepCopy,
    directoryEpoch,
    displayTarget,
    waitingForSourceUpdate,
    handleSelectProfile,
    needsCredentials,
    passphraseRequired,
    currentConnectionState,
  } = connectionIntents;

  return {
    open,
    currentStep,
    error,
    handleOpenChange,
    header: {
      currentStep,
      deviceManagement: completion === "device-management",
      hideHeading: currentStep === "connecting" && !cancelled,
      title:
        currentStep === "settings" && addingDevice && preferredKind
          ? intl.formatMessage({ id: `remote.form.${kind}` })
          : stepCopy.title,
      description: stepCopy.description,
      // 表单屏头部的实时目标预览，与连接页头部的「类型 + 等宽目标」同构（RDUX-27）。
      settingsPreview:
        currentStep === "settings"
          ? { kind, target: formatRemoteDraftPreview(formSnapshot) }
          : undefined,
      onMinimize: () => {
        // Bug 原因：收起按钮过去被 loading/connectedSessionId 门禁，填写配置和连接失败
        // 等 idle 步骤会看起来像功能被删除。收起始终只改 visibility；状态清理由关闭负责。
        minimizedRef.current = true;
        applyOpenState(false);
      },
      onClose: () => {
        // Bugfix: 关闭和收起的语义不同。关闭仍走确认和取消逻辑，避免已连接但未选目录的 session 泄漏。
        // 更新进行中例外，见 handleDismissRequest。
        handleDismissRequest();
      },
    } satisfies ComponentProps<typeof RemoteConnectionWizardHeader>,
    minimizedProgress:
      !open && minimizedRef.current
        ? {
            operationId: `${openIntentId ?? 0}:${directoryEpoch}`,
            view: currentStep,
            cancelled,
            target: displayTarget,
            name: recognizedDeviceName ?? activeProfileName,
            logs: visibleConnectionLogs,
            ...(workspaceStepPath ? { workspacePath: workspaceStepPath } : {}),
            // Bug 原因：更新进行中 error 仍是触发更新的需升级错误，
            // 卡片据此显示“连接失败”。连接屏由 upgradeLoading 覆盖该错误，卡片也按进行中展示。
            error:
              upgradeLoading || waitingForSourceUpdate || errorCode === "credentials-required"
                ? ""
                : error,
            reason:
              error && !upgradeLoading
                ? intl.formatMessage({
                    id: classifyRemoteConnectionError({
                      errorCode,
                      target: pendingRemoteTarget ?? undefined,
                    }).reasonId,
                  })
                : "",
            waiting:
              aliasCredentialsPending ||
              Boolean(pendingInstallConfirmation) ||
              Boolean(pendingForceUpdate) ||
              waitingForSourceUpdate ||
              errorCode === "credentials-required",
            ready: backgroundReady,
            sourceServerId: recognizedSourceServerId ?? preferredSourceServerId,
            profileId:
              preferredProfileId ??
              sourceManagementSnapshot?.profiles.find(
                (profile) =>
                  pendingRemoteTarget &&
                  pendingRemoteTarget.kind !== "server" &&
                  profileMatchesRemoteTarget(profile, pendingRemoteTarget),
              )?.profileId,
            onCancel: () => {
              // 确认放弃后才取消本机阶段的更新；远端阶段只放弃原意图（R3 §6.3）。
              if (entryEpochRef.current === directoryEpoch)
                void handleCloseRequest(() => void cancelOwnedSourceUpdate());
            },
            onResume: () => {
              if (
                entryEpochRef.current !== directoryEpoch ||
                (backgroundReady && !pendingBackgroundCompletion.current)
              )
                return;
              resumeBackground();
            },
          }
        : null,
    aliasCredentials: aliasCredentialsPending
      ? {
          password,
          onPasswordChange: setPassword,
          onSubmit: () => {
            void handleConnect();
          },
        }
      : null,
    selectionStep: {
      snapshot: sourceManagementSnapshot,
      aliases: sshConfigAliases,
      distros: wslDistros,
      containers: dockerContainers,
      availableKinds,
      dockerAvailable,
      loading: discoveryLoading,
      discoveryError,
      remoteConversationWorkspaceBySourceServerId,
      onSelectProfile: (profile, path) => {
        onProjectIntentCleared?.();
        handleSelectProfile(profile, path, { directToDirectory: true });
      },
      onNewConnection: (nextKind) => {
        entryEpochRef.current += 1;
        pendingCompletionIntentRef.current = { options: { announceReusedConnection: true } };
        updatePendingRemoteTarget(null);
        resetDraft();
        setDirectoryPath("");
        setRecognizedDeviceName(undefined);
        setRecognizedSourceServerId(undefined);
        setKind(nextKind);
        setActiveProfileName(undefined);
        setAliasCredentialsPending(false);
        setFocusCredentials(false);
        onProjectIntentCleared?.();
        resetFeedback();
        setCurrentStep("settings");
      },
      onSelectTarget: (target) => {
        resetDraft();
        setDirectoryPath("");
        setRecognizedDeviceName(undefined);
        setRecognizedSourceServerId(undefined);
        setKind(target.kind);
        if (target.kind === "wsl") setWslDistro(target.distro ?? "");
        if (target.kind === "docker") setDockerContainer(target.container);
        setActiveProfileName(undefined);
        onProjectIntentCleared?.();
        void startRemoteConnection(target);
      },
      onSelectAlias: (alias) => {
        resetDraft();
        setDirectoryPath("");
        setRecognizedDeviceName(undefined);
        setRecognizedSourceServerId(undefined);
        setKind("ssh");
        applySshConfigAlias(alias);
        setActiveProfileName(alias.alias);
        pendingCompletionIntentRef.current = {};
        onProjectIntentCleared?.();
        resetFeedback();
        const target: RemoteTarget = {
          kind: "ssh",
          host: alias.host?.trim() || alias.alias,
          username: alias.username?.trim() ?? "",
          port: alias.port,
          sshConfigAlias: alias.alias,
          privateKeyPath: alias.privateKeyPath,
          assetInstallMode: DEFAULT_REMOTE_ASSET_INSTALL_MODE,
        };
        updatePendingRemoteTarget(target);
        if (!target.username) {
          setCurrentStep("settings");
          return;
        }
        if (!target.privateKeyPath) {
          setAliasCredentialsPending(true);
          setCurrentStep("connecting");
          return;
        }
        void startRemoteConnection(target);
      },
    } satisfies ComponentProps<typeof RemoteConnectionSelection>,
    settingsStep: {
      addingDevice,
      // 已在项目或设置选定类型时，重复切换会清空草稿并违背发起入口的选择。
      availableKinds: addingDevice && !preferredKind ? availableKinds : undefined,
      onKindChange: addingDevice
        ? (nextKind: RemoteTarget["kind"]) => {
            if (nextKind === kind) return;
            entryEpochRef.current += 1;
            resetDraft();
            setKind(nextKind);
            updatePendingRemoteTarget(null);
            setActiveProfileName(undefined);
            setRecognizedSourceServerId(undefined);
            setRecognizedDeviceName(undefined);
            resetFeedback();
          }
        : undefined,
      connectLabel:
        completion === "device-management"
          ? intl.formatMessage({ id: "remote.addAndConnect" })
          : undefined,
      kind: kind,
      host: host,
      port: port,
      username: username,
      sshAuthMethod: sshAuthMethod,
      assetInstallMode: assetInstallMode,
      password: password,
      privateKeyPath: privateKeyPath,
      privateKeyPassphrase: privateKeyPassphrase,
      wslDistro: wslDistro,
      wslUser: wslUser,
      wslDistros: wslDistros,
      dockerContainer: dockerContainer,
      manualDockerContainer: manualDockerContainer,
      serverUrl: serverUrl,
      serverName: serverName,
      serverToken: serverToken,
      serverWorkspacePath: serverWorkspacePath,
      dockerContainers: dockerContainers,
      dockerAvailable: dockerAvailable,
      sshConfigAliases: sshConfigAliases,
      sshConfigAliasesLoading: sshConfigAliasesLoading,
      sshConfigAliasesError: sshConfigAliasesError,
      selectedSshConfigAlias: selectedSshConfigAlias,
      currentRuntimeOptionsLoading: currentRuntimeOptionsLoading,
      currentRuntimeOptionsError: currentRuntimeOptionsError,
      remoteWorkspaceSessions: remoteWorkspaceSessions,
      // 错误由当前字段值实时计算，字段改为有效即消失；唯一规则来源为 collectRemoteFormFieldErrors。
      fieldErrors: validationAttempt > 0 ? collectRemoteFormFieldErrors(intl, formSnapshot) : [],
      validationAttempt,
      focusCredentials: focusCredentials,
      loading: loading,
      onBack: () => {
        if (addingDevice) {
          void handleCloseRequest();
          return;
        }
        resetFeedback();
        setCurrentStep("device");
      },
      onHostChange: setHost,
      onPortChange: setPort,
      onUsernameChange: setUsername,
      onSshAuthMethodChange: setSshAuthMethod,
      onAssetInstallModeChange: setAssetInstallMode,
      onPasswordChange: setPassword,
      onPrivateKeyPathChange: setPrivateKeyPath,
      onPrivateKeyPassphraseChange: setPrivateKeyPassphrase,
      onWslDistroChange: setWslDistro,
      onWslUserChange: setWslUser,
      onDockerContainerChange: setDockerContainer,
      onManualDockerContainerChange: setManualDockerContainer,
      onServerUrlChange: setServerUrl,
      onServerNameChange: setServerName,
      onServerTokenChange: setServerToken,
      onServerWorkspacePathChange: setServerWorkspacePath,
      onDockerContainersRefresh: refreshDockerContainers,
      onApplySshConfigAlias: applySshConfigAlias,
      onClearSelectedSshConfigAlias: clearSelectedSshConfigAlias,
      onConnect: () => {
        void handleConnect();
      },
    } satisfies ComponentProps<typeof RemoteConnectionSettingsStep>,
    connectingStep: {
      backToDevicesLabel: addingDevice
        ? intl.formatMessage({ id: "settings.source.newConnection" })
        : undefined,
      onClose: handleDismissRequest,
      onBackToDevices: () => {
        closeDialog({ keepOpen: true });
        // 返回列表不是重开同一外部入口，不能立即再次消费仍在 props 中的偏好。
        consumedKindPreferenceRef.current = preferredKind
          ? `${preferredKind}:${preferredWslDistro ?? ""}`
          : null;
        consumedPreferredSourceServerIdRef.current = preferredSourceServerId ?? null;
        consumedPreferredProfileIdRef.current = preferredProfileId ?? null;
        consumedPreferredTargetRef.current = preferredTarget ?? null;
        onProjectIntentCleared?.();
      },
      forceUpdate: pendingForceUpdate
        ? {
            ...pendingForceUpdate,
            onConfirm: () => settleForceUpdate(true),
            onCancel: handleCancelConnection,
          }
        : undefined,
      credentials: needsCredentials
        ? {
            passphrase: passphraseRequired,
            value: passphraseRequired ? privateKeyPassphrase : password,
            onChange: passphraseRequired ? setPrivateKeyPassphrase : setPassword,
            onSubmit: () => {
              if (pendingRemoteTarget?.kind !== "ssh") return;
              const value = passphraseRequired ? privateKeyPassphrase : password;
              if (!value) return;
              const target = {
                ...pendingRemoteTarget,
                ...(passphraseRequired ? { privateKeyPassphrase: value } : { password: value }),
              };
              const intent = pendingCompletionIntentRef.current;
              setAliasCredentialsPending(false);
              void startRemoteConnection(
                target,
                false,
                intent.preferredDirectoryPath,
                intent.options,
              );
            },
          }
        : undefined,
      onMinimize: () => {
        minimizedRef.current = true;
        applyOpenState(false);
      },
      kind: kind,
      logs: visibleConnectionLogs,
      errorMessage: error,
      errorCode: errorCode,
      rawError: rawError,
      upgradeTarget: sourceManagementSnapshot?.states.find(
        (state) =>
          state.profileId === upgradeProfileId ||
          sourceManagementSnapshot.profiles.some(
            (profile) =>
              profile.profileId === state.profileId &&
              pendingRemoteTarget &&
              pendingRemoteTarget.kind !== "server" &&
              profileMatchesRemoteTarget(profile, pendingRemoteTarget),
          ),
      )?.upgradeTarget,
      cancelled: cancelled,
      onCancelConnection: handleCancelConnection,
      loading: loading || upgradeLoading,
      upgradeRequired: Boolean(upgradeProfileId),
      upgradeLoading: upgradeLoading && !pendingForceUpdate,
      updateCancelable: updateCancelable && !pendingForceUpdate,
      onUpgrade: () => {
        void handleUpgradeRequiredServer();
      },
      downgradedFrom: sourceManagementSnapshot?.states.find(
        (state) => state.profileId === upgradeProfileId,
      )?.downgradedFrom,
      downgradeVersion: sourceManagementSnapshot?.states.find(
        (state) => state.profileId === downgradeProfileId,
      )?.currentVersion,
      onDowngrade: downgradeProfileId
        ? () => {
            void handleDowngradeServer();
          }
        : undefined,
      onReinstall: reinstallAvailable
        ? () => {
            void handleReinstallServer();
          }
        : undefined,
      // 带项目目录时，设备连上不算完成；成功打开目录后向导直接关闭，连接屏不会显示全部完成。
      connectionReady: Boolean(connectedSessionId) && !error && !workspaceStepPath,
      workspacePath: workspaceStepPath,
      onContinueToDirectory: () => setCurrentStep("directory"),
      target: pendingRemoteTarget,
      recognizedDeviceName: recognizedDeviceName,
      profileName: activeProfileName,
      recognizedDeviceMeta: recognizedServer ? formatDeviceCardMeta(recognizedServer) : undefined,
      localVersion: LING_VERSION,
      onUseRemoteDownload:
        pendingRemoteTarget?.kind === "ssh"
          ? () => {
              const target = {
                ...pendingRemoteTarget,
                assetInstallMode: "remote-download" as const,
              };
              const intent = pendingCompletionIntentRef.current;
              updatePendingRemoteTarget(target);
              void startRemoteConnection(
                target,
                false,
                intent.preferredDirectoryPath,
                intent.options,
              );
            }
          : undefined,
      installConfirmation: pendingInstallConfirmation
        ? {
            target: pendingInstallConfirmation,
            preview: currentConnectionState?.installPreview,
            onConfirm: () => {
              if (entryEpochRef.current !== directoryEpoch) return;
              handleConfirmInstall();
            },
            onCancel: handleCancelInstall,
          }
        : undefined,
      onBack: () => {
        void withConfirmedDiscard(async () => {
          const epoch = ++entryEpochRef.current;
          setBlockedCompletion(null);
          setCompletionRunning(false);
          const sessionId = connectedSessionIdRef.current;
          if (sessionId && ownsConnectedSessionRef.current) void handleCancelSession(sessionId);
          setConnectedSessionId(null);
          activeRequestIdRef.current = null;
          if (loading) {
            await cancelPendingRemoteConnection(connectingRequestId ?? undefined);
            if (entryEpochRef.current !== epoch) return;
            setLoading(false);
          }
          setFocusCredentials(errorCode === "credentials-required");
          setPendingInstallConfirmation(null);
          resetFeedback();
          updateConnectingRequestId(null);
          setCurrentStep("settings");
        });
      },
      onRetry: () => {
        if (errorCode !== "source-server-identity-change-pending") {
          handleStartPendingRemoteConnection();
          return;
        }
        const profileId =
          preferredProfileId ??
          sourceManagementSnapshot?.profiles.find(
            (profile) =>
              pendingRemoteTarget &&
              pendingRemoteTarget.kind !== "server" &&
              profileMatchesRemoteTarget(profile, pendingRemoteTarget),
          )?.profileId;
        if (!profileId || !sourceManagement) return;
        const epoch = entryEpochRef.current;
        void (async () => {
          if (entryEpochRef.current !== epoch) return;
          setUpgradeLoading(true);
          try {
            const snapshot = await sourceManagement.confirmIdentityChange(profileId);
            if (entryEpochRef.current !== epoch) return;
            applySourceManagementSnapshot(snapshot);
            setUpgradeLoading(false);
            handleStartPendingRemoteConnection();
          } catch (cause) {
            if (entryEpochRef.current === epoch) setError(getErrorMessage(cause));
          } finally {
            if (entryEpochRef.current === epoch) setUpgradeLoading(false);
          }
        })();
      },
    } satisfies ComponentProps<typeof RemoteConnectionConnectingStep>,
    directoryStep: {
      directoryPath,
      onDirectoryPathChange: (path) => {
        if (entryEpochRef.current === directoryEpoch) setDirectoryPath(path);
      },
      services: directoryBrowserServices,
      remoteTarget: pendingRemoteTarget,
      sourceServerId: recognizedSourceServerId,
      localWorkspacePath: localWorkspacePath,
      selecting: selectingDirectory,
      onSelect: (path) => {
        void handleSelectDirectory(path);
      },
      onBack: () => {
        void withConfirmedDiscard(handleBackToConnection);
      },
      onCancel: () => {
        void handleCloseRequest();
      },
      onChooseLater: () => {
        // 只释放未绑定项目的临时 attachment；Host 的设备连接独立保留。
        if (!selectingDirectoryRef.current) closeDialog();
      },
      deviceName: recognizedDeviceName,
      profileName: activeProfileName,
      deviceVersion: recognizedServer?.lastSeenVersion,
      onRenameDevice:
        recognizedSourceServerId && sourceManagement
          ? async (name) => {
              const snapshot = await sourceManagement.renameSource(recognizedSourceServerId, name);
              if (entryEpochRef.current !== directoryEpoch) return;
              applySourceManagementSnapshot(snapshot);
              setRecognizedDeviceName(name);
            }
          : undefined,
      quickOpenPaths: quickOpenDirectoryData.paths,
      quickOpenEntries: quickOpenDirectoryData.entries,
    } satisfies ComponentProps<typeof RemoteConnectionDirectoryStep>,
  };
}
