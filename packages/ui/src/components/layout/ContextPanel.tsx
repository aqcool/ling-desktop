import React from 'react';
import { createPortal } from 'react-dom';
import { ReceivedPagesTab } from '@/components/chat/sharePages/received/ReceivedPagesTab';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatShortcutForDisplay } from '@/lib/shortcuts';

import { FileTypeIcon } from '@/components/icons/FileTypeIcon';
import { DiffViewIcon } from '@/components/icons/DiffIcon';
import { Button } from '@/components/ui/button';
import { ContextMenuItem, ContextMenuSeparator } from '@/components/ui/context-menu';
import { SortableTabsStrip } from '@/components/ui/sortable-tabs-strip';
import { PullRequestPanelContent } from './PullRequestPanelContent';
import { TrackerItemView } from '@/components/views/TrackerItemView';
import { trackerTargetOfUrl } from '@/components/sourceBoard/openTrackerItem';
import { type RepositoryUrlMatcher, useRepositoryUrlMatcher } from '@/lib/source-control/repositoryUrlMatcher';
import { type TrackerUrlMatcher, useTrackerUrlMatcher } from '@/lib/trackers/matchTrackerUrl';
import { trackerPresentation } from '@/lib/trackers/presentation';
import { isDesktopShell } from '@/lib/desktop';
import { getDisambiguatingFolders } from '@/lib/path-utils';
import { getRelativePathLabel } from './contextPanelPaths';
import { copyTextToClipboard } from '@/lib/clipboard';
import { toast } from '@/components/ui';

import { getSessionIDFromDedupeKey, useSessionTitleMap } from './contextPanelSessionTitles';
import { ContextPanelOpenChatButton, ContextPanelOpenChatMenuItem } from './ContextPanelChatActions';
import { ProjectContextPanel } from './RightSidebarTabs';
import { WorkflowsPanel } from '@/components/chat/workflows/WorkflowsPanel';
import { LeadContextPanel } from '@/components/chat/column/LeadDigestRow';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { useRepositoryReferenceProvider } from '@/components/references/referenceSources';
import { useGuestSurfaces, useGuestTabsInScope } from '@/hooks/useGuestSurfaces';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import { useBrowserFaviconStore } from '@/stores/useBrowserFaviconStore';
import { useTrackedRecords } from '@/stores/useTrackedItemsStore';
import { repositoryStateLook } from '@/components/references/referencePickerItems';
import { repositoryThread, workItem } from '@/lib/trackedItems/fromLinks';
import { useTrackedItems } from '@/lib/trackedItems/interest';
import type { TrackedItem, TrackedItemState } from '@/lib/trackedItems/model';
import { trackerStateGlyph } from '@/lib/trackers/stateLook';
import { clampContextEditorTreeWidth, isTrackerBranchTab, useUIStore, type ContextPanelMode } from '@/stores/useUIStore';
import { useContextFileTabDrafts } from './useContextFileTabDrafts';
import { useContextZoneCloseAction } from './useContextZoneCloseAction';
import { useGitStatus } from '@/stores/useGitStore';
import { useSessionTurnActivity } from '@/sync/global-session-status';
import { SessionActivityIndicator } from '@/components/session/SessionActivityIndicator';
import { ContextPanelContent } from './ContextSidebarTab';
import { browserUrlLabel } from '@/lib/browser/url';
import { Icon } from "@/components/icon/Icon";
import type { IconName } from "@/components/icon/icons";
import { GuestIcon } from './GuestRailIcon';
import { guestPanelLabel } from '@/lib/guests/machine-store';
import { FALLBACK_GUEST_ICON } from '@/lib/guests/icon';
import { isPluginContextPanelMode } from '@/lib/surfaces/modes';
import { CONTEXT_SURFACES } from '@/lib/surfaces/registry';
import { cancelWhenLayoutSettled, holdLayoutAnimation, runWhenLayoutSettled } from '@/lib/layoutAnimation';
import { useContextPanelSpring } from '@/hooks/useContextPanelSpring';
import { useLayoutAnimationMs } from '@/hooks/useLayoutAnimationMs';
import { WORK_STATUS_COLUMN_WIDTH } from '@/components/chat/work-status/useWorkStatusVisibility';
import { isZoneCoveredByPage, useRightSlotStore } from './rightSlot';
import { sidebarPendingWidth } from './sidebarPendingWidth';
import { changeRequestCopy } from '@/lib/source-control/changeRequestCopy';
import { useChangeRequestTerm } from '@/lib/source-control/providers/registry';
import { ContextPanelHeaderSlotProvider } from './contextPanelHeaderSlot';
import { ContextPanelLauncher } from './ContextPanelLauncher';
import { ContextPagesHeader } from './ContextPagesHeader';
import { CLOSED_ZONE_VIEW, CONTEXT_ZONE_DEFAULT_WIDTH, getZoneView, isZoneShown, resolveZoneActiveTab, showsFileTreeOnly, sideZoneWidth, tabsInZone, zoneOfMode, type ContextZone } from '@/lib/workspace/zones';
import { registerCloseTabTarget } from '@/lib/closeTabTarget';
import { useClosingZoneTab } from './useClosingZoneTab';
import { ZoneMoveMenuItems } from './ZoneMoveMenuItems';
import { beginZoneDrag, cancelZoneDrag, finishZoneDrag, startZoneDragGesture, updateZoneDrag } from './zoneDrag';
import { setZoneBody, setZoneHeaderSlot, useZoneHostsStore } from './zoneHosts';
import { useOpenUntilSettled, useOpenWhenSettled } from '@/hooks/useOpenUntilSettled';
import { isZoneExposed } from './zoneInteractiveContext';
import { ContextZoneWindowButtons } from './ContextZoneWindowButtons';
import { REPOSITORY_KIND_ICONS } from '@/components/references/referencePickerItems';
import { ContextPanelRevealMenuItem } from './ContextPanelRevealMenuItem';

const CONTEXT_PANEL_MIN_WIDTH = 320;
const CONTEXT_CHAT_MIN_WIDTH = 320;
const CONTEXT_TAB_LABEL_MAX_CHARS = 24;
type TranslateFn = ReturnType<typeof useI18n>['t'];

const normalizeDirectoryKey = (value: string): string => {
  if (!value) return '';

  const raw = value.replace(/\\/g, '/');
  const hadUncPrefix = raw.startsWith('//');
  let normalized = raw.replace(/\/+$/g, '');
  normalized = normalized.replace(/\/+/g, '/');

  if (hadUncPrefix && !normalized.startsWith('//')) {
    normalized = `/${normalized}`;
  }

  if (normalized === '') {
    return raw.startsWith('/') ? '/' : '';
  }

  return normalized;
};

const clampWidth = (width: number, maxWidth: number): number => {
  if (!Number.isFinite(width)) {
    return CONTEXT_ZONE_DEFAULT_WIDTH;
  }

  return Math.min(maxWidth, Math.max(CONTEXT_PANEL_MIN_WIDTH, Math.round(width)));
};

const maxPanelWidth = (availableWidth: number | null): number => {
  if (availableWidth === null) return Number.POSITIVE_INFINITY;
  return Math.max(CONTEXT_PANEL_MIN_WIDTH, availableWidth - CONTEXT_CHAT_MIN_WIDTH);
};

const getModeLabel = (
  mode: ContextPanelMode,
  t: TranslateFn
): string => {
  if (mode === 'launcher') return t('contextPanel.launcher.title');
  if (isPluginContextPanelMode(mode)) {
    return guestPanelLabel(mode) ?? t('contextRail.surface.plugin');
  }
  return t(CONTEXT_SURFACES.find((surface) => surface.mode === mode)?.labelKey ?? 'contextPanel.mode.context');
};

const getFileNameFromPath = (path: string | null): string | null => {
  if (!path) {
    return null;
  }

  const normalized = path.replace(/\\/g, '/').trim();
  if (!normalized) {
    return null;
  }

  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0) {
    return normalized;
  }

  return segments[segments.length - 1] || null;
};

const getTabLabel = (
  tab: { mode: ContextPanelMode; label: string | null; targetPath: string | null; dedupeKey?: string; sessionTitleFallback?: string | null; stagedDiff?: boolean },
  sessionTitleById: ReadonlyMap<string, string>,
  t: TranslateFn
): string => {
  if (tab.mode === 'chat') {
    const sessionID = getSessionIDFromDedupeKey(tab.dedupeKey);
    if (sessionID) {
      const sessionTitle = sessionTitleById.get(sessionID)?.trim();
      if (sessionTitle) {
        return sessionTitle;
      }
    }

    const sessionTitleFallback = tab.sessionTitleFallback?.trim();
    if (sessionTitleFallback) {
      return sessionTitleFallback;
    }

    return t('contextPanel.mode.chat');
  }

  if (tab.mode === 'browser') {
    return browserUrlLabel(tab.targetPath ?? '') || tab.label || t('contextPanel.mode.browser');
  }

  if (tab.label) {
    return tab.label;
  }

  if (tab.mode === 'file') {
    return getFileNameFromPath(tab.targetPath) || t('contextPanel.mode.files');
  }

  if (tab.mode === 'diff') {
    return t('contextPanel.mode.diff');
  }

  return getModeLabel(tab.mode, t);
};

const ContextGuestIcon: React.FC<{ mode: ContextPanelMode }> = ({ mode }) => {
  const surfaces = useGuestSurfaces();
  const surface = surfaces.find((entry) => entry.mode === mode);
  return <GuestIcon icon={surface?.icon ?? FALLBACK_GUEST_ICON} iconSrc={surface?.iconSrc} className="h-3.5 w-3.5" />;
};

const ChatTabIcon: React.FC<{ sessionId: string }> = ({ sessionId }) => {
  const activity = useSessionTurnActivity(sessionId);
  return activity
    ? <SessionActivityIndicator state={activity} className="h-3.5 w-3.5" />
    : <Icon name="chat-4" className="h-3.5 w-3.5" />;
};

const NO_TRACKED: TrackedItem[] = [];

const trackedItemOfLink = (url: string, urls: RepositoryUrlMatcher, trackerUrls: TrackerUrlMatcher): TrackedItem | null => {
  const tracker = trackerUrls(url);
  if (tracker) return workItem(tracker.provider, tracker.identifier, tracker.instance);
  const thread = urls.match(url);
  return thread ? repositoryThread(thread.kind, thread) : null;
};

const trackedStateLook = (record: TrackedItemState | null): { icon: IconName; color: string } | null => {
  switch (record?.type) {
    case 'pull':
      return record.state ? repositoryStateLook({ kind: 'pull', state: record.state.state, draft: record.state.draft }, record.state) : null;
    case 'issue':
      return record.state ? repositoryStateLook({ kind: 'issue', state: record.state.state }, null) : null;
    case 'discussion':
      return record.state ? repositoryStateLook({ kind: 'discussion', state: record.state.state, answered: record.state.answered }, null) : null;
    case 'work-item':
      return record.state ? trackerStateGlyph(record.state.state.category) : null;
    default:
      return null;
  }
};

const TrackerTabIcon: React.FC<{ url: string | null; active: boolean; visible: boolean }> = ({ url, active, visible }) => {
  const urls = useRepositoryUrlMatcher();
  const trackerUrls = useTrackerUrlMatcher();
  const tracked = React.useMemo(() => (url ? trackedItemOfLink(url, urls, trackerUrls) : null), [trackerUrls, url, urls]);
  const followed = React.useMemo(() => (tracked ? [tracked] : []), [tracked]);
  useTrackedItems(visible ? followed : NO_TRACKED);
  const look = trackedStateLook(useTrackedRecords(followed)[0] ?? null);
  const target = url ? trackerTargetOfUrl(url, urls, trackerUrls) : null;
  if (target && look) {
    return <Icon name={look.icon} className="h-3.5 w-3.5" style={active ? undefined : { color: look.color }} />;
  }
  const name: IconName = !target ? 'git-branch'
    : target.source === 'tracker' ? trackerPresentation(target.provider).icon
      : REPOSITORY_KIND_ICONS[target.kind];
  return <Icon name={name} className="h-3.5 w-3.5" />;
};

const getTabIcon = (
  tab: { mode: ContextPanelMode; targetPath: string | null; dedupeKey?: string },
  faviconByOrigin: Record<string, string> = {},
  active = true,
  visible = true,
): React.ReactNode | undefined => {
  if (tab.mode === 'launcher') return <Icon name="add" className="size-4" />;
  if (tab.mode === 'file') {
    return tab.targetPath
      ? <FileTypeIcon filePath={tab.targetPath} className="h-3.5 w-3.5" />
      : <Icon name="folder" className="size-3.5" />;
  }

  if (tab.mode === 'diff') {
    return <DiffViewIcon className="h-3.5 w-3.5" />;
  }

  if (tab.mode === 'pr') {
    return <TrackerTabIcon url={tab.targetPath} active={active} visible={visible} />;
  }

  if (tab.mode === 'notes') {
    return <Icon name="sticky-note" className="h-3.5 w-3.5" />;
  }

  if (tab.mode === 'chat') {
    const sessionId = getSessionIDFromDedupeKey(tab.dedupeKey);
    return sessionId
      ? <ChatTabIcon sessionId={sessionId} />
      : <Icon name="chat-4" className="h-3.5 w-3.5" />;
  }

  if (isPluginContextPanelMode(tab.mode)) {
    return <ContextGuestIcon mode={tab.mode} />;
  }

  if (tab.mode === 'browser') {
    const icon = browserFaviconFor(tab.targetPath ?? '', faviconByOrigin);
    return icon
      ? <img src={icon} alt="" aria-hidden="true" className="h-3.5 w-3.5 rounded-[3px] object-contain" />
      : <Icon name="global" className="h-3.5 w-3.5" />;
  }

  const surface = CONTEXT_SURFACES.find((entry) => entry.mode === tab.mode);
  return surface ? <Icon name={surface.icon} className="h-3.5 w-3.5" /> : undefined;
};


const browserFaviconFor = (url: string, faviconByOrigin: Record<string, string>): string => {
  try {
    return faviconByOrigin[new URL(url).origin] ?? '';
  } catch {
    return '';
  }
};

const truncateTabLabel = (value: string, maxChars: number): string => (
  value.length <= maxChars ? value : `${value.slice(0, maxChars - 3)}...`
);

const HEADER_DRAG_DISTANCE_PX = 8;
const HEADER_DRAG_EXCLUDED = 'button, a, input, textarea, select, label, [role="button"], [role="tab"], [role="combobox"], [role="switch"], [role="slider"], [data-sortable-tab-id], [contenteditable="true"]';

const isRemountedSurface = (mode: ContextPanelMode): boolean => (
  mode === 'context' || mode === 'pr' || mode === 'notes' || mode === 'workflows'
);

const CONTEXT_PANEL_DEFAULT_HEIGHT = 320;
const CONTEXT_PANEL_MIN_HEIGHT = 160;
const CONTEXT_CHAT_MIN_HEIGHT = 200;

const ZONE_GEOMETRY = {
  right: {
    axis: 'x',
    gutter: 'mb-2 ms-2 me-1.5',
    gutterSize: '0.875rem',
    handle: 'absolute bottom-2 inset-s-1 top-0 z-50 w-2 cursor-col-resize',
  },
  left: {
    axis: 'x',
    gutter: 'mb-2 ms-[var(--oc-sidebar-gap,0.375rem)] me-2',
    gutterSize: 'calc(0.5rem + var(--oc-sidebar-gap, 0.375rem))',
    handle: 'absolute bottom-2 inset-e-1 top-0 z-50 w-2 cursor-col-resize',
  },
  bottom: {
    axis: 'y',
    gutter: 'mb-2 mt-2',
    gutterSize: '1rem',
    handle: 'absolute inset-x-0 top-1 z-50 h-2 cursor-row-resize',
  },
} as const;

const clampHeight = (height: number, maxHeight: number): number => {
  if (!Number.isFinite(height)) {
    return CONTEXT_PANEL_DEFAULT_HEIGHT;
  }

  return Math.min(maxHeight, Math.max(CONTEXT_PANEL_MIN_HEIGHT, Math.round(height)));
};

const maxPanelHeight = (availableHeight: number | null): number => {
  if (availableHeight === null) return Number.POSITIVE_INFINITY;
  return Math.max(CONTEXT_PANEL_MIN_HEIGHT, availableHeight - CONTEXT_CHAT_MIN_HEIGHT);
};

export const ContextPanel: React.FC<{ zone?: ContextZone; variant?: 'center' | 'side' }> = ({ zone = 'right', variant }) => {
  const geometry = ZONE_GEOMETRY[zone];
  const inlineRight = zone === 'right' && !variant;
  const layoutAnimationMs = useLayoutAnimationMs();
  const isVertical = geometry.axis === 'y';
  const { t, direction } = useI18n();
  const isRtl = direction === 'rtl';
  const effectiveDirectory = useEffectiveDirectory() ?? '';
  const changeRequestTerm = useChangeRequestTerm(useRepositoryReferenceProvider(effectiveDirectory || null));
  const tabT = React.useCallback<TranslateFn>(
    (key, params) => t(changeRequestCopy(key, changeRequestTerm), params),
    [changeRequestTerm, t],
  );
  const directoryKey = React.useMemo(() => normalizeDirectoryKey(effectiveDirectory), [effectiveDirectory]);

  const panelState = useGuestTabsInScope(useUIStore((state) => (directoryKey ? state.contextPanelByDirectory[directoryKey] : undefined)));
  const placement = useUIStore((state) => state.contextSurfaceZones);
  const setActiveContextPanelTab = useUIStore((state) => state.setActiveContextPanelTab);
  const reorderContextPanelTabs = useUIStore((state) => state.reorderContextPanelTabs);
  const openNewContextBrowserTab = useUIStore((state) => state.openNewContextBrowserTab);
  const pinContextPanelTab = useUIStore((state) => state.pinContextPanelTab);
  const toggleContextPanelExpanded = useUIStore((state) => state.toggleContextPanelExpanded);
  const setContextZoneSize = useUIStore((state) => state.setContextZoneSize);
  const setContextZoneExpandedChatSize = useUIStore((state) => state.setContextZoneExpandedChatSize);
  const contextEditorTreeVisible = useUIStore((state) => state.contextEditorTreeVisible);
  const contextEditorTreeWidth = useUIStore((state) => state.contextEditorTreeWidth);
  const setContextEditorTreeWidth = useUIStore((state) => state.setContextEditorTreeWidth);
  const contextEditorVisible = useUIStore((state) => state.contextEditorVisible);
  const fileTabsHost = useZoneHostsStore((state) => state.fileTabs);
  const launcherZone = zoneOfMode(placement, 'launcher') === zone;
  const faviconByOrigin = useBrowserFaviconStore((state) => state.byOrigin);
  const [headerSlotEl, setHeaderSlotEl] = React.useState<HTMLDivElement | null>(null);
  const registerHeaderSlot = React.useCallback((element: HTMLDivElement | null) => {
    setHeaderSlotEl(element);
    setZoneHeaderSlot(zone, element);
  }, [zone]);
  const registerBody = React.useCallback((element: HTMLDivElement | null) => {
    setZoneBody(zone, element);
  }, [zone]);

  const tabs = React.useMemo(() => tabsInZone(panelState?.tabs ?? [], placement, zone), [panelState?.tabs, placement, zone]);
  const { resources, fileTabs, browserTabs } = React.useMemo(() => {
    const fileTabs = tabs.filter((tab) => tab.mode === 'file');
    const browserTabs = tabs.filter((tab) => tab.mode === 'browser');
    const resources = tabs.flatMap((tab) => {
      if (tab.mode !== 'file' && tab.mode !== 'browser') return [tab];
      const group = tab.mode === 'file' ? fileTabs : browserTabs;
      return tab === group[0] ? [{ ...tab, id: tab.mode, targetPath: null, label: null, preview: false }] : [];
    });
    return { resources, fileTabs, browserTabs };
  }, [tabs]);
  const storedActiveTab = panelState ? resolveZoneActiveTab(panelState, placement, zone) : null;
  const zoneView = panelState ? getZoneView(panelState, zone) : CLOSED_ZONE_VIEW;
  const workStatusReserved = useRightSlotStore((state) => state.workStatusReserved);
  const workStatusBesidePanel = useRightSlotStore((state) => state.workStatusBesidePanel);
  const chatCovered = useRightSlotStore((state) => state.chatCovered);
  const coveredByPage = isZoneCoveredByPage(zone, chatCovered);
  const isOpen = Boolean(zoneView.isOpen && storedActiveTab) && !coveredByPage;
  const activeTab = useClosingZoneTab(storedActiveTab, isOpen);
  const hasOpenEditorFile = fileTabs.some((tab) => tab.targetPath);
  const resourceTarget = React.useCallback((id: string) => {
    if (id !== 'file' && id !== 'browser') return tabs.find((tab) => tab.id === id);
    if (activeTab?.mode === id) return activeTab;
    const group = id === 'file' ? fileTabs : browserTabs;
    return group.reduce<typeof activeTab>((recent, tab) => !recent || tab.touchedAt >= recent.touchedAt ? tab : recent, null);
  }, [activeTab, browserTabs, fileTabs, tabs]);
  const showsEditor = hasOpenEditorFile && (contextEditorVisible || !contextEditorTreeVisible);
  const isTreeOnly = Boolean(!isVertical && panelState && activeTab && showsFileTreeOnly(panelState, activeTab, {
    contextSurfaceZones: placement, contextEditorVisible, contextEditorTreeVisible,
  }));
  const isExpanded = useUIStore((state) => isOpen && state.expandedContextZone === zone && !isTreeOnly && !variant);
  const manualSize = useUIStore((state) => state.contextZoneSizes[zone]);
  const desiredSize = isTreeOnly
    ? contextEditorTreeWidth
    : isVertical
      ? clampHeight(manualSize ?? CONTEXT_PANEL_DEFAULT_HEIGHT, Number.POSITIVE_INFINITY)
      : clampWidth(manualSize ?? CONTEXT_ZONE_DEFAULT_WIDTH, Number.POSITIVE_INFINITY);
  const clampSize = React.useCallback((next: number, available: number | null) => (
    isVertical ? clampHeight(next, maxPanelHeight(available)) : clampWidth(next, maxPanelWidth(available))
  ), [isVertical]);
  const chatMinimum = isVertical ? CONTEXT_CHAT_MIN_HEIGHT : CONTEXT_CHAT_MIN_WIDTH;
  const sidebarWidth = useUIStore((state) => (isVertical ? 0 : state.sidebarWidth));
  const expandedChatManual = useUIStore((state) => state.contextZoneExpandedChatSizes[zone]);
  const expandedChatSize = Math.max(
    chatMinimum,
    expandedChatManual ?? (isVertical ? CONTEXT_CHAT_MIN_HEIGHT : sidebarWidth),
  );

  const otherSide = zone === 'right' ? 'left' : zone === 'left' ? 'right' : null;
  const otherSideWidth = useUIStore((state) => {
    if (!otherSide || !directoryKey) return 0;
    const panel = state.contextPanelByDirectory[directoryKey];
    const tab = panel && isZoneShown(panel, state.contextSurfaceZones, otherSide)
      ? resolveZoneActiveTab(panel, state.contextSurfaceZones, otherSide)
      : null;
    return panel && tab ? sideZoneWidth(panel, tab, otherSide, state) : 0;
  });
  const otherSideReserved = otherSide === 'right' && workStatusReserved && !chatCovered && otherSideWidth === 0
    ? WORK_STATUS_COLUMN_WIDTH
    : otherSideWidth;
  const workStatusColumn = zone === 'right' && workStatusReserved && !chatCovered;
  const cardBesidePanel = workStatusColumn && workStatusBesidePanel && !isExpanded;
  const [measuredArea, setMeasuredArea] = React.useState<number | null>(null);
  const measuredAreaSizeRef = React.useRef<number | null>(null);
  const otherSideRef = React.useRef(otherSideReserved);
  otherSideRef.current = otherSideReserved;
  const isOpenRef = React.useRef(isOpen);
  isOpenRef.current = isOpen;
  const areaDecidesRef = React.useRef<(measured: number) => boolean>(() => false);
  areaDecidesRef.current = (measured) => isExpanded || (!isTreeOnly && measured - otherSideRef.current - chatMinimum < desiredSize);
  const applyAreaSize = React.useCallback(() => {
    let measured = measuredAreaSizeRef.current;
    if (measured !== null && !isVertical && isOpenRef.current) measured += sidebarPendingWidth();
    setMeasuredArea(measured !== null && areaDecidesRef.current(measured) ? measured : null);
  }, [isVertical]);
  const areaSize = measuredArea !== null ? measuredArea - otherSideReserved : null;
  const size = isTreeOnly
    ? desiredSize
    : isExpanded && areaSize !== null
      ? (isVertical ? Math.max(CONTEXT_PANEL_MIN_HEIGHT, areaSize - expandedChatSize) : Math.max(CONTEXT_PANEL_MIN_WIDTH, areaSize - expandedChatSize))
      : clampSize(desiredSize, areaSize);
  const chatSessionIDs = React.useMemo(() => {
    const ids: string[] = [];
    if (!isOpen) return ids;
    for (const tab of tabs) {
      if (tab.mode !== 'chat') continue;
      const sessionID = getSessionIDFromDedupeKey(tab.dedupeKey);
      if (sessionID && !ids.includes(sessionID)) ids.push(sessionID);
    }
    return ids;
  }, [isOpen, tabs]);
  const sessionTitleById = useSessionTitleMap(chatSessionIDs);

  const [isResizing, setIsResizing] = React.useState(false);
  const startPointerRef = React.useRef(0);
  const startSizeRef = React.useRef(size);
  const resizingSizeRef = React.useRef<number | null>(null);
  const activeResizePointerIDRef = React.useRef<number | null>(null);
  const panelRef = React.useRef<HTMLElement | null>(null);
  const focusSinkRef = React.useRef<HTMLDivElement | null>(null);
  const wasOpenRef = React.useRef(false);

  React.useLayoutEffect(() => {
    const parent = isVertical
      ? panelRef.current?.parentElement
      : panelRef.current?.closest<HTMLElement>('[data-workspace-row]');
    if (!parent || typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver((entries) => {
      const rect = entries[entries.length - 1]?.contentRect;
      const measured = isVertical ? rect?.height : rect?.width;
      measuredAreaSizeRef.current = measured ? Math.round(measured) : null;
      runWhenLayoutSettled(applyAreaSize);
    });
    observer.observe(parent);
    measuredAreaSizeRef.current = (isVertical ? parent.clientHeight : parent.clientWidth) || null;
    applyAreaSize();

    return () => {
      observer.disconnect();
      cancelWhenLayoutSettled(applyAreaSize);
    };
  }, [applyAreaSize, isVertical]);

  const sidebarMovesZone = !isVertical && isOpen && (isExpanded || measuredArea !== null);
  const sidebarOpen = useUIStore((state) => sidebarMovesZone && state.isSidebarOpen);
  React.useLayoutEffect(() => {
    applyAreaSize();
  }, [applyAreaSize, desiredSize, isExpanded, isOpen, otherSideReserved, sidebarOpen]);

  React.useEffect(() => {
    if (!isOpen || wasOpenRef.current || activeTab?.mode === 'launcher') {
      wasOpenRef.current = isOpen;
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      focusSinkRef.current?.focus({ preventScroll: true });
    });

    wasOpenRef.current = true;
    return () => window.cancelAnimationFrame(frame);
  }, [activeTab?.mode, isOpen]);

  const resizeAvailableSizeRef = React.useRef<number | null>(null);
  const resizeFrameRef = React.useRef<number | null>(null);
  const releaseResizeHoldRef = React.useRef<(() => void) | null>(null);
  const dragShieldRef = React.useRef<HTMLDivElement | null>(null);
  const sizeFromDragRef = React.useRef(false);

  const cardRef = React.useRef<HTMLDivElement | null>(null);
  const coveredRef = React.useRef(chatCovered);
  const coverChanged = coveredRef.current !== chatCovered;
  React.useLayoutEffect(() => {
    coveredRef.current = chatCovered;
  }, [chatCovered]);

  const panelSpring = useContextPanelSpring({
    panelRef,
    cardRef,
    isOpen,
    isVertical,
    isResizing,
    disabled: variant === 'center',
    coverChanged,
    size,
    gutterSize: inlineRight ? '0px' : geometry.gutterSize,
    layoutAnimationMs,
    sizeFromDragRef,
  });

  const applyResizeSize = React.useCallback(() => {
    resizeFrameRef.current = null;
    const next = resizingSizeRef.current;
    if (next !== null) panelSpring.writeDragSize(next);
  }, [panelSpring]);

  React.useEffect(() => () => {
    if (resizeFrameRef.current !== null) {
      cancelAnimationFrame(resizeFrameRef.current);
    }
    releaseResizeHoldRef.current?.();
    releaseResizeHoldRef.current = null;
    dragShieldRef.current?.remove();
    dragShieldRef.current = null;
  }, []);

  const clampSizeForDrag = React.useCallback((nextSize: number) => {
    const available = resizeAvailableSizeRef.current;
    const clamped = isTreeOnly ? clampContextEditorTreeWidth(nextSize) : clampSize(nextSize, available);
    return available === null ? clamped : Math.min(clamped, Math.max(1, available));
  }, [clampSize, isTreeOnly]);

  const handleResizeStart = React.useCallback((event: React.PointerEvent) => {
    if (!isOpen || !directoryKey) {
      return;
    }

    panelSpring.snapForDragStart(size);
    activeResizePointerIDRef.current = event.pointerId;
    setIsResizing(true);
    startPointerRef.current = isVertical ? event.clientY : event.clientX;
    startSizeRef.current = size;
    resizingSizeRef.current = size;
    const available = isVertical
      ? panelRef.current?.parentElement?.clientHeight
      : (panelRef.current?.closest<HTMLElement>('[data-workspace-row]')?.clientWidth ?? 0) - otherSideRef.current
        - (cardBesidePanel ? WORK_STATUS_COLUMN_WIDTH : 0);
    resizeAvailableSizeRef.current = available && available > 0 ? available : null;
    dragShieldRef.current?.remove();
    const shield = document.createElement('div');
    shield.style.cssText = `position:fixed;inset:0;z-index:2147483647;cursor:${isVertical ? 'row-resize' : 'col-resize'}`;
    document.body.appendChild(shield);
    dragShieldRef.current = shield;
    releaseResizeHoldRef.current?.();
    releaseResizeHoldRef.current = holdLayoutAnimation(isVertical ? 'height' : 'width');
    event.preventDefault();
  }, [cardBesidePanel, directoryKey, isOpen, isVertical, panelSpring, size]);

  const finishResize = React.useCallback(() => {
    const finalSize = clampSizeForDrag(resizingSizeRef.current ?? size);
    const available = resizeAvailableSizeRef.current;
    if (resizeFrameRef.current !== null) {
      cancelAnimationFrame(resizeFrameRef.current);
      resizeFrameRef.current = null;
    }
    panelSpring.snapAfterDrag(finalSize, isOpenRef.current);
    resizingSizeRef.current = null;
    resizeAvailableSizeRef.current = null;
    sizeFromDragRef.current = true;
    dragShieldRef.current?.remove();
    dragShieldRef.current = null;
    if (isTreeOnly) {
      setContextEditorTreeWidth(finalSize);
    } else if (isExpanded) {
      if (available !== null) setContextZoneExpandedChatSize(zone, available - finalSize);
    } else {
      setContextZoneSize(zone, finalSize);
    }
    setIsResizing(false);
    activeResizePointerIDRef.current = null;
    releaseResizeHoldRef.current?.();
    releaseResizeHoldRef.current = null;
  }, [clampSizeForDrag, isExpanded, isTreeOnly, panelSpring, setContextEditorTreeWidth, setContextZoneExpandedChatSize, setContextZoneSize, size, zone]);

  React.useEffect(() => {
    if (!isResizing) {
      return;
    }

    const handleMove = (event: PointerEvent) => {
      if (activeResizePointerIDRef.current !== event.pointerId) {
        return;
      }
      const pointer = isVertical ? event.clientY : event.clientX;
      const towardChat = zone === 'left' ? pointer - startPointerRef.current : startPointerRef.current - pointer;
      const delta = !isVertical && isRtl ? -towardChat : towardChat;
      const nextSize = clampSizeForDrag(startSizeRef.current + delta);
      if (resizingSizeRef.current === nextSize) {
        return;
      }
      resizingSizeRef.current = nextSize;
      if (resizeFrameRef.current === null) {
        resizeFrameRef.current = requestAnimationFrame(applyResizeSize);
      }
    };

    const handleUp = (event: PointerEvent) => {
      if (activeResizePointerIDRef.current !== event.pointerId) {
        return;
      }
      finishResize();
    };

    const handleWindowBlur = () => {
      finishResize();
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [applyResizeSize, clampSizeForDrag, finishResize, isResizing, isRtl, isVertical, zone]);

  React.useEffect(() => {
    if (!isResizing) {
      resizingSizeRef.current = null;
      dragShieldRef.current?.remove();
      dragShieldRef.current = null;
    }
  }, [isResizing]);

  const { label: closeButtonLabel, onClose: handleClose } = useContextZoneCloseAction(directoryKey, zone, panelState, placement, getModeLabel, tabT);

  const handleToggleExpanded = React.useCallback(() => {
    if (!directoryKey) {
      return;
    }
    toggleContextPanelExpanded(directoryKey, zone);
  }, [directoryKey, toggleContextPanelExpanded, zone]);

  const trackerBranch = useGitStatus(isOpen && tabs.some(isTrackerBranchTab) ? directoryKey : null)?.current ?? null;
  const activeTabId = activeTab?.id;
  const { closeTabsKeepingDrafts, unsavedMark } = useContextFileTabDrafts(directoryKey, tabs);
  const closeResources = React.useCallback((ids: string[]) => {
    const closing = tabs.filter((tab) => ids.includes(tab.mode === 'file' || tab.mode === 'browser' ? tab.mode : tab.id));
    closeTabsKeepingDrafts(closing.map((tab) => tab.id), ids.includes('file'));
  }, [closeTabsKeepingDrafts, tabs]);
  const { resourceItems, fileItems, browserItems } = React.useMemo(() => {
    const fileFolders = getDisambiguatingFolders(fileTabs
      .map((tab) => getRelativePathLabel(tab.targetPath, effectiveDirectory)));
    const itemFor = (tab: typeof resources[number]) => {
      const branchTab = isTrackerBranchTab(tab);
      const rawLabel = branchTab ? trackerBranch || t('contextPanel.tracker.branchTab') : getTabLabel(tab, sessionTitleById, tabT);
      const label = truncateTabLabel(rawLabel, CONTEXT_TAB_LABEL_MAX_CHARS);
      const tabPathLabel = getRelativePathLabel(tab.targetPath, effectiveDirectory);
      return {
        id: tab.id,
        label,
        labelFolder: tab.mode === 'file' ? fileFolders.get(tabPathLabel) : undefined,
        icon: getTabIcon(tab, faviconByOrigin, tab.id === activeTabId, isOpen),
        title: tabPathLabel ? `${rawLabel}: ${tabPathLabel}` : rawLabel,
        closeLabel: t('contextPanel.tab.closeTabAria', { label }),
        closeShortcut: tab.id === activeTabId && isDesktopShell() ? formatShortcutForDisplay('mod+w', '') : undefined,
        closable: !branchTab,
        preview: tab.preview,
        accessory: unsavedMark(tab),
      };
    };
    const fileItems = fileTabs.filter((tab) => tab.targetPath).map(itemFor);
    const resourceItems = resources.map((tab) => {
      const item = itemFor(tab);
      if (tab.mode === 'terminal' || tab.mode === 'browser') item.closeShortcut = undefined;
      if (tab.mode === 'file') item.accessory = fileItems.find((file) => file.accessory)?.accessory;
      return item;
    });
    return { resourceItems, fileItems, browserItems: browserTabs.map(itemFor) };
  }, [resources, fileTabs, browserTabs, activeTabId, effectiveDirectory, faviconByOrigin, sessionTitleById, t, isOpen, tabT, trackerBranch, unsavedMark]);

  const isFileTabActive = activeTab?.mode === 'file';
  const isBrowserTabActive = activeTab?.mode === 'browser';

  const editorClosesTab = isFileTabActive && Boolean(activeTab?.targetPath) && showsEditor;
  const shortcutClosableTabId = isOpen && activeTab && activeTab.mode !== 'terminal' && !editorClosesTab && !isTrackerBranchTab(activeTab)
    ? activeTabId
    : null;
  React.useEffect(() => {
    if (!shortcutClosableTabId) return;
    return registerCloseTabTarget(() => closeTabsKeepingDrafts([shortcutClosableTabId]), panelRef);
  }, [closeTabsKeepingDrafts, shortcutClosableTabId]);

  const renderTabContextMenu = React.useCallback(
    (args: { id: string; index: number; allIds: string[]; close: () => void }, inner = false): React.ReactNode => {
      if (!directoryKey) {
        return null;
      }
      const { id, index, allIds, close } = args;
      const targetTab = (inner ? tabs : resources).find((tab) => tab.id === id);
      const filePath = targetTab?.mode === 'file' ? targetTab.targetPath : undefined;
      const copyPath = (value: string, relative: boolean) => {
        void copyTextToClipboard(value).then((result) => {
          if (result.ok) {
            toast.success(t(relative ? 'filesView.toast.relativePathCopied' : 'sidebarFilesTree.toast.pathCopied'));
          } else {
            toast.error(t('sidebarFilesTree.toast.copyFailed'));
          }
        });
      };
      const strip = inner ? (filePath ? fileTabs : browserTabs) : resources;
      const closeMany = inner ? closeTabsKeepingDrafts : closeResources;
      const eligible = new Set(strip.filter((tab) => !isTrackerBranchTab(tab) && tab.mode !== 'terminal').map((tab) => tab.id));
      const before = allIds.slice(0, index).filter((tabId) => eligible.has(tabId));
      const after = allIds.slice(index + 1).filter((tabId) => eligible.has(tabId));
      const closeOthers = () => closeMany([...before, ...after]);
      const closeToLeft = () => closeMany(isRtl ? after : before);
      const closeToRight = () => closeMany(isRtl ? before : after);
      const closeAll = () => closeMany([...eligible]);
      const hasOthers = before.length + after.length > 0;
      const nothingToLeft = !(isRtl ? after : before).length;
      const nothingToRight = !(isRtl ? before : after).length;
      return (
        <>
          <ContextPanelOpenChatMenuItem tab={targetTab} directoryKey={directoryKey} effectiveDirectory={effectiveDirectory} hidden={Boolean(variant)} />
          {filePath && (
            <>
              <ContextMenuItem onClick={() => copyPath(filePath, false)}>
                <Icon name="link" className="me-2 size-4" /> {t('sidebarFilesTree.menu.copyPath')}
              </ContextMenuItem>
              <ContextMenuItem onClick={() => copyPath(getRelativePathLabel(filePath, effectiveDirectory), true)}>
                <Icon name="file-copy-2" className="me-2 size-4" /> {t('filesView.tree.menu.copyRelativePath')}
              </ContextMenuItem>
              <ContextPanelRevealMenuItem filePath={filePath} directory={effectiveDirectory} />
              <ContextMenuSeparator />
            </>
          )}
          <ContextMenuItem onClick={close} disabled={targetTab && isTrackerBranchTab(targetTab)}>
            <Icon name="close" className="me-2 size-4" />
            {t('contextPanel.tab.menu.close')}
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem onClick={closeOthers} disabled={!hasOthers}>
            <Icon name="expand-horizontal" className="me-2 size-4" />
            {t('contextPanel.tab.menu.closeOthers')}
          </ContextMenuItem>
          <ContextMenuItem onClick={closeToLeft} disabled={nothingToLeft}>
            <Icon name="expand-left" className="me-2 size-4" />
            {t('contextPanel.tab.menu.closeToLeft')}
          </ContextMenuItem>
          <ContextMenuItem onClick={closeToRight} disabled={nothingToRight}>
            <Icon name="expand-right" className="me-2 size-4" />
            {t('contextPanel.tab.menu.closeToRight')}
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem onClick={closeAll} disabled={!eligible.size || allIds.length < 2}>
            <Icon name="close-circle" className="me-2 size-4" />
            {t('contextPanel.tab.menu.closeAll')}
          </ContextMenuItem>
          {targetTab && !inner && targetTab.mode !== 'launcher' ? (
            <>
              <ContextMenuSeparator />
              <ZoneMoveMenuItems mode={targetTab.mode} />
            </>
          ) : null}
        </>
      );
    },
    [browserTabs, closeResources, closeTabsKeepingDrafts, directoryKey, effectiveDirectory, fileTabs, isRtl, resources, t, tabs, variant],
  );

  const handleTabDragOut = React.useCallback((tabId: string, isOutside: (point: { x: number; y: number }) => boolean) => {
    const tab = resourceTarget(tabId);
    if (!tab || tab.mode === 'launcher') return null;
    const gesture = startZoneDragGesture({ tabId: tab.id, mode: tab.mode, label: getModeLabel(tab.mode, tabT), from: zone }, isOutside);
    return { finish: () => gesture.finish(directoryKey), cancel: gesture.cancel };
  }, [directoryKey, resourceTarget, tabT, zone]);

  const innerStrip = (items: typeof fileItems, selectedId: string | null) => (
    <SortableTabsStrip
      items={items}
      activeId={selectedId}
      onSelect={(id) => setActiveContextPanelTab(directoryKey, id)}
      onClose={(id) => closeTabsKeepingDrafts([id])}
      onReorder={(id, over) => reorderContextPanelTabs(directoryKey, id, over)}
      onDoubleClickTab={(id) => pinContextPanelTab(directoryKey, id)}
      layoutMode="scrollable"
      scrollWithWheel
      tabContextMenu={(args) => renderTabContextMenu(args, true)}
    />
  );

  const [headerEl, setHeaderEl] = React.useState<HTMLElement | null>(null);
  const handleHeaderPointerDown = React.useCallback((event: PointerEvent) => {
    if (!activeTab || activeTab.mode === 'launcher' || event.button !== 0 || event.pointerType === 'touch') return;
    if (event.target instanceof Element && event.target.closest(HEADER_DRAG_EXCLUDED)) return;
    const mode = activeTab.mode;
    const label = getModeLabel(mode, tabT);
    const start = { x: event.clientX, y: event.clientY };
    let dragging = false;
    const onMove = (moveEvent: PointerEvent) => {
      const point = { x: moveEvent.clientX, y: moveEvent.clientY };
      if (!dragging) {
        if (Math.hypot(point.x - start.x, point.y - start.y) < HEADER_DRAG_DISTANCE_PX) return;
        dragging = beginZoneDrag({ mode, label, from: zone });
        if (!dragging) return;
      }
      updateZoneDrag(point);
    };
    const stop = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onCancel);
    };
    const onUp = () => {
      stop();
      if (dragging) finishZoneDrag(directoryKey);
    };
    const onCancel = () => {
      stop();
      if (dragging) cancelZoneDrag();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onCancel);
  }, [activeTab, directoryKey, tabT, zone]);
  React.useEffect(() => {
    if (!headerEl) return undefined;
    headerEl.addEventListener('pointerdown', handleHeaderPointerDown);
    return () => headerEl.removeEventListener('pointerdown', handleHeaderPointerDown);
  }, [handleHeaderPointerDown, headerEl]);

  const header = (
    <header
      ref={setHeaderEl}
      className={cn('group/panel-header flex min-h-10 select-none items-stretch border-b border-border',
        inlineRight && 'min-h-[var(--oc-header-height)]')}
    >
      <ContextPagesHeader tab={tabs.every((tab) => tab.mode === 'pages') ? activeTab : null} directoryKey={directoryKey}>
        <SortableTabsStrip
          items={resourceItems}
          activeId={isFileTabActive || isBrowserTabActive ? activeTab.mode : activeTabId ?? null}
          onSelect={(id) => {
            const tab = resourceTarget(id);
            if (tab) setActiveContextPanelTab(directoryKey, tab.id);
          }}
          onClose={(id) => closeResources([id])}
          onReorder={(id, over) => {
            const source = resourceTarget(id);
            const target = resourceTarget(over);
            if (source && target) reorderContextPanelTabs(directoryKey, source.id, target.id);
          }}
          layoutMode="scrollable"
          scrollWithWheel
          variant="default"
          tabContextMenu={renderTabContextMenu}
          onTabDragOut={handleTabDragOut}
        />
      </ContextPagesHeader>
      <div className="flex h-10 shrink-0 items-center gap-1 self-center px-1.5">
        {activeTab?.mode !== 'launcher' && launcherZone ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => useUIStore.getState().openContextPanelTab(directoryKey, { mode: 'launcher' }, { recordReturn: false })}
                className="size-7 p-0"
                aria-label={t('contextPanel.launcher.title')}
              >
                <Icon name="add" className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>{t('contextPanel.launcher.title')}</TooltipContent>
          </Tooltip>
        ) : null}
        <ContextPanelOpenChatButton tab={activeTab} directoryKey={directoryKey} effectiveDirectory={effectiveDirectory} hidden={Boolean(variant)} />
        <ContextZoneWindowButtons expandable={!isTreeOnly && !variant} expanded={isExpanded} onToggleExpanded={handleToggleExpanded} />
        <Tooltip>
        <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleClose}
          className="h-7 w-7 p-0"
          aria-label={closeButtonLabel}
        >
          <Icon name="close" className="h-3.5 w-3.5" />
        </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>{closeButtonLabel}</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );

  const leftZoneShown = zone === 'bottom' && isZoneShown(panelState, placement, 'left');

  React.useLayoutEffect(() => {
    sizeFromDragRef.current = false;
  });

  const contentHidden = !isZoneExposed(isOpen, useOpenWhenSettled(isOpen), activeTab?.mode);
  const contentShown = useOpenUntilSettled(isOpen);
  const panelInert = isOpen ? contentHidden : !contentShown;
  const isClosing = !isOpen && contentShown;
  const isClosedAtRest = !isOpen && !contentShown && variant !== 'center';
  const activeNonChatContent = activeTab?.mode === 'context'
        ? <ContextPanelHeaderSlotProvider value={headerSlotEl}><ContextPanelContent visible={contentShown} /></ContextPanelHeaderSlotProvider>
        : activeTab?.mode === 'pr'
                ? (activeTab.targetPath
                    ? (
                      <TrackerItemView
                        key={activeTab.id}
                        url={activeTab.targetPath}
                        directory={activeTab.targetDirectory ?? effectiveDirectory}
                        panelDirectory={effectiveDirectory}
                        tabId={activeTab.id}
                        foreign={Boolean(activeTab.targetDirectory)}
                        visible={isOpen}
                      />
                    )
                    : <PullRequestPanelContent directory={effectiveDirectory} />)
            : activeTab?.mode === 'notes'
                ? <ContextPanelHeaderSlotProvider value={headerSlotEl}><ProjectContextPanel visible={isOpen} /></ContextPanelHeaderSlotProvider>
            : activeTab?.mode === 'workflows'
                ? <ContextPanelHeaderSlotProvider value={headerSlotEl}><WorkflowsPanel directory={effectiveDirectory || null} /></ContextPanelHeaderSlotProvider>
            : activeTab?.mode === 'pages' && !activeTab.targetPath
                ? <ReceivedPagesTab />
        : null;

  const panelStyle: React.CSSProperties | undefined = variant === 'center'
    ? undefined
    : isVertical
      ? { maxHeight: '100%' }
      : { maxWidth: '100%' };

  const cardStyle: React.CSSProperties = {
    ...(variant === 'center' && isVertical
      ? { height: 'calc(100% - 0.5rem)', width: leftZoneShown ? '100%' : 'calc(100% - var(--oc-sidebar-gap, 0.5rem))' }
      : isVertical
        ? { width: leftZoneShown ? '100%' : 'calc(100% - var(--oc-sidebar-gap, 0.5rem))' }
        : null),
    contentVisibility: isClosedAtRest ? 'hidden' : undefined,
  };

  return (
    <aside
      ref={panelRef}
      data-context-panel="true"
      data-context-zone={zone}
      data-right-slot={zone === 'right' ? '' : undefined}
      data-context-panel-open={isOpen ? 'true' : 'false'}
      data-zone-size={size}
      data-zone-axis={variant === 'center' ? undefined : isVertical ? 'height' : 'width'}
      tabIndex={-1}
      className={cn(
        // external: https://developer.mozilla.org/en-US/docs/Web/CSS/overflow A hidden axis also makes clip on the other axis compute to hidden.
        'flex min-h-0 flex-col overflow-clip',
        'isolate',
        variant === 'center' && !isZoneShown(panelState, placement, 'right') && 'pe-2',
        variant === 'center' ? 'relative min-h-0 w-full flex-1' : isVertical ? 'relative w-full flex-shrink-0' : 'relative h-full flex-shrink-0',
      )}
      style={panelStyle}
    >
      <div ref={focusSinkRef} tabIndex={-1} className="absolute size-0 overflow-hidden outline-none" />
      {isOpen && variant !== 'center' && (
        <div
          className={inlineRight ? 'absolute inset-y-0 inset-s-0 z-50 w-1.5 cursor-col-resize' : geometry.handle}
          onPointerDown={handleResizeStart}
          role="separator"
          aria-orientation={isVertical ? 'horizontal' : 'vertical'}
          aria-label={t('contextPanel.actions.resizePanelAria')}
        />
      )}
      <div
        ref={cardRef}
        data-zone-card="" data-theme-part="context-panel"
        className={cn(
          'relative z-10 flex min-h-0 shrink-0 flex-col overflow-hidden bg-background',
          inlineRight ? 'h-full border-s border-edge-muted' : [
            'oc-panel-edge oc-workspace-panel',
            variant === 'center' ? 'mb-2' : geometry.gutter,
            !isVertical && 'h-[calc(100%-0.5rem)]',
          ],
          zone === 'bottom' && (leftZoneShown ? 'ms-0' : 'ms-[var(--oc-sidebar-gap,0.5rem)]'),
          variant === 'center' && !isOpen && 'opacity-0',
          panelInert && 'pointer-events-none select-none'
        )}
        style={cardStyle}
        inert={panelInert || undefined}
      >
      {isClosing ? <div className="absolute inset-0 z-50" aria-hidden="true" /> : null}
      {header}
      {fileTabsHost && fileItems.length > 0 && createPortal(
        innerStrip(fileItems, resourceTarget('file')?.id ?? null), fileTabsHost,
      )}
      {isBrowserTabActive && (
        <div className="app-region-no-drag flex h-9 min-w-0 shrink-0 items-center gap-2 border-b border-border px-2">
          {innerStrip(browserItems, activeTab.id)}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                className="size-7 shrink-0 p-0"
                onClick={() => openNewContextBrowserTab(directoryKey)}
                aria-label={t('contextPanel.browser.newTab')}
              >
                <Icon name="add" className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>{t('contextPanel.browser.newTab')}</TooltipContent>
          </Tooltip>
        </div>
      )}
      <div ref={registerHeaderSlot} className="flex min-h-10 min-w-0 shrink-0 items-stretch border-b border-border ps-1.5 empty:hidden" />
      <div ref={registerBody} className="relative min-h-0 flex-1 overflow-hidden">
        {activeTab?.mode === 'launcher' && !contentHidden ? <ContextPanelLauncher key={directoryKey} tabId={activeTab.id} /> : null}
        {activeTab?.mode === 'subagents' ? (contentShown ? <ContextPanelHeaderSlotProvider value={headerSlotEl}><LeadContextPanel directory={effectiveDirectory || null} /></ContextPanelHeaderSlotProvider> : null)
          : activeTab && (activeTab.mode !== 'workflows' || contentShown) && (isRemountedSurface(activeTab.mode) || (activeTab.mode === 'pages' && !activeTab.targetPath)) ? activeNonChatContent : null}
      </div>
      </div>
    </aside>
  );
};
