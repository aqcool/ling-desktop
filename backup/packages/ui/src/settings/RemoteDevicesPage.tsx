import { useMemo } from "react";
import { getWorkspaceSourceServerId } from "@/conversation-workspace-target/sourceIdentity.js";
import { setPendingSettingsSectionIntent } from "@/lib/settingsNavigation.js";
import { useOptionalProjectDirectory } from "@/project-sidebar/index.js";
import { resolveRecentRemoteProjectPreference } from "@/project-sidebar/remote-project-connection.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { useLingStore } from "@/store/StoreProvider.js";
import { useTabStore } from "@/store/TabStoreProvider.js";
import { isWorkspaceTab } from "@/store/tabStore.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { useSettings } from "@/hooks/useSettingService.js";
import { useSourceServerManagementSnapshot } from "@/hooks/useSourceServerManagementSnapshot.js";
import { useOptionalRemoteWorkspaceController } from "@/remote/useRemoteWorkspaceController.js";
import { SourceServerManagementPanel } from "@/settings/SourceServerManagementPanel.js";
import type { RemoteConnectionOpenPreference } from "@/app-shell/types.js";

interface RemoteDevicesPageProps {
  isWindowsDesktop?: boolean;
  targetSourceServerId?: string;
  targetSourceServerDetails: boolean;
  onTargetSourceServerFocused: () => void;
  onOpenRemoteWorkspace?: (preference?: RemoteConnectionOpenPreference) => void;
  onBack?: () => void;
}

export function RemoteDevicesPage({
  isWindowsDesktop,
  targetSourceServerId,
  targetSourceServerDetails,
  onTargetSourceServerFocused,
  onOpenRemoteWorkspace,
  onBack,
}: RemoteDevicesPageProps) {
  const { intl } = useLingIntl();
  const services = useBaseWorkspaceServices();
  const sourceManagement = services.sourceServerManagementService;
  const { settings: sharedSettings, update: updateSharedSettings } = useSettings({ services });
  const { snapshot: sourceManagementSnapshot } =
    useSourceServerManagementSnapshot(sourceManagement);
  const tabs = useTabStore((state) => state.tabs);
  const workspaceTabs = useMemo(() => tabs.filter(isWorkspaceTab), [tabs]);
  const projectDirectory = useOptionalProjectDirectory();
  const remoteWorkspaceController = useOptionalRemoteWorkspaceController();
  const hideProjectDeviceNames = useLingStore((state) => state.hideProjectDeviceNames);
  const setHideProjectDeviceNames = useLingStore((state) => state.setHideProjectDeviceNames);
  const activateTab = useTabStore((state) => state.activateTab);
  const openSettingsTab = useTabStore((state) => state.openSettingsTab);
  return sharedSettings && sourceManagement ? (
    <SourceServerManagementPanel
      isWindowsDesktop={isWindowsDesktop}
      targetSourceServerId={targetSourceServerId}
      targetSourceServerDetails={targetSourceServerDetails}
      onTargetSourceServerFocused={onTargetSourceServerFocused}
      management={sourceManagement}
      onCreateConnection={
        onOpenRemoteWorkspace
          ? (preferredKind) =>
              onOpenRemoteWorkspace({ completion: "device-management", preferredKind })
          : undefined
      }
      onConnectProfile={
        remoteWorkspaceController
          ? (profileId) =>
              remoteWorkspaceController.dispatch({
                type: "connect-device",
                profileId,
                effect: "device-management",
              })
          : onOpenRemoteWorkspace
            ? (profileId) =>
                onOpenRemoteWorkspace({
                  preferredProfileId: profileId,
                  completion: "device-management",
                })
            : undefined
      }
      onDisconnectSource={
        remoteWorkspaceController
          ? (sourceServerId) =>
              remoteWorkspaceController.dispatch({
                type: "disconnect-device",
                sourceServerId,
              })
          : undefined
      }
      onOpenProject={
        onOpenRemoteWorkspace
          ? async (sourceServerId, path, profileId) => {
              // 仅传目录会被 Root 当成新建；复用侧栏唯一目录 owner，同步固定原入口。
              const preference =
                projectDirectory &&
                resolveRecentRemoteProjectPreference(projectDirectory.directory, {
                  sourceServerId,
                  path,
                  profileId,
                });
              if (!preference) {
                throw Object.assign(new Error("remote-project.entry-not-found"), {
                  code: "recent-project-unresolved",
                });
              }
              onBack?.();
              onOpenRemoteWorkspace(preference);
            }
          : undefined
      }
      onShowUpdateDetails={(sourceServerId) => {
        setPendingSettingsSectionIntent("remoteDevices", {
          sourceServerId,
          sourceServerDetails: true,
        });
        openSettingsTab();
      }}
      workspaceTabs={workspaceTabs}
      onShowInSidebar={(sourceServerId) => {
        const target = workspaceTabs.find(
          (tab) =>
            getWorkspaceSourceServerId(tab, {
              workspaceHistory: sourceManagementSnapshot?.workspaceHistory,
            }) === sourceServerId,
        );
        onBack?.();
        if (target) {
          // 已确认只需返回设备工作区；旧项目 DOM 标识已移除，不再异步查找并抢占焦点。
          activateTab(target.id);
        }
      }}
      settings={sharedSettings}
      onUpdateSettings={updateSharedSettings}
      hideProjectDeviceNames={hideProjectDeviceNames}
      onHideProjectDeviceNamesChange={setHideProjectDeviceNames}
    />
  ) : (
    <p className="text-ui-sm text-remote-foreground-muted">
      {intl.formatMessage({
        id: sharedSettings ? "settings.source.empty" : "common.loading",
      })}
    </p>
  );
}
