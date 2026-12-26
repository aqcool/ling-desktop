import { useEffect, useRef, useState } from 'react';
import { ReloadPending } from '../../../ui/src/lib/opencode/native-settings';
import { useI18n } from '@/lib/i18n';
import { Caption, Row } from './Controls';

export function useChange() {
  const { t } = useI18n();
  const after = useRef<(() => void) | null>(null);
  const pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState<ReloadPending>();
  const [failed, setFailed] = useState(false);
  useEffect(() => () => pending.current?.abort(), []);
  async function run(write: (signal: AbortSignal) => Promise<unknown>, done: () => void) {
    if (pending.current) return;
    const control = new AbortController();
    pending.current = control;
    setBusy(true);
    setFailed(false);
    try {
      await write(control.signal);
      if (!control.signal.aborted) done();
    } catch (cause) {
      if (!control.signal.aborted) {
        if (cause instanceof ReloadPending) {
          after.current = done;
          setReload(cause);
        } else setFailed(true);
      }
    } finally {
      pending.current = null;
      if (!control.signal.aborted) setBusy(false);
    }
  }
  return {
    busy: busy || !!reload,
    run,
    error: reload ? (
      <Row
        label={t('saved') + ' · ' + t('reconnect')}
        icon="reconnect"
        disabled={busy}
        onPress={() =>
          void run(reload.retry, () => {
            setReload(undefined);
            setFailed(false);
            after.current?.();
          })
        }
      />
    ) : failed ? (
      <Caption>{t('actionFailed')}</Caption>
    ) : null,
  };
}
