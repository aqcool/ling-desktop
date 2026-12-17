import EmptyState from "@/components/kokonutui/empty-state.js";
import { useCallback, useMemo, useState } from "react";
import type { MemoryProject, IServiceAccessor } from "@ling/services";
import { Alert, AlertDescription } from "@/components/ui/alert.js";
import { Button } from "@/components/ui/button.js";
import { ServiceProvider } from "@/hooks/useServices.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { useSettings, updateSettingsAndRefreshSnapshot } from "@/hooks/useSettingService.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { logger } from "@/logger.js";
import {
  SettingsScopeBlockedNotice,
  resolveSettingsScopeBlock,
  useSettingsScope,
  type SettingsScopeDevice,
} from "@/settings-scope/index.js";
import { PluginScopeMenu } from "@/settings/PluginScopeMenu.js";

import { TID_SETTINGS_MEMORY_SWITCH } from "@ling/shared/test-ids";
import { MemorySwitch } from "@/components/kokonutui/ai-memory.js";
import { MemorySettingsViewer } from "@/settings/MemorySettingsViewer.js";
import { SettingsGroup, SettingsRow } from "@/settings/SettingsPageParts.js";

interface MemorySettingsPageProps {
  workspacePath?: string | null;
  workspaceIdentity?: string | null;
  isDesktop: boolean;
  projects: readonly MemoryProject[];
}

const LOCAL_MEMORY_DEVICE = { kind: "local" } as const;

export function MemorySettingsPage(props: MemorySettingsPageProps) {
  const services = useBaseWorkspaceServices();
  // 手机保留当前 Host 的入口，不挂载桌面设备目录或申请 source-settings attachment。
  if (props.isDesktop) return <DesktopMemorySettingsPage {...props} />;
  return (
    <ServiceProvider services={services}>
      <MemoryDeviceSettings
        services={services}
        device={LOCAL_MEMORY_DEVICE}
        isDesktop={false}
        projects={props.projects}
      />
    </ServiceProvider>
  );
}

/** 设备选择与其他配置页同源；开关属于设备，不提供项目级选项。 */
function DesktopMemorySettingsPage({
  workspacePath,
  workspaceIdentity,
  isDesktop,
  projects,
}: MemorySettingsPageProps) {
  const scope = useSettingsScope({ workspacePath, workspaceIdentity });
  const groups = useMemo(
    () =>
      scope.groups
        .map((group) => ({
          ...group,
          options: group.options.filter((option) => option.kind === "user"),
        }))
        .filter((group) => group.options.length > 0),
    [scope.groups],
  );
  const blocked = resolveSettingsScopeBlock(scope, true);
  const user = scope.user.status === "ready" ? scope.user : null;

  return (
    <div className="space-y-6">
      {isDesktop ? (
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <PluginScopeMenu
            groups={groups}
            selectedScopeKey={scope.selectedScopeKey}
            selectedDevice={scope.device}
            triggerTestId="settings-memory-device-trigger"
            onScopeKeyChange={scope.setSelectedScopeKey}
          />
        </div>
      ) : null}
      {blocked ? (
        <SettingsScopeBlockedNotice state={blocked} device={scope.device} />
      ) : user ? (
        // 切换设备时卸载旧投影，防止旧开关、保存错误和 catalog 短暂显示在新设备下。
        <ServiceProvider services={user.unscopedServices} key={scope.selectedScopeKey}>
          <MemoryDeviceSettings
            services={user.unscopedServices}
            device={scope.device}
            isDesktop={isDesktop}
            projects={projects}
          />
        </ServiceProvider>
      ) : null}
    </div>
  );
}

function MemoryDeviceSettings({
  services,
  device,
  isDesktop,
  projects,
}: {
  services: IServiceAccessor;
  device: SettingsScopeDevice;
  isDesktop: boolean;
  projects: readonly MemoryProject[];
}) {
  const { intl } = useLingIntl();
  const { settings, loading, error, refresh } = useSettings({ services });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const isLocal = device.kind === "local";
  const onMemoryEnabledChange = useCallback(
    async (enabled: boolean) => {
      setSaving(true);
      setSaveError(null);
      try {
        await (async () => {
          // 原先开关固定写 base Host，远端因此无效。整次写入绑定所选设备，不同步本机设置。
          await updateSettingsAndRefreshSnapshot({
            settingService: services.settingService,
            patch: { memoryEnabled: enabled },
          });
          if (isLocal) {
            await services.onboardingRecordService
              ?.updateRecordPreferences({ memoryEnabled: enabled })
              .catch((cause: unknown) => logger.warn("[memory-settings] 回写引导记录失败", cause));
          }
        })();
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        setSaveError(message);
        logger.warn("[memory-settings] 保存设备记忆开关失败", { device, error: message });
      } finally {
        setSaving(false);
      }
    },
    [device, isLocal, services],
  );
  const readError = error instanceof Error ? error.message : error ? String(error) : null;

  return (
    <div className="space-y-6">
      {readError || saveError ? (
        <Alert data-testid="settings-memory-error">
          <AlertDescription>{readError || saveError}</AlertDescription>
          {readError ? (
            <Button variant="outline" onClick={() => void refresh()}>
              {intl.formatMessage({ id: "common.retry" })}
            </Button>
          ) : null}
        </Alert>
      ) : null}
      {!settings && !readError ? (
        <SettingsScopeBlockedNotice state="connecting" device={device} />
      ) : settings ? (
        <MemorySettingsSection
          memoryEnabled={settings.memoryEnabled === true}
          service={services.memoryService}
          onMemoryEnabledChange={onMemoryEnabledChange}
          disabled={loading || saving || Boolean(readError)}
          projectMemoryViewerAvailable={isDesktop && isLocal}
          remoteDevice={!isLocal}
          projects={projects}
        />
      ) : null}
    </div>
  );
}

function MemorySettingsSection({
  memoryEnabled,
  service,
  onMemoryEnabledChange,
  disabled,
  projectMemoryViewerAvailable,
  remoteDevice,
  projects,
}: {
  memoryEnabled: boolean;
  service: IServiceAccessor["memoryService"];
  onMemoryEnabledChange: (enabled: boolean) => Promise<void>;
  disabled: boolean;
  projectMemoryViewerAvailable: boolean;
  remoteDevice: boolean;
  projects: readonly MemoryProject[];
}) {
  const { intl } = useLingIntl();
  const label = intl.formatMessage({ id: "settings.memory.workspaceMemory" });
  return (
    <div className="space-y-6">
      <SettingsGroup>
        <SettingsRow
          searchId="settings.memory.workspaceMemory"
          label={label}
          description={intl.formatMessage({ id: "settings.memoryDescription" })}
          control={
            <MemorySwitch
              aria-label={label}
              checked={memoryEnabled}
              disabled={disabled}
              data-testid={TID_SETTINGS_MEMORY_SWITCH}
              onCheckedChange={(checked) => void onMemoryEnabledChange(checked)}
            />
          }
        />
      </SettingsGroup>
      {!projectMemoryViewerAvailable ? (
        <EmptyState data-testid={remoteDevice ? "settings-memory-remote-details" : undefined}>
          {intl.formatMessage({
            id: remoteDevice
              ? "settings.memory.viewer.remoteUnavailable"
              : "settings.memory.viewer.localOnly",
          })}
        </EmptyState>
      ) : memoryEnabled ? (
        <MemorySettingsViewer service={service} projects={projects} />
      ) : null}
    </div>
  );
}
