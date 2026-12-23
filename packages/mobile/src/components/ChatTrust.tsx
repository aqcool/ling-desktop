import { useEffect, useRef, useState } from 'react';
import type { NativeHost } from '../../../ui/src/lib/opencode/native-host';
import type { OpenCodeTrustAssessment } from '../../../ui/src/lib/opencode/trust-wire';
import { useI18n } from '@/lib/i18n';
import { ActionButton, Caption, Row, Sheet } from './Controls';

export function ChatTrust({ api, directory, refresh }: { api: NativeHost; directory: string; refresh: () => void }) {
  const { t } = useI18n();
  const [assessment, show] = useState<OpenCodeTrustAssessment>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const action = useRef<AbortController | null>(null);
  useEffect(() => () => action.current?.abort(), []);
  async function review(consent?: OpenCodeTrustAssessment) {
    if (action.current) return;
    const controller = new AbortController();
    action.current = controller;
    setBusy(true);
    setFailed(false);
    try {
      const next = await api.trust(directory, controller.signal, consent);
      if (controller.signal.aborted) return;
      show(next);
      if (!next) refresh();
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      action.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <>
      <Row
        icon="folder"
        label={t('reviewTrust')}
        detail={t(failed ? 'actionFailed' : 'trustPaused')}
        disabled={busy}
        onPress={() => void review()}
      />
      {assessment && (
        <Sheet
          title={t('trustTitle')}
          close={() => {
            if (!busy) show(undefined);
          }}
        >
          <Caption>{assessment.directory}</Caption>
          {assessment.items.map((item, i) => (
            <Caption key={i}>
              {[item.kind + ' · ' + item.name, item.source, item.detail].filter(Boolean).join('\n')}
            </Caption>
          ))}
          {failed && <Caption>{t('actionFailed')}</Caption>}
          <ActionButton
            icon="folder"
            label={t('trustNow')}
            disabled={busy || !assessment.fingerprint}
            onPress={() => void review(assessment)}
          />
        </Sheet>
      )}
    </>
  );
}
