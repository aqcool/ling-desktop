import { expect, test } from 'bun:test';
import { useUIStore } from '@/stores/useUIStore';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { openBoardTask } from './taskBoardActions';

test('a diff waits for directory admission and uses the selected session’s final directory', () => {
  const originalUI = useUIStore.getState();
  const originalSession = useSessionUIStore.getState();
  const events: string[] = [];
  let finish: (() => void) | undefined;
  try {
    useSessionUIStore.setState({
      currentSessionId: 'old', currentSessionDirectory: '/old',
      setCurrentSession(id, directory, options) {
        events.push('select ' + id + ' ' + directory);
        finish = options?.onSelected;
      },
    });
    useUIStore.setState({
      closeMainSurfaces: () => events.push('close'),
      openContextPanelTab: (directory, tab) => events.push([directory, tab.mode, tab.diffScope].join(' ')),
    });
    openBoardTask('new', '/requested', false, true);
    expect(events).toEqual(['select new /requested']);
    useSessionUIStore.setState({ currentSessionId: 'new', currentSessionDirectory: '/admitted' });
    finish?.();
    expect(events).toEqual(['select new /requested', 'close', '/admitted git turn']);
  } finally {
    useSessionUIStore.setState(originalSession);
    useUIStore.setState(originalUI);
  }
});
