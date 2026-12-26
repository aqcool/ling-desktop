import { useEffect, useEffectEvent, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Keyboard, View, Alert } from 'react-native';
import { startPhone, type Connection } from '@/lib/hosts';
import { useBackgroundPush, useLocalServiceNotices } from '@/lib/push';
import { useReading } from '@/lib/reading';
import { Language, useI18n } from '@/lib/i18n';
import type { HostSession } from '../../../ui/src/lib/opencode/native-host';
import { Row } from './Controls';
import { Conversation } from './Conversation';
import { LiveConversation } from './LiveConversation';
import { LiveSessions } from './LiveSessions';

type Device = { host: Connection; session?: HostSession };

export function LiveHosts() {
  const reading = useReading();
  return (
    <Language.Provider value={reading.value.language}>
      <Hosts reading={reading} />
    </Language.Provider>
  );
}
function Hosts({ reading }: { reading: ReturnType<typeof useReading> }) {
  const { t } = useI18n();
  const { jump, message } = useLocalSearchParams<{ jump?: string; message?: string }>();
  const router = useRouter();
  const [phone, setPhone] = useState<Device>();
  const [computer, setComputer] = useState<Device>();
  const [isolated, setIsolated] = useState<Device>();
  const phoneHost = phone?.host;
  useLocalServiceNotices(phoneHost, reading.value.notifications);
  useEffect(() => () => phoneHost?.stopRuns(), [phoneHost]);
  const disconnect = computer?.host.disconnect;
  useEffect(() => disconnect, [disconnect]);
  const [remote, setRemote] = useState(false);
  const push = useBackgroundPush(computer?.host, reading);
  const [menu, setMenu] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const selected = remote ? isolated ?? computer : phone;
  const setSelected = remote ? (isolated ? setIsolated : setComputer) : setPhone;
  const host = selected?.host;
  const session = selected?.session;
  const name = remote ? isolated?.host.space?.name || computer?.host.address || t('host') : t('phone');
  const [pending, setPending] = useState(0);
  const [revision, refresh] = useState(0);
  const openMenu = () => {
    Keyboard.dismiss();
    setMenu(true);
  };
  const close = () => setMenu(false);
  const applyDefaults = (change: Pick<HostSession, 'agent' | 'model'>) => {
    if (!host || !session) return;
    const currentDefaults = host.defaults.get(session.directory);
    const next = { ...currentDefaults, ...change };
    host.defaults.set(session.directory, next);
    if (host.workspace) reading.patch({ phoneDefaults: next });
    if (!session.id) setSelected({ host, session: { ...session, ...change } });
  };
  const phoneReady = useEffectEvent((host: Connection) => {
    const { phoneDefaults } = reading.value;
    if (host.workspace && phoneDefaults) host.defaults.set(host.workspace, phoneDefaults);
    setPhone({ host });
  });
  useEffect(() => {
    if (phone || remote) return;
    let current = true;
    setFailed(false);
    void startPhone().then(
      (host) => {
        if (current) phoneReady(host);
      },
      () => {
        if (current) setFailed(true);
      }
    );
    return () => {
      current = false;
    };
  }, [phone, remote, retry]);
  useEffect(() => {
    if (!host || session) return;
    const control = new AbortController();
    setFailed(false);
    const restore = async () => {
      const blank = host.workspace && host.drafts.snapshot('new:' + host.workspace);
      const first = blank || host.space ? undefined : (await host.api.list(control.signal)).items[0];
      const directory =
        first?.directory ?? host.space?.directory ?? host.workspace ?? (await host.api.folders(control.signal))[0];
      if (control.signal.aborted) return;
      if (!directory) throw new Error('No project');
      setSelected({ host, session: first ?? host.blank(directory) });
    };
    void restore().catch(() => {
      if (!control.signal.aborted) setFailed(true);
    });
    return () => control.abort();
  }, [host, session, remote, retry, setSelected]);
  const select = (item: HostSession) => {
    if (!host) return;
    setSelected({ host, session: item });
    setFailed(false);
    setPending(0);
    refresh((n) => n + 1);
    close();
  };
  const finishJump = useEffectEvent((item?: HostSession) => {
    if (item) select(item);
    router.setParams({ jump: undefined, message: undefined });
    if (!item) Alert.alert(t('loadFailed'));
  });
  useEffect(() => {
    if (!host) return;
    const controller = new AbortController();
    if (!jump || typeof jump !== 'string') return;
    void host.api.lookup(jump, controller.signal).then(
      (item) => {
        if (controller.signal.aborted) return;
        if (typeof message === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(message)) host.targets.set(item.id, message);
        finishJump(item);
      },
      () => {
        if (!controller.signal.aborted) finishJump();
      }
    );
    return () => controller.abort();
  }, [host, jump, message]);
  const panels = menu && (
    <LiveSessions
      host={host}
      name={name}
      session={session}
      pending={pending}
      reading={reading}
      applyDefaults={applyDefaults}
      applyComputerDefaults={(change) => {
        if (!computer?.session) return;
        const { host: root, session: target } = computer;
        root.defaults.set(target.directory, { ...root.defaults.get(target.directory), ...change });
        if (!target.id) setComputer({ host: root, session: { ...target, ...change } });
      }}
      phone={phone?.host}
      computer={computer?.host}
      computerSession={computer?.session}
      enterSpace={(entry) => {
        const child = computer?.host.enterSpace?.(entry);
        if (!child) return;
        if (child !== isolated?.host) setIsolated({ host: child });
        setRemote(true);
        setPending(0);
        setFailed(false);
        refresh((n) => n + 1);
        close();
      }}
      push={push}
      remote={remote}
      switchHost={(mac) => {
        if (mac && isolated) {
          setIsolated(undefined);
          refresh((n) => n + 1);
        } else if (mac === remote) return close();
        setPending(0);
        setFailed(false);
        setRemote(mac);
        close();
      }}
      paired={(connection) => {
        setIsolated(undefined);
        setComputer({ host: connection });
        setPending(0);
        setRemote(true);
        close();
      }}
      disconnect={() => {
        setIsolated(undefined);
        setComputer(undefined);
        if (remote) {
          setPending(0);
          setRemote(false);
        }
        close();
      }}
      select={select}
      close={close}
    />
  );
  if (!host || !session)
    return (
      <Conversation
        {...reading.value}
        host={remote ? 'mac' : 'phone'}
        title="Ling"
        subtitle={name}
        sessions={openMenu}
        details={openMenu}
        workspace={openMenu}
        panels={panels}
        composer={
          failed ? (
            <Row
              label={t('reconnect')}
              detail={t(host ? 'loadFailed' : 'engineFailed')}
              icon="reconnect"
              onPress={async () => {
                await host?.retry?.();
                setFailed(false);
                setRetry((n) => n + 1);
              }}
            />
          ) : (
            <ActivityIndicator style={{ height: 88 }} />
          )
        }
      >
        <View style={{ flex: 1 }} />
      </Conversation>
    );
  return (
    <LiveConversation
      key={host.address + '|' + revision}
      host={host}
      name={name}
      session={session}
      menu={panels}
      back={openMenu}
      reading={reading.value}
      saveReading={reading.patch}
      select={select}
      created={(item) =>
        setSelected((device) =>
          device?.host === host && device.session === session ? { host, session: item } : device
        )
      }
      onPending={setPending}
    />
  );
}
