import { normalizeTerminalDirectory } from '@/lib/pathNormalization';
import { useTerminalStore } from '@/stores/useTerminalStore';
import type { ContextWindowPanelEntry } from './layoutState';

type TerminalGroups = NonNullable<ContextWindowPanelEntry['terminals']>;

export function captureTerminals(byDirectory: ContextWindowPanelEntry['byDirectory'], previous: TerminalGroups = []): TerminalGroups {
  const directories = new Set(previous.map((group) => group.directory));
  for (const [key, panel] of Object.entries(byDirectory)) {
    for (const tab of panel.tabs) {
      if (tab.mode === 'terminal') directories.add(normalizeTerminalDirectory(tab.targetDirectory || key));
    }
  }
  return Array.from(directories).flatMap((directory) => {
    const group = useTerminalStore.getState().getDirectoryState(directory);
    if (!group) return [];
    const tabs = group.tabs.map(({ id, terminalSessionId, mode, lifecycle, label, iconKey, createdAt, purpose }) =>
      ({ id, terminalSessionId, mode, lifecycle, label, iconKey, createdAt, purpose }));
    return [{ directory, activeTabId: group.activeTabId, tabs }];
  });
}

export function restoreTerminals(groups?: TerminalGroups) {
  if (!groups?.length) return;
  const sessions = new Map(useTerminalStore.getState().sessions);
  for (const { directory, activeTabId, tabs } of groups) {
    const key = normalizeTerminalDirectory(directory);
    if (!key || !tabs.length) continue;
    sessions.set(key, {
      activeTabId: tabs.some((tab) => tab.id === activeTabId) ? activeTabId : tabs[0].id,
      tabs: tabs.map((tab) => ({
        ...tab, isConnecting: false, previewUrl: null, previewAutoOpened: false, previewUrlLocked: false,
      })),
    });
  }
  useTerminalStore.setState({ sessions });
}
