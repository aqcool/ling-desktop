import React from 'react';
import { normalizeContextPanelDirectoryKey, useUIStore } from '@/stores/useUIStore';
import { formatShortcutForDisplay, getEffectiveShortcutCombo, getEffectiveShortcutPrefix, UNASSIGNED_SHORTCUT } from '@/lib/shortcuts';
import { getVisibleContextRailSurfaces, type ContextSurfaceDescriptor } from '@/lib/surfaces/registry';
import { useSharedPagesSurfaceShown } from '@/components/chat/sharePages/sharedPagesShown';
import type { IconName } from '@/components/icon/icons';
import { useDeviceInfo } from '@/lib/device';
import { isVSCodeRuntime } from '@/lib/desktop';
import { hasConnectedSourceControlAccount, useSourceControlAuthStore } from '@/stores/useSourceControlAuthStore';
import { useSourceControlProvider, useSourceControlProviders } from '@/lib/source-control/providers/registry';
import type { SourceControlProviderDescriptor } from '@/lib/source-control/providers/descriptor';
import { PROVIDER_FALLBACK_ICON, providerIconSrc, providerSpriteName } from '@/components/sourceControl/providerIconSprite';
import { useRepositoryHostProvider } from '@/components/references/referenceSources';
import { useGuestSurfaces } from '@/hooks/useGuestSurfaces';
import { useSubagentsSurfaceShown } from '@/components/chat/subagents/panel';
import { useLeadView } from '@/hooks/useLeadView';
import { useWorkflowsSurfaceShown } from '@/lib/workflows/panel';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { useSessionUIStore } from '@/sync/session-ui-store';

const EMPTY_TABS: never[] = [];
type RailIcon = { icon: IconName; iconSrc?: string };

const trackerRailIcon = (descriptor: SourceControlProviderDescriptor | null): RailIcon => {
  if (!descriptor) return { icon: 'ticket-2' };
  const sprite = providerSpriteName(descriptor, 'line');
  return sprite ? { icon: sprite } : { icon: PROVIDER_FALLBACK_ICON, iconSrc: providerIconSrc(descriptor) };
};

export function contextSurfaceShortcut(
  surface: ContextSurfaceDescriptor,
  order: number | null | undefined,
  overrides: Parameters<typeof getEffectiveShortcutPrefix>[1],
) {
  if (surface.id === 'terminal') return formatShortcutForDisplay(getEffectiveShortcutCombo('toggle_terminal', overrides), '');
  const prefix = getEffectiveShortcutPrefix('switch_context_surface', overrides);
  return prefix && prefix !== UNASSIGNED_SHORTCUT && order != null && order <= 10
    ? formatShortcutForDisplay(`${prefix}+${order === 10 ? '0' : order}`)
    : undefined;
}

export function useContextRailSurfaces() {
  const effectiveDirectory = useEffectiveDirectory();
  const directoryKey = effectiveDirectory ? normalizeContextPanelDirectoryKey(effectiveDirectory) : '';

  const panelState = useUIStore((state) => (directoryKey ? state.contextPanelByDirectory[directoryKey] : undefined));
  const contextRailOrder = useUIStore((state) => state.contextRailOrder);
  const contextRailHiddenSurfaces = useUIStore((state) => state.contextRailHiddenSurfaces);
  const providers = useSourceControlProviders();
  const sourceControlConnected = useSourceControlAuthStore((state) => hasConnectedSourceControlAccount(state.entries, directoryKey || undefined));
  const repositoryProvider = useRepositoryHostProvider(directoryKey || null);
  const trackerDescriptor = useSourceControlProvider(repositoryProvider === 'none' ? null : repositoryProvider ?? providers[0]?.id);
  const changeRequestTerm = repositoryProvider === 'none' ? 'pullRequest' : trackerDescriptor.terminology.changeRequest;
  const { screenWidth } = useDeviceInfo();
  const guestSurfaces = useGuestSurfaces();
  const tabs = panelState?.tabs ?? EMPTY_TABS;
  const workflowsShown = useWorkflowsSurfaceShown(effectiveDirectory || null);
  const receivedPagesShown = useSharedPagesSurfaceShown();
  const subagentsShown = useSubagentsSurfaceShown();
  const currentId = useSessionUIStore((state) => state.currentSessionId);
  const { key: lead } = useLeadView(currentId, effectiveDirectory || undefined);
  const surfaces = React.useMemo(() => {
    return getVisibleContextRailSurfaces({
      railOrder: contextRailOrder,
      hiddenSurfaces: contextRailHiddenSurfaces,
      isVSCode: isVSCodeRuntime(),
      screenWidth,
      tabs,
      sourceControlConnected,
      workflowsShown,
      receivedPagesShown,
      subagentsShown,
      extras: guestSurfaces,
    }).map((surface) => {
      if (lead && surface.id === 'subagents') return { ...surface, labelKey: 'overview.title' as const, icon: 'lead' as const };
      return surface.id === 'pr' ? { ...surface, ...trackerRailIcon(repositoryProvider === 'none' ? null : trackerDescriptor) } : surface;
    });
  }, [contextRailHiddenSurfaces, contextRailOrder, guestSurfaces, lead, receivedPagesShown, repositoryProvider, screenWidth, sourceControlConnected, subagentsShown, tabs, trackerDescriptor, workflowsShown]);
  return {
    effectiveDirectory, directoryKey, panelState, surfaces, guestSurfaces, currentId,
    changeRequestTerm,
  };
}
