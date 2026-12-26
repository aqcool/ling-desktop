import React from 'react';
import { runStorageAction, type DesktopData, type StorageAction } from '@/lib/desktopData';
import { captureRuntimeInstance } from '@/lib/runtime-switch';

export function useDesktopData() {
  const [data, setData] = React.useState<DesktopData | null>(null);
  const [busy, setBusy] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const pending = React.useRef(false);
  const run = React.useCallback(async (action: StorageAction, id?: string) => {
    if (pending.current) return;
    pending.current = true;
    const current = captureRuntimeInstance();
    setBusy(true);
    setFailed(false);
    try {
      const next = await runStorageAction(action, id);
      if (current()) setData(next);
    } catch {
      if (current()) setFailed(true);
    } finally {
      pending.current = false;
      if (current()) setBusy(false);
    }
  }, []);
  React.useEffect(() => {
    const refresh = () => void run('inspect');
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [run]);
  return { data, busy, failed, run };
}
