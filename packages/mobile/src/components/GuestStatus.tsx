import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, View } from 'react-native';
import type {
  GuestStatusAction,
  GuestStatusControl,
  GuestStatusContent,
  GuestStatusActionEvent,
  GuestStatusView,
} from '@ling/sdk';
import type { ChatGuest } from '../../../ui/src/lib/opencode/native-guests';
import type { NativeHost, HostSession } from '../../../ui/src/lib/opencode/native-host';
import { useI18n } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';
import { ChatChart } from './ChatChart';
import { useOpenLink } from '@/lib/chatActions';
import { Caption, Row, Card, Info } from './Controls';

type Control = GuestStatusAction | GuestStatusControl | Extract<GuestStatusContent, { kind: 'segmented' }>;

export function StatusControl({
  item,
  disabled,
  act,
}: {
  item: Control;
  disabled: boolean;
  act: (event: GuestStatusActionEvent) => void;
}) {
  const { t } = useI18n();
  const locked = disabled || item.disabled;
  if (item.kind === 'switch')
    return (
      <Row
        key={item.id}
        disabled={locked}
        label={item.label}
        checked={item.checked}
        onPress={() => void act({ id: item.id, value: item.checked ? 'off' : 'on' })}
      />
    );
  if (item.kind === 'button') {
    const fire = () => void act({ id: item.id });
    const confirm = 'confirm' in item && item.confirm;
    return (
      <Row
        key={item.id}
        disabled={locked}
        label={item.label}
        onPress={() =>
          confirm
            ? Alert.alert(item.label, confirm, [
                { text: t('cancel'), style: 'cancel' },
                { text: t('confirm'), onPress: fire },
              ])
            : fire()
        }
      />
    );
  }
  return (
    <View key={item.id}>
      <Caption>{item.label}</Caption>
      {item.options.map((option) => (
        <Row
          key={option.value}
          disabled={locked || item.value === option.value}
          label={option.label}
          checked={item.value === option.value}
          onPress={() => void act({ id: item.id, value: option.value })}
        />
      ))}
    </View>
  );
}

export function GuestStatus({
  api,
  guest,
  session,
  disabled,
}: {
  api: NativeHost;
  guest: ChatGuest;
  session: HostSession;
  disabled: boolean;
}) {
  const { t, code } = useI18n();
  const palette = usePalette();
  const open = useOpenLink();
  const [view, set] = useState<GuestStatusView>();
  const [failed, fail] = useState(false);
  const [acting, busy] = useState(false);
  const [foreground, visible] = useState(AppState.currentState === 'active');
  const [revision, reload] = useState(0);
  const action = useRef<AbortController | null>(null);
  const { id, directory } = session;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => visible(state === 'active'));
    return () => {
      sub.remove();
      action.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!foreground || acting) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function read() {
      try {
        const result = await api.guests.status(guest, directory, id, code, signal);
        if (signal.aborted) return;
        set(result);
        fail(false);
      } catch {
        if (signal.aborted) return;
        fail(true);
      }
      timer = setTimeout(read, guest.statusSource?.interval);
    }
    void read();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [api, guest, directory, id, code, revision, acting, foreground]);
  async function act(event: GuestStatusActionEvent) {
    if (disabled || failed || action.current || AppState.currentState !== 'active') return;
    const controller = new AbortController();
    action.current = controller;
    busy(true);
    try {
      await api.guests.status(guest, directory, id, code, controller.signal, event);
    } catch {
      if (!controller.signal.aborted) Alert.alert(t('actionFailed'));
    } finally {
      if (!controller.signal.aborted) {
        action.current = null;
        busy(false);
      }
    }
  }
  const control = (item: Control) => (
    <StatusControl key={item.id} item={item} disabled={disabled || failed || acting} act={act} />
  );
  function content(label: string, item: GuestStatusContent) {
    switch (item.kind) {
      case 'text':
        return <Caption>{item.text}</Caption>;
      case 'segmented':
        return control(item);
      case 'chips':
        return item.chips.map((chip) =>
          chip.url ? (
            <Row key={chip.id} label={chip.label} onPress={() => open(chip.url ?? '')} />
          ) : (
            <Caption key={chip.id}>{chip.label}</Caption>
          )
        );
      case 'bar':
        return (
          <View
            accessible
            accessibilityLabel={label}
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: item.value }}
            style={{ height: 5, backgroundColor: palette.secondary }}
          >
            <View
              style={{ height: 5, width: `${Math.min(100, Math.max(0, item.value))}%`, backgroundColor: palette.ink }}
            />
          </View>
        );
      case 'chart':
        return (
          <ChatChart
            kind="LineChart"
            labels={item.values.map((_, i) => String(i + 1))}
            series={[{ name: label, values: item.values }]}
            unit={item.unit === 'percent' ? '%' : item.unit}
          />
        );
    }
  }
  return (
    <Card>
      <Caption>{guest.statusTitle ?? guest.name}</Caption>
      {failed && <Row label={t('loadFailed')} icon="reconnect" onPress={() => reload((n) => n + 1)} />}
      {!!view?.summary && <Caption>{view.summary}</Caption>}
      {view?.controls?.map(control)}
      {view?.rows.map((row) =>
        row.kind === 'note' ? (
          <Caption key={row.id}>{row.text}</Caption>
        ) : (
          <View key={row.id} style={{ gap: 6 }}>
            <Info label={row.label} value={[row.value, row.badge?.label].filter(Boolean).join(' · ')} />
            {!!row.tooltip && <Caption>{row.tooltip}</Caption>}
            {row.content && content(row.label, row.content)}
            {row.actions?.map(control)}
          </View>
        )
      )}
    </Card>
  );
}
