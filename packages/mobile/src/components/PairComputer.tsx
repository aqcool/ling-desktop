import { Camera, CameraView } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Keyboard, Linking, TextInput } from 'react-native';
import { pairing, type Connection } from '@/lib/hosts';
import { useI18n } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';
import { ActionButton, Caption, Row, Sheet } from './Controls';

function Scanner({ finish }: { finish: (result?: string) => void }) {
  const { t } = useI18n();
  const [active, setActive] = useState(AppState.currentState === 'active');
  const done = useRef(false);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => subscription.remove();
  }, []);
  function stop(data?: string) {
    if (done.current) return;
    done.current = true;
    finish(data);
  }
  return (
    <>
      {active && (
        <CameraView
          style={{ width: '100%', aspectRatio: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => stop(data)}
          onMountError={() => stop()}
        />
      )}
      <Row label={t('cancel')} onPress={() => stop('')} />
    </>
  );
}

export function PairComputer({ paired, close }: { paired: (host: Connection) => void; close: () => void }) {
  const { t } = useI18n();
  const c = usePalette();
  const [pair, setPair] = useState<ReturnType<typeof pairing>>();
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<'cameraDenied' | 'cameraFailed' | 'pairFailed' | 'pairUnsupported'>();
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  function read(link: string) {
    const result = pairing(link);
    setPair(result);
    setError(
      !link.trim() ? undefined : !result ? 'pairFailed' : !result.addresses.length ? 'pairUnsupported' : undefined
    );
  }

  async function scan() {
    if (pending.current) return;
    Keyboard.dismiss();
    const control = new AbortController();
    pending.current = control;
    setBusy(true);
    setError(undefined);
    try {
      const permission = await Camera.requestCameraPermissionsAsync();
      if (control.signal.aborted) return;
      if (!permission.granted) return setError('cameraDenied');
      setPair(undefined);
      setScanning(true);
    } catch {
      if (!control.signal.aborted) setError('cameraFailed');
    } finally {
      if (!control.signal.aborted) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  async function connect(address: string) {
    if (pending.current || !pair) return;
    const control = new AbortController();
    pending.current = control;
    setBusy(true);
    setError(undefined);
    try {
      const host = await pair.redeem(address, control.signal);
      if (control.signal.aborted) host.disconnect?.();
      else paired(host);
    } catch {
      if (!control.signal.aborted) setError('pairFailed');
    } finally {
      if (!control.signal.aborted) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  if (scanning)
    return (
      <Sheet title={t('scanPair')} close={() => setScanning(false)}>
        <Scanner
          finish={(data) => {
            setScanning(false);
            if (data === undefined) setError('cameraFailed');
            else read(data);
          }}
        />
      </Sheet>
    );
  return (
    <Sheet
      title={t('pair')}
      close={() => {
        pending.current?.abort();
        close();
      }}
    >
      <ActionButton icon="scan" label={t('scanPair')} disabled={busy} onPress={() => void scan()} />
      <Caption>{t('pairHint')}</Caption>
      <TextInput
        accessibilityLabel={t('pair')}
        editable={!busy}
        autoCorrect={false}
        autoCapitalize="none"
        secureTextEntry
        autoComplete="off"
        maxLength={16384}
        style={{ minHeight: 48, padding: 12, color: c.ink, backgroundColor: c.tile, borderRadius: 16 }}
        placeholder="ling://connect…"
        placeholderTextColor={c.muted}
        onChangeText={read}
      />
      {!!pair?.addresses.length && !!pair.label && <Caption>{pair.label}</Caption>}
      {busy ? (
        <ActivityIndicator color={c.ink} />
      ) : (
        pair?.addresses.map((address) => (
          <Row key={address} label={address} icon="mac" detail={t('connect')} onPress={() => void connect(address)} />
        ))
      )}
      {error && <Caption>{t(error)}</Caption>}
      {error === 'cameraDenied' && (
        <Row
          label={t('settings')}
          link
          onPress={() => void Linking.openSettings().catch(() => setError('cameraFailed'))}
        />
      )}
    </Sheet>
  );
}
