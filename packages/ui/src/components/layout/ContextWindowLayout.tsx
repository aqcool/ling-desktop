import React from 'react';
import { ContextPanelLauncher } from './ContextPanelLauncher';
import { WorkspaceFrame } from './WorkspaceFrame';
import { ContextPanel } from './ContextPanel';
import { ContextSurfacePanes } from './ContextSurfacePanes';
import { GuestHosts } from './GuestHosts';
import { ProjectActionsProvider } from './ProjectActionsProvider';
import { ZoneDropOverlay } from './ZoneDropOverlay';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { WindowsWindowControls } from '@/components/desktop/WindowsWindowControls';
import { useSessionListSync } from '@/components/session/sidebar/list/useSessionListSync';
import { DiffWorkerProvider } from '@/contexts/DiffWorkerProvider';
import { DiagnosticDialogAvailableContext } from '@/lib/diagnostics/dialog-availability';
import { useDesktopWindowControlsLayout } from '@/hooks/useDesktopWindowControlsLayout';
import { useTrafficLightHeaderHeight } from '@/hooks/useTrafficLightHeaderHeight';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { useTerminalSessionKeepalive } from '@/hooks/useTerminalSessionKeepalive';
import { useContextWindowPanel } from '@/hooks/useContextWindowPanel';
import { returnPanelToOwner } from '@/lib/contextWindow/panel';
import { Icon } from '@/components/icon/Icon';
import { DESKTOP_HEADER_QUIET_ICON_BUTTON_CLASS } from './headerIconButtonClass';
import { getInlineStartSide, useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { isZoneShown } from '@/lib/workspace/zones';
import { normalizeContextPanelDirectoryKey, useUIStore } from '@/stores/useUIStore';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { useSessions } from '@/sync/sync-context';

const folderName = (path: string | undefined): string => path?.replace(/\\/g, '/').replace(/\/+$/, '').split('/').pop() ?? '';

const useFollowedLabel = (): string => {
  const sessionId = useSessionUIStore((state) => state.currentSessionId);
  const sessions = useSessions();
  const directory = useEffectiveDirectory();
  const title = sessionId ? sessions.find((session) => session.id === sessionId)?.title?.trim() : '';
  return title || folderName(directory);
};

const ContextWindowHeader: React.FC = () => {
  const { t, direction } = useI18n();
  const label = useFollowedLabel();
  const headerRef = React.useRef<HTMLElement | null>(null);
  useTrafficLightHeaderHeight(headerRef);
  const macosMajor = globalThis.window?.__LING_MACOS_MAJOR__ ?? 0;
  const hasMacTrafficLights = Number.isFinite(macosMajor) && macosMajor > 0;
  const { usesFramelessChrome, side } = useDesktopWindowControlsLayout();
  const controlsAtStart = usesFramelessChrome && side === getInlineStartSide(direction);
  const controlsAtEnd = usesFramelessChrome && !controlsAtStart;
  const macosHeight = hasMacTrafficLights ? (macosMajor >= 26 ? 'h-10 min-h-[40px]' : macosMajor <= 15 ? 'h-14' : 'h-12') : 'h-12';
  return (
    <header
      ref={headerRef}
      data-theme-part="header"
      className={cn(
        'app-region-drag relative flex shrink-0 select-none items-center gap-3',
        // oxlint-disable-next-line ling/no-physical-sides -- window chrome is physical
        hasMacTrafficLights ? 'pl-[88px]' : direction === 'rtl' && controlsAtEnd ? 'pl-0' : 'pl-3',
        // oxlint-disable-next-line ling/no-physical-sides -- window chrome is physical
        direction === 'ltr' && controlsAtEnd ? 'pr-0' : 'pr-3',
        macosHeight,
      )}
    >
      {controlsAtStart ? <WindowsWindowControls visible position={side} /> : null}
      <span dir="auto" className="oc-ui-start-align min-w-0 flex-1 truncate typography-ui-label text-muted-foreground">
        {label}
      </span>
      <button type="button" className={cn('app-region-no-drag', DESKTOP_HEADER_QUIET_ICON_BUTTON_CLASS)}
        onClick={returnPanelToOwner} title={t('contextPanel.window.return')} aria-label={t('contextPanel.window.return')}>
        <Icon name="picture-in-picture-2" className="size-4" />
      </button>
      {controlsAtEnd ? <WindowsWindowControls visible position={side} /> : null}
    </header>
  );
};

const CenterEmptyHint: React.FC = () => {
  const { t } = useI18n();
  const directory = useEffectiveDirectory();
  const directoryKey = directory ? normalizeContextPanelDirectoryKey(directory) : '';
  const shown = useUIStore((state) => isZoneShown(
    directoryKey ? state.contextPanelByDirectory[directoryKey] : undefined,
    state.contextSurfaceZones,
    'bottom',
  ));
  if (shown) return null;
  if (directoryKey) return <div className="absolute inset-0 z-10"><ContextPanelLauncher key={directoryKey} /></div>;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-6 text-center typography-ui-label text-muted-foreground">
      {t('contextPanel.window.empty')}
    </div>
  );
};

export const ContextWindowLayout: React.FC = () => {
  useSessionListSync({ isVSCode: false });
  useTerminalSessionKeepalive();
  useContextWindowPanel();

  return (
    <DiagnosticDialogAvailableContext.Provider value><DiffWorkerProvider>
      <ProjectActionsProvider>
        <WorkspaceFrame panelWindow>
          <ContextWindowHeader />
          <div className="relative flex min-h-0 flex-1 overflow-hidden" data-page-scroll-lock="true">
            <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden" data-page-scroll-lock="true" data-workspace-row="true">
              <ContextPanel zone="left" variant="side" />
              <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden" data-page-scroll-lock="true" data-chat-area="true">
                <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" data-workspace-chat="true" data-workspace-center="">
                  <ContextPanel zone="bottom" variant="center" />
                  <CenterEmptyHint />
                </div>
                <ContextPanel zone="right" variant="side" />
                <ContextSurfacePanes />
                <ZoneDropOverlay />
              </div>
            </div>

            <ErrorBoundary><GuestHosts /></ErrorBoundary>
          </div>
        </WorkspaceFrame>
      </ProjectActionsProvider>
    </DiffWorkerProvider></DiagnosticDialogAvailableContext.Provider>
  );
};
