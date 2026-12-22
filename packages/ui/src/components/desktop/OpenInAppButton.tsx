import React from 'react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { toast } from '@/components/ui';
import { Icon } from '@/components/icon/Icon';
import { copyTextToClipboard } from '@/lib/clipboard';
import { useWaitingBlink } from '@/hooks/useDurationTicker';
import { isDesktopLocalOriginActive, isDesktopShell, openDesktopPath, openDesktopProjectInApp } from '@/lib/desktop';
import { isDesktopSshRuntimeActive, openDesktopProjectInAppOverSsh, type SshEditorOpenResult } from '@/lib/desktopSsh';
import { DEFAULT_OPEN_IN_APP_ID, OPEN_IN_APPS, OPEN_IN_SSH_APP_IDS, openAndRememberApp } from '@/lib/openInApps';
import { useOpenInAppsStore, type OpenInAppOption } from '@/stores/useOpenInAppsStore';
import { useI18n } from '@/lib/i18n';
import { traitsOf } from '@/lib/locations/traits';

function AppIcon({ app }: { app: OpenInAppOption }) {
  if (app.iconDataUrl?.startsWith('data:image/png;base64,')) {
    return <img src={app.iconDataUrl} alt="" draggable={false} className="size-4 shrink-0" />;
  }
  return <Icon name={app.icon} className="size-4" />;
}

const OpenInAppButtonComponent = ({ directory }: { directory: string }) => {
  const { t } = useI18n();
  const selectedAppId = useOpenInAppsStore((state) => state.selectedAppId);
  const availableApps = useOpenInAppsStore((state) => state.availableApps);
  const isCacheStale = useOpenInAppsStore((state) => state.isCacheStale);
  const isScanning = useOpenInAppsStore((state) => state.isScanning);
  const blink = useWaitingBlink(isScanning);
  const initialize = useOpenInAppsStore((state) => state.initialize);
  const loadInstalledApps = useOpenInAppsStore((state) => state.loadInstalledApps);
  const selectApp = useOpenInAppsStore((state) => state.selectApp);

  React.useEffect(() => {
    initialize();
  }, [initialize]);

  const isDesktopLocal = isDesktopShell() && isDesktopLocalOriginActive();
  const isDesktopSsh = !isDesktopLocal && isDesktopSshRuntimeActive();
  const apps = React.useMemo(
    () => (isDesktopSsh ? availableApps.filter((app) => OPEN_IN_SSH_APP_IDS.has(app.id)) : availableApps),
    [availableApps, isDesktopSsh],
  );

  const selectedApp = React.useMemo(() => {
    return apps.find((app) => app.id === selectedAppId)
      ?? apps.find((app) => app.id === DEFAULT_OPEN_IN_APP_ID)
      ?? apps[0]
      ?? OPEN_IN_APPS[0];
  }, [apps, selectedAppId]);

  if ((!isDesktopLocal && !isDesktopSsh) || !directory || traitsOf(directory).foreignDisk || apps.length === 0) {
    return null;
  }

  const reportSshOpen = (app: OpenInAppOption, result: SshEditorOpenResult) => {
    if (result.opened) return;
    switch (result.reason) {
      case 'launch-failed':
        toast.error(t('openInApp.toast.sshOpenFailed', { app: app.label }));
        return;
      case 'instance-changed':
        toast.error(t('openInApp.toast.sshInstanceChanged', { app: app.label }));
        return;
      case 'settings-mismatch':
        toast.error(t('openInApp.toast.sshSettingsMismatch', { app: app.label, settings: result.settings.join(', ') }));
        return;
      case 'unresolved':
        toast.error(t('openInApp.toast.sshUnresolved', { app: app.label }));
        return;
      case 'unsupported':
        toast.error(t('openInApp.toast.sshUnsupported', { app: app.label }));
    }
  };

  const handleOpen = async (app: OpenInAppOption) => {
    if (isDesktopSsh) {
      reportSshOpen(app, await openDesktopProjectInAppOverSsh(directory, app.id));
      return;
    }
    const opened = await openDesktopProjectInApp(directory, app.id, app.appName);
    if (!opened) {
      await openDesktopPath(directory, app.appName);
    }
  };

  const handleSelect = async (app: OpenInAppOption) => {
    await openAndRememberApp(() => handleOpen(app), () => selectApp(app.id));
  };

  const handleCopyPath = async () => {
    const text = directory;
    const result = await copyTextToClipboard(text);
    if (!result.ok) {
      return;
    }
    toast.success(t('openInApp.toast.pathCopied'));
  };

  const openLabel = t('openInApp.actions.openInAria', { app: selectedApp.label });
  return (
    <div className="app-region-no-drag oc-raised inline-flex shrink-0 items-center rounded-full bg-background dark:bg-surface-elevated">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="rounded-s-full rounded-e-none"
            onClick={() => void handleOpen(selectedApp)}
            aria-label={openLabel}
          >
            <span className={blink}><AppIcon app={selectedApp} /></span>
            <span className="hidden @[24rem]/chat-header:inline">{t('openInApp.actions.open')}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">{openLabel}</TooltipContent>
      </Tooltip>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="rounded-s-none rounded-e-full text-muted-foreground data-[popup-open]:bg-interactive-hover"
            aria-label={t('sessions.sidebar.session.menu.openIn')}
          >
            <Icon name="arrow-down-s" className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {apps.map((app) => (
            <DropdownMenuItem key={app.id} onSelect={() => void handleSelect(app)}>
              <AppIcon app={app} />
              <span className="truncate">{app.label}</span>
              {selectedApp.id === app.id && <Icon name="check" className="ms-auto size-4 text-foreground" />}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void handleCopyPath()}>
            <Icon name="file-copy" className="size-4" />
            {t('openInApp.actions.copyPath')}
          </DropdownMenuItem>
          {isCacheStale && (
            <DropdownMenuItem onSelect={() => void loadInstalledApps(true)}>
              <Icon name="refresh" className="size-4" />
              {t('openInApp.actions.refreshApps')}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};

export const OpenInAppButton = React.memo(OpenInAppButtonComponent);
