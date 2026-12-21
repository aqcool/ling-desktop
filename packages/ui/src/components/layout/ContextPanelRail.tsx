import React from 'react';
import { Popover } from '@base-ui/react/popover';
import { Icon } from '@/components/icon/Icon';
import { Button } from '@/components/ui/button';
import { useGuestBadgeStore } from '@/lib/guests/badge-store';
import { useI18n } from '@/lib/i18n';
import { useDraftRemoteTarget } from '@/lib/locations/useDraftRemoteTarget';
import { panelContentDirectory } from '@/lib/spaces/space-creation-requests';
import { normalizePath } from '@/lib/pathNormalization';
import { changeRequestCopy } from '@/lib/source-control/changeRequestCopy';
import { isPluginContextPanelMode, pluginIdFromMode } from '@/lib/surfaces/modes';
import type { ContextSurfaceDescriptor } from '@/lib/surfaces/registry';
import { shownContextModes } from '@/lib/workspace/zones';
import { useUIStore } from '@/stores/useUIStore';
import { getSafeStorage } from '@/stores/utils/safeStorage';
import { ContextRailSurfacesDialog } from './ContextRailSurfacesDialog';
import { GuestIcon } from './GuestRailIcon';
import { contextSurfaceShortcut, useContextRailSurfaces } from './useContextRailSurfaces';
import { countWaitingReceivedPages, useReceivedPagesStore } from '@/components/chat/sharePages/received/receivedPagesStore';
import { useGitStore } from '@/stores/useGitStore';
import { useProjectRepositories } from '@/hooks/useProjectRepositories';
import { useRuntimeAPIs } from '@/hooks/useRuntimeAPIs';
import { runBackgroundNetworkTask } from '@/lib/background-network';
import { countChangedFiles } from '@/lib/projectRepositories';
import { sessionEvents } from '@/lib/sessionEvents';
import { useGuestListeningStore } from '@/lib/guests/microphone';
import { useLeadSessionSelector } from '@/sync/live-session-hooks';
import { getLeadDigest } from '@/lib/sessionLead';

const countLeadQuestions = (session: Parameters<typeof getLeadDigest>[0]) => getLeadDigest(session)?.questions.length ?? 0;
const PIN_KEY = 'ling.resourceLauncher.pins';
const DEFAULT_PINS = ['editor', 'git', 'terminal', 'browser', 'context', 'notes'];

function readPins(): string[] {
  const raw = getSafeStorage().getItem(PIN_KEY);
  if (!raw) return DEFAULT_PINS;
  try {
    const ids: unknown = JSON.parse(raw);
    if (Array.isArray(ids) && ids.every((id) => typeof id === 'string')) return [...new Set(ids)];
  } catch {
    // A corrupt preference should not block opening resources.
  }
  return DEFAULT_PINS;
}

export function ContextPanelRail({ onOpen }: { onOpen?: () => void }) {
  const { t } = useI18n();
  const draft = useDraftRemoteTarget();
  const { directoryKey, effectiveDirectory, currentId, panelState, surfaces, changeRequestTerm } = useContextRailSurfaces();
  const contextSurfaceZones = useUIStore((state) => state.contextSurfaceZones);
  const workStatusPanelVisible = useUIStore((state) => state.workStatusPanelVisible);
  const gitRoot = panelContentDirectory(draft, effectiveDirectory ?? null);
  const overrides = useUIStore((state) => state.shortcutOverrides);
  const [pins, setPins] = React.useState(readPins);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [configure, setConfigure] = React.useState(false);
  const savePins = (next: string[]) => {
    getSafeStorage().setItem(PIN_KEY, JSON.stringify(next));
    setPins(next);
  };
  const reset = () => {
    const ui = useUIStore.getState();
    ui.setContextRailOrder([]);
    ui.setContextRailHiddenSurfaces([]);
    savePins(DEFAULT_PINS);
    setMenuOpen(false);
  };
  const guestBadges = useGuestBadgeStore((state) => state.countByGuest);
  const guestListening = useGuestListeningStore((state) => state.captureCountByGuest);
  const waitingPagesCount = useReceivedPagesStore(countWaitingReceivedPages);
  const waiting = useLeadSessionSelector(currentId, effectiveDirectory || undefined, countLeadQuestions);
  const shownModes = React.useMemo(
    () => shownContextModes(panelState, contextSurfaceZones),
    [contextSurfaceZones, panelState],
  );
  const showsGitBadge = !workStatusPanelVisible && surfaces.some((surface) => surface.id === 'git');
  const repositories = useProjectRepositories(gitRoot, { visible: showsGitBadge, background: true });
  const changedFilesCount = showsGitBadge ? countChangedFiles(repositories) : 0;
  const { gitDirectory } = repositories;
  const { git } = useRuntimeAPIs();
  const ensureGitStatus = useGitStore((state) => state.ensureStatus);
  const fetchGitStatus = useGitStore((state) => state.fetchStatus);
  React.useEffect(() => {
    if (showsGitBadge || !git || !gitRoot || !gitDirectory || gitDirectory === gitRoot) return;
    void runBackgroundNetworkTask(() => ensureGitStatus(gitDirectory, git));
    const root = normalizePath(gitRoot);
    const repository = normalizePath(gitDirectory);
    return sessionEvents.onGitRefreshHint((hint) => {
      const hinted = normalizePath(hint.directory);
      if (hinted !== root && hinted !== repository) return;
      void runBackgroundNetworkTask(() => fetchGitStatus(gitDirectory, git, { silent: true }));
    });
  }, [ensureGitStatus, fetchGitStatus, git, gitDirectory, gitRoot, showsGitBadge]);

  const open = ({ mode }: ContextSurfaceDescriptor) => {
    const ui = useUIStore.getState();
    if (!shownContextModes(ui.contextPanelByDirectory[directoryKey], ui.contextSurfaceZones).has(mode)) {
      ui.openContextSurface(directoryKey, mode);
    }
    if (isPluginContextPanelMode(mode)) useGuestBadgeStore.getState().clearBadge(pluginIdFromMode(mode));
    setMenuOpen(false);
    onOpen?.();
  };
  const label = (surface: ContextSurfaceDescriptor) => surface.label ?? t(changeRequestCopy(surface.labelKey, changeRequestTerm));
  const more = t('sessions.sidebar.header.actions.more');

  const status = (surface: ContextSurfaceDescriptor, label: string) => {
    const gitChangedCount = surface.id === 'git' ? changedFilesCount : 0;
    const guestBadgeCount = isPluginContextPanelMode(surface.mode) && !shownModes.has(surface.mode)
      ? guestBadges[pluginIdFromMode(surface.mode)] ?? 0
      : 0;
    const pagesBadgeCount = surface.id === 'pages' ? waitingPagesCount : 0;
    const needsLeadAnswer = surface.id === 'subagents' && waiting > 0;
    const badgeCount = (gitChangedCount || guestBadgeCount || pagesBadgeCount || (needsLeadAnswer && waiting)) || null;
    const pagesBadgeDescription = needsLeadAnswer
      ? (waiting === 1 ? t('chat.leadDigest.needsYouOne') : t('chat.leadDigest.needsYouMany', { count: waiting }))
      : pagesBadgeCount > 0
      ? t('chat.sharedPage.list.waitingCount', { count: pagesBadgeCount })
      : null;
    const listening = isPluginContextPanelMode(surface.mode) && (guestListening[pluginIdFromMode(surface.mode)] ?? 0) > 0;
    const aria = listening ? t('contextRail.surface.plugin.listeningAria', { label })
      : pagesBadgeDescription ? label + ' · ' + pagesBadgeDescription
      : badgeCount ? t(guestBadgeCount
        ? (badgeCount === 1 ? 'contextRail.surface.plugin.badgeAriaSingle' : 'contextRail.surface.plugin.badgeAriaPlural')
        : (badgeCount === 1 ? 'contextRail.surface.git.changesCountAriaSingle' : 'contextRail.surface.git.changesCountAriaPlural'),
      { label, count: badgeCount }) : label;
    const badge = listening ? <Icon name="mic" className="size-3.5 text-destructive" />
      : badgeCount ? <span className="shrink-0 text-muted-foreground tabular-nums">{badgeCount}</span> : null;
    return { aria, badge };
  };

  return (
    <>
      <div className="mb-3 mt-8 flex items-center justify-between">
        <span className="typography-ui-label text-muted-foreground">{t('contextPanel.launcher.open')}</span>
        <Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
          <Popover.Trigger aria-label={more} className="inline-flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-interactive-hover data-[popup-open]:bg-interactive-hover">
            <Icon name="more" className="size-4" />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner align="end" sideOffset={4} collisionPadding={8} className="z-50">
              <Popover.Popup aria-label={more} className="oc-glass-floating oc-popup-motion app-region-no-drag max-h-[min(28rem,var(--available-height))] w-72 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl bg-surface-elevated p-1.5 typography-ui-label">
                {surfaces.map((surface, index) => {
                  const pinned = pins.includes(surface.id);
                  const name = label(surface);
                  const { aria, badge } = status(surface, name);
                  const shortcut = contextSurfaceShortcut(surface, index + 1, overrides);
                  return (
                    <div key={surface.id} className="flex items-center rounded-lg hover:bg-interactive-hover">
                      <button type="button" aria-label={aria} onClick={() => open(surface)} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5">
                        <GuestIcon icon={surface.icon} iconSrc={surface.iconSrc} className="size-4 shrink-0" />
                        <span dir="auto" className="truncate">{name}</span>{badge}
                        {shortcut && <kbd className="ms-auto text-muted-foreground typography-micro">{shortcut}</kbd>}
                      </button>
                      <button
                        type="button"
                        aria-pressed={pinned}
                        aria-label={t(pinned ? 'contextPanel.launcher.unpin' : 'contextPanel.launcher.pin', { name })}
                        onClick={() => savePins(pinned ? pins.filter((id) => id !== surface.id) : [...pins, surface.id])}
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                      >
                        <Icon name={pinned ? 'pushpin-2-fill' : 'pushpin-2'} className="size-4" />
                      </button>
                    </div>
                  );
                })}
                <div className="mt-1 border-t border-border pt-1">
                  <Button variant="ghost" className="w-full justify-start gap-2" onClick={() => { setMenuOpen(false); setConfigure(true); }}>
                    <Icon name="settings-3" className="size-4" />{t('contextRail.configure.open')}
                  </Button>
                  <Button variant="ghost" className="w-full justify-start text-muted-foreground" onClick={reset}>
                    {t('contextPanel.launcher.reset')}
                  </Button>
                </div>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </div>
      <div className="grid grid-cols-2 gap-2 @[26rem]:grid-cols-3 @[35rem]:grid-cols-4">
        {surfaces.filter((surface) => pins.includes(surface.id)).map((surface) => {
          const { id } = surface;
          const name = label(surface);
          const { aria, badge } = status(surface, name);
          return (
            <button key={id} data-context-surface={id} aria-label={aria} type="button" title={aria} onClick={() => open(surface)}
              className="flex min-w-0 flex-col items-start gap-3 rounded-2xl bg-surface-muted px-5 py-4 text-start typography-ui-label hover:bg-interactive-hover">
              <GuestIcon icon={surface.icon} iconSrc={surface.iconSrc} className="size-4" />
              <span className="flex w-full items-center gap-2"><span dir="auto" className="truncate">{name}</span>{badge}</span>
            </button>
          );
        })}
      </div>

      <ContextRailSurfacesDialog open={configure} onOpenChange={setConfigure} />
    </>
  );
}
