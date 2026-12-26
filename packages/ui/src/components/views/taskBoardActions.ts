import { revealPanelQuestion } from '@/lib/workflows/panel';
import { useUIStore } from '@/stores/useUIStore';
import { useSessionUIStore } from '@/sync/session-ui-store';

export function openBoardTask(id: string, directory: string | null, waiting: boolean, changes: boolean) {
  useSessionUIStore.getState().setCurrentSession(id, directory, {
    onSelected: () => {
      const ui = useUIStore.getState();
      ui.closeMainSurfaces();
      const target = useSessionUIStore.getState().currentSessionDirectory ?? directory;
      if (changes && target) ui.openContextPanelTab(target, { mode: 'git', diffScope: 'turn' });
      else if (waiting) revealPanelQuestion(id, target);
    },
  });
}
