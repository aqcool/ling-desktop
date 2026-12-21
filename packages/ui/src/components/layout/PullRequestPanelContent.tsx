import React from 'react';

import { FolderGonePane } from '@/components/session/FolderGonePane';
import { PullRequestView } from '@/components/views/PullRequestView';
import { useFolderGone } from '@/lib/locations/folderPresence';

import { useSourceControlProviders } from '@/lib/source-control/providers/registry';
import { getSourceControlAuthKey, hasConnectedSourceControlAccount, useSourceControlAuthStore } from '@/stores/useSourceControlAuthStore';
import { normalizeContextPanelDirectoryKey, useUIStore } from '@/stores/useUIStore';
import { shownContextModes, zoneOfMode } from '@/lib/workspace/zones';

export const PullRequestPanelContent: React.FC<{ directory: string }> = ({ directory }) => {
  const directoryKey = normalizeContextPanelDirectoryKey(directory);
  const providers = useSourceControlProviders();
  const defaultInstanceAuthChecked = useSourceControlAuthStore((state) => providers.some((descriptor) => (
    descriptor.instances.defaultInstance !== null
    && state.entries[getSourceControlAuthKey({ provider: descriptor.id, instance: descriptor.instances.defaultInstance, directory: directoryKey || undefined })]?.hasChecked === true
  )));
  const sourceControlConnected = useSourceControlAuthStore((state) => hasConnectedSourceControlAccount(state.entries, directoryKey || undefined));
  React.useEffect(() => {
    if (!directoryKey || !defaultInstanceAuthChecked || sourceControlConnected) return;
    const ui = useUIStore.getState();
    const panel = ui.contextPanelByDirectory[directoryKey];
    if (!shownContextModes(panel, ui.contextSurfaceZones).has('pr') || panel?.tabs.some((tab) => tab.mode === 'pr' && tab.targetPath)) return;
    ui.closeContextZone(directoryKey, zoneOfMode(ui.contextSurfaceZones, 'pr'));
  }, [defaultInstanceAuthChecked, directoryKey, sourceControlConnected]);

  return useFolderGone(directory || null) ? <FolderGonePane directory={directory} /> : <PullRequestView />;
};
