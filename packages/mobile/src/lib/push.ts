import { requireOptionalNativeModule } from 'expo';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import type { Connection } from './hosts';
import type { ReadingState } from './reading';

type Token = { status: 'ok'; token: string; environment: 'sandbox' | 'production' };
type Receipt = { host: Connection; token: Token; confirmed: boolean };
type Failure = 'denied' | 'unavailable' | 'localOnly' | 'failed';
const native = requireOptionalNativeModule<{
  notifyExtension(title: string, body: string, tag: string): Promise<boolean>;
  pushToken(prompt: boolean): Promise<Token | { status: 'denied' | 'unavailable' | 'failed' }>;
  setPushEnabled(enabled: boolean): Promise<boolean>;
}>('LingEngine');
const platform = Platform.OS === 'ios' ? 'ios' : 'android';

export async function notifyExtension(notice: { title: string; body?: string; tag: string }) {
  if (!(await native?.notifyExtension(notice.title, notice.body ?? '', notice.tag)))
    throw new Error('Notifications unavailable');
}

export function useLocalServiceNotices(phone: Connection | undefined, enabled: boolean) {
  const allowed = useRef(enabled);
  allowed.current = enabled;
  useEffect(() => {
    if (!phone?.workspace) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let reading = false;
    let refreshDue = false;
    const acknowledged = new Set<number>();
    async function read() {
      if (!phone || controller.signal.aborted) return;
      if (reading) {
        refreshDue = true;
        return;
      }
      clearTimeout(timer);
      reading = true;
      try {
        const ack = [...acknowledged];
        const notices = await phone.api.guests.serviceNotices(
          AppState.currentState === 'active',
          ack,
          controller.signal
        );
        for (const id of ack) acknowledged.delete(id);
        for (const notice of notices) {
          if (controller.signal.aborted) break;
          if (allowed.current) {
            if (AppState.currentState === 'active') {
              if (notice.showWhenFocused || notice.wasHidden) Alert.alert(notice.title, notice.body);
            } else {
              try {
                await notifyExtension(notice);
              } catch {
                continue;
              }
            }
          }
          acknowledged.add(notice.id);
        }
      } catch {
        // The engine may still be starting or the app may have been suspended.
      } finally {
        reading = false;
        if (!controller.signal.aborted) timer = setTimeout(read, refreshDue ? 0 : 3000);
        refreshDue = false;
      }
    }
    void read();
    const state = AppState.addEventListener('change', () => void read());
    return () => {
      controller.abort();
      clearTimeout(timer);
      state.remove();
    };
  }, [phone]);
}

async function request<T>(work: (signal: AbortSignal) => Promise<T>) {
  const pending = new AbortController();
  const timeout = setTimeout(() => pending.abort(), 20000);
  try {
    return await work(pending.signal);
  } finally {
    clearTimeout(timeout);
  }
}

// Consent belongs to this pairing. Never replay a device token to a newly paired computer.
export function useBackgroundPush(computer: Connection | undefined, reading: ReadingState) {
  const [busy, setBusy] = useState(false);
  const [failure, fail] = useState<Failure>();
  const [receipt, setReceipt] = useState<Receipt>();
  const working = useRef(false);
  const { pushEnabled: enabled, pushRemovalPending } = reading.value;
  const registered = enabled && !pushRemovalPending && !!receipt?.confirmed && receipt.host === computer;
  const pending = pushRemovalPending || (enabled && !receipt);

  async function remove(host: Connection, info: Token) {
    const removed = await request((signal) =>
      host.settings.pushSubscription(info.token, platform, info.environment, false, signal)
    );
    if (!removed) throw new Error('Removal unconfirmed');
  }
  async function stop(previous: Receipt | undefined) {
    const local = native?.setPushEnabled(false).catch(() => false);
    let removed = !enabled;
    if (previous) {
      try {
        await remove(previous.host, previous.token);
        setReceipt(undefined);
        removed = true;
      } catch {
        removed = false;
      }
    }
    const stopped = await local;
    // A new pairing cannot revoke an old client. Keep the warning until the user confirms revocation.
    reading.patch({ pushEnabled: !stopped, pushRemovalPending: previous ? !removed : pushRemovalPending || !removed });

    if (!stopped || (!removed && previous)) fail('failed');
    return !!stopped && removed;
  }
  async function change(enable: boolean, prompt = true) {
    if (working.current) return false;
    working.current = true;
    setBusy(true);
    fail(undefined);
    let attempt: Receipt | undefined;
    try {
      if (!native) throw new Error('Missing native push');
      const previous = receipt;
      if (!enable) return await stop(previous);
      if (pending) return false;
      if (!computer || computer.workspace) return false;
      if (!(await request((signal) => computer.settings.pushAllowed(signal)))) {
        if (previous) await stop(previous);
        fail('localOnly');
        return false;
      }
      const info = await native.pushToken(prompt);
      if (info.status !== 'ok') {
        if (info.status === 'denied' && previous) await stop(previous);
        fail(info.status);
        return false;
      }
      if (previous && previous.host !== computer) throw new Error('Pairing changed');
      if (previous?.confirmed && previous.token.token === info.token && previous.token.environment === info.environment)
        return true;
      if (previous && previous.token.token !== info.token) await remove(previous.host, previous.token);
      // Keep the receipt target even if the response is lost.
      attempt = { host: computer, token: info, confirmed: false };
      if (!enabled) reading.patch({ pushRemovalPending: true });
      setReceipt(attempt);
      const allowed = await request((signal) =>
        computer.settings.pushSubscription(info.token, platform, info.environment, true, signal)
      );
      if (!allowed) {
        await stop(attempt);
        fail('localOnly');
        return false;
      }
      if (!(await native.setPushEnabled(true))) throw new Error('Registration failed');
      reading.patch({ pushEnabled: true, pushRemovalPending: false });
      setReceipt({ ...attempt, confirmed: true });
      return true;
    } catch {
      if (!enabled && attempt) await stop(attempt).catch(() => {});
      fail('failed');
      return false;
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  const refresh = useEffectEvent(() => {
    if (enabled && computer && receipt?.host === computer) void change(true, false);
  });
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => listener.remove();
  }, []);

  async function disconnect() {
    if (working.current) return false;
    if (receipt?.host === computer && computer) {
      const removed = await change(false);
      if (!removed) return false;
    }
    return true;
  }
  function forget() {
    setReceipt(undefined);
    fail(undefined);
  }
  function confirmRemoval() {
    if (!enabled && !receipt) {
      reading.patch({ pushRemovalPending: false });
      fail(undefined);
    }
  }
  return {
    busy,
    failure,
    registered,
    enabled,
    pending,
    retryRemoval: !!receipt,
    confirmRemoval,
    change,
    disconnect,
    forget,
  };
}
export type BackgroundPush = ReturnType<typeof useBackgroundPush>;
