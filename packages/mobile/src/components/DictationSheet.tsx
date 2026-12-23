import { requireOptionalNativeModule } from 'expo';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { useI18n } from '@/lib/i18n';
import type { Transcript } from '@/lib/dictation';
import { ActionButton, Caption, Row, Sheet } from './Controls';

const speech = requireOptionalNativeModule<{
  dictate(language: string): Promise<Transcript>;
  finishDictation(cancel: boolean): Promise<void>;
}>('LingEngine');

export function DictationSheet({
  language,
  close,
  accept,
}: {
  language?: string;
  close: () => void;
  accept: (transcript: Transcript) => void;
}) {
  const { t } = useI18n();
  const [status, setStatus] = useState<'listening' | 'processing' | 'failed' | 'denied' | 'unavailable'>('listening');
  const [revision, retry] = useState(0);
  const latest = useRef({ accept, close });
  const cancel = useRef(() => {});
  useEffect(() => {
    latest.current = { accept, close };
  }, [accept, close]);
  useEffect(() => {
    let active = true;
    setStatus('listening');
    const dispose = () => {
      if (!active) return;
      active = false;
      void speech?.finishDictation?.(true).catch(() => {});
    };
    cancel.current = () => {
      dispose();
      latest.current.close();
    };
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'background') cancel.current();
    });
    async function listen() {
      try {
        if (!speech?.dictate) {
          setStatus('unavailable');
          return;
        }
        const result = await speech.dictate(language ?? '');
        if (!active) return;
        if (AppState.currentState === 'background' || result.status === 'cancelled') {
          latest.current.close();
          return;
        }
        if (result.status === 'denied' || result.status === 'unavailable') {
          setStatus(result.status);
          return;
        }
        if (!result.text?.trim() || result.status === 'failed') {
          setStatus('failed');
          return;
        }
        latest.current.accept(result);
      } catch {
        if (active) setStatus('failed');
      }
    }
    void listen();
    return () => {
      listener.remove();
      dispose();
    };
  }, [language, revision]);
  const stop = () => {
    setStatus('processing');
    void speech?.finishDictation(false).catch(() => setStatus('failed'));
  };
  return (
    <Sheet title={t('voiceInput')} close={() => cancel.current()}>
      {status === 'listening' || status === 'processing' ? (
        <>
          <Caption>{t(status === 'listening' ? 'dictationListening' : 'dictationProcessing')}</Caption>
          <ActionButton icon="pause" label={t('stop')} disabled={status === 'processing'} onPress={stop} />
        </>
      ) : (
        <>
          <Caption>
            {status === 'denied'
              ? t('permissions') + ' · ' + t('denied')
              : status === 'unavailable'
              ? t('speechRecognition') + ' · ' + t('disabled')
              : t('dictationFailed')}
          </Caption>
          {status === 'denied' && (
            <Row
              icon="settings"
              label={t('settings')}
              onPress={() => void Linking.openSettings().catch(() => setStatus('failed'))}
            />
          )}
          <Row icon="mic" label={t('retryAction')} onPress={() => retry((n) => n + 1)} />
        </>
      )}
      <Row label={t('dictationCancel')} onPress={() => cancel.current()} />
    </Sheet>
  );
}
