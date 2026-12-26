import { useEffect, useEffectEvent, useState, useRef } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Pressable, Text, View } from 'react-native';
import type { NativeSpace } from '../../../ui/src/lib/locations/native-space';
import type { HostSession } from '../../../ui/src/lib/opencode/native-host';
import { EMPTY_GUEST_MARK_INDEX, type RowGuestMark } from '../../../ui/src/lib/guests/marks';
import { normalizePath } from '../../../ui/src/lib/pathNormalization';
import type { Connection } from '@/lib/hosts';
import type { ReadingState } from '@/lib/reading';
import { usePalette } from '@/lib/theme';
import { useI18n } from '@/lib/i18n';
import { styles } from '@/lib/styles';
import { ActionButton, Caption, Card, Field, Info, Page, Pages, Row, Sheet } from './Controls';
import { ArchivedChat, SpaceTargets } from './SpaceTargets';
import { Load } from './LivePanels';
import { SessionPage } from './Sessions';
import { PairComputer } from './PairComputer';
import { LiveSettings, type LiveSetting as Setting } from './LiveSettings';
import type { BackgroundPush } from '@/lib/push';
import { Icon } from './Icon';

type Props = {
  host?: Connection;
  phone?: Connection;
  computer?: Connection;
  computerSession?: HostSession;
  enterSpace: (entry: NativeSpace) => void;
  push: BackgroundPush;
  remote: boolean;
  session?: HostSession;
  name: string;
  pending: number;
  reading: ReadingState;
  applyComputerDefaults: (change: Pick<HostSession, 'agent' | 'model'>) => void;
  applyDefaults: (change: Pick<HostSession, 'agent' | 'model'>) => void;
  switchHost: (mac: boolean) => void;
  paired: (connection: Connection) => void;
  disconnect: () => void;
  select: (item: HostSession) => void;
  close: () => void;
};
type Menu = 'host' | 'pair' | 'disconnect' | 'new' | 'manage' | 'rename';
type Section = 'settings' | 'overview' | 'usage';

export function LiveSessions(props: Props) {
  const { host, computer, remote, session, name, pending, reading, select, close, switchHost, disconnect, paired } =
    props;
  const { t } = useI18n();
  const c = usePalette();
  const [section, setSection] = useState<Section>();
  const [setting, setSetting] = useState<Setting>();
  const [unlinkFailed, setUnlinkFailed] = useState(false);
  useEffect(() => setUnlinkFailed(false), [computer]);
  const unlink = async () => {
    if (await props.push.disconnect()) disconnect();
    else {
      setUnlinkFailed(true);
      setMenu('disconnect');
    }
  };
  const [project, showProject] = useState<string>();
  const [branch, editBranch] = useState('');
  const [from, editFrom] = useState('');
  const [menu, setMenu] = useState<Menu>();
  const [query, setQuery] = useState('');
  const [archived, setArchived] = useState(false);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [rows, setRows] = useState<HostSession[]>([]);
  const [next, setNext] = useState<string>();
  const [folders, setFolders] = useState<string[]>([]);
  const [active, setActive] = useState<Awaited<ReturnType<Connection['api']['activity']>>>();
  const [markSnapshot, setMarkSnapshot] = useState<{ host: Connection; index: typeof EMPTY_GUEST_MARK_INDEX }>();
  const marks = markSnapshot && markSnapshot.host === host ? markSnapshot.index : EMPTY_GUEST_MARK_INDEX;
  const [managed, manage] = useState<HostSession>();
  const [title, setTitle] = useState('');
  const [activityFailed, setActivityFailed] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const action = useRef<AbortController | null>(null);
  const [revision, reload] = useState(0);
  const run = async (work: (signal: AbortSignal) => Promise<void>) => {
    if (action.current) return;
    const control = new AbortController();
    action.current = control;
    setBusy(true);
    setFailed(false);
    try {
      await work(control.signal);
    } catch {
      if (!control.signal.aborted) setFailed(true);
    } finally {
      if (action.current === control) {
        action.current = null;
        setBusy(false);
      }
    }
  };
  const load = (cursor?: string) =>
    host &&
    run(async (signal) => {
      const page = await host.api.list(signal, cursor, archived);
      if (signal.aborted) return;
      setRows((prev) =>
        cursor ? [...new Map([...prev, ...page.items].map((item) => [item.id, item])).values()] : page.items
      );
      setNext(page.next);
    });
  const loadFirstPage = useEffectEvent(() => load());
  useEffect(() => {
    void loadFirstPage();
    return () => {
      action.current?.abort();
      action.current = null;
    };
  }, [host, archived, revision]);
  useEffect(() => {
    if (!host || archived || (section && section !== 'overview')) return;
    const control = new AbortController();
    setActivityFailed(false);
    setActive(undefined);
    void host.api.activity(control.signal).then(
      (ids) => {
        if (!control.signal.aborted) setActive(ids);
      },
      () => {
        if (!control.signal.aborted) setActivityFailed(true);
      }
    );
    return () => control.abort();
  }, [host, section, revision, archived]);
  useEffect(() => {
    if (!host || host.space || section) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      try {
        if (AppState.currentState === 'active') {
          const index = await host.api.guests.marks(controller.signal);
          if (!controller.signal.aborted) setMarkSnapshot({ host, index });
        }
      } catch {
        // Keep the last published marks until the catalog is available again.
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(read, 5000);
      }
    };
    void read();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [host, section]);
  const back = () => {
    if (setting) setSetting(undefined);
    else if (section) setSection(undefined);
    else close();
  };
  const dismiss = () => {
    if (!busy || menu === 'host' || menu === 'disconnect') setMenu(undefined);
  };
  const create = () => {
    if (!host) return close();
    if (busy) return;
    showProject(undefined);
    editBranch('');
    editFrom('');
    if (host.workspace) return select(host.blank(host.workspace));
    if (host.space) return select(host.blank(host.space.directory));
    void run(async (signal) => {
      const projects = await host.api.folders(signal);
      if (signal.aborted) return;
      setFolders([...new Set([...rows.map((item) => item.directory), ...projects])]);
      setMenu('new');
    });
  };
  const change = (item: HostSession, patch: { title: string } | { archived: boolean }) =>
    host &&
    run(async (signal) => {
      await host.api.update(item, patch, signal);
      if (signal.aborted) return;
      setMenu(undefined);
      if (session?.id === item.id) {
        select('title' in patch ? { ...item, title: patch.title } : host.blank(item.directory));
      } else reload((n) => n + 1);
    });
  const filter = query.trim().toLocaleLowerCase();
  const visible = rows
    .filter((item) => (item.directory + ' ' + (item.title || t('new'))).toLocaleLowerCase().includes(filter))
    .sort((a, b) => Number(!!host?.pinnedSessions.has(b.id)) - Number(!!host?.pinnedSessions.has(a.id)));
  const projects = [...new Set(visible.map((item) => item.directory))];
  const more = busy ? (
    <ActivityIndicator color={c.ink} />
  ) : failed || !host ? (
    <Row
      icon="reconnect"
      label={t('refresh')}
      detail={t('loadFailed')}
      onPress={() => (host ? reload((n) => n + 1) : close())}
    />
  ) : next ? (
    <Row label={t('more')} onPress={() => void load(next)} />
  ) : null;
  function markRows(entries: readonly RowGuestMark[] | undefined, item: HostSession) {
    return entries?.map((mark) => (
      <Pressable
        key={mark.guestId}
        accessibilityRole="button"
        accessibilityLabel={mark.guestName + ' · ' + mark.text}
        onPress={() => {
          if (mark.panel && host && item.time.archived === undefined) {
            host.guestTargets.set(JSON.stringify([item.directory, item.id]), mark.guestId);
            select(item);
          } else if (mark.url) {
            void Linking.openURL(mark.url).catch(() => Alert.alert(t('actionFailed')));
          } else Alert.alert(mark.guestName, mark.text);
        }}
        style={{ paddingVertical: 8, paddingHorizontal: 10 }}
      >
        <Text style={{ color: c.muted }} numberOfLines={1}>
          {mark.text}
        </Text>
      </Pressable>
    ));
  }
  const row = (item: HostSession) => {
    const draft = host?.drafts.read(item.id);
    const selected = session?.id === item.id;
    const open = () => {
      setTitle(item.title ?? '');
      manage(item);
      setMenu('manage');
    };
    return (
      <View
        key={item.id}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderRadius: 16,
          backgroundColor: selected ? c.secondary : 'transparent',
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected }}
          style={[styles.row, { flex: 1 }]}
          onPress={archived ? open : () => select(item)}
        >
          <Icon
            name={
              host?.pinnedSessions.has(item.id)
                ? 'pin'
                : draft
                ? 'rename'
                : active?.pending.has(item.id) || (selected && pending)
                ? 'pending'
                : 'chat'
            }
            size={18}
          />
          <View style={{ flex: 1, gap: 4 }}>
            <Text numberOfLines={1} style={{ color: c.ink, fontSize: 16, fontWeight: selected ? '600' : '500' }}>
              {item.title || t('new')}
            </Text>
            <Text numberOfLines={1} style={{ color: c.muted, fontSize: 13 }}>
              {draft
                ? t('draft') + ' · ' + draft
                : [
                    item.agent,
                    item.model?.id || t('defaultModel'),
                    item.time.updated && new Date(item.time.updated).toLocaleDateString(),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
            </Text>
          </View>
        </Pressable>
        {markRows(marks.bySession.get(item.id), item)}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('more') + ' · ' + (item.title || t('new'))}
          style={styles.circle}
          onPress={open}
        >
          <Icon name="more" color={c.muted} />
        </Pressable>
      </View>
    );
  };
  return (
    <Pages back={back}>
      <View style={{ flex: 1, display: section ? 'none' : 'flex' }}>
        <SessionPage
          host={remote ? 'mac' : 'phone'}
          name={name}
          close={close}
          chooseHost={() => setMenu('host')}
          settings={() => setSection('settings')}
          actions={archived ? [] : (['overview', 'usage'] as const)}
          open={setSection}
          create={create}
          pending={active?.pending.size ?? pending}
          query={query}
          setQuery={setQuery}
          archived={archived}
          toggleArchive={() => {
            if (!busy) {
              setRows([]);
              setNext(undefined);
              setArchived(!archived);
            }
          }}
        >
          {projects.map((directory) => {
            const items = visible.filter((item) => item.directory === directory);
            const expanded = !!filter || !collapsed.includes(directory);
            return (
              <View key={directory}>
                <Row
                  label={remote ? directory : t('workspace')}
                  value={String(items.length)}
                  icon="folder"
                  link={!expanded}
                  onPress={() =>
                    setCollapsed(
                      expanded ? [...collapsed, directory] : collapsed.filter((value) => value !== directory)
                    )
                  }
                />
                {host && markRows(marks.byFolder.get(normalizePath(directory) ?? directory), host.blank(directory))}
                {expanded && items.map(row)}
              </View>
            );
          })}
          {!visible.length && !failed && !busy && host && <Caption>{t(filter ? 'noResults' : 'noSessions')}</Caption>}
          {more}
        </SessionPage>
      </View>
      {section === 'settings' && (
        <LiveSettings
          key={(setting ?? 'index') + name + session?.directory}
          {...props}
          {...(host?.space
            ? {
                host: computer,
                session: props.computerSession,
                name: computer?.address ?? t('host'),
                applyDefaults: props.applyComputerDefaults,
              }
            : {})}
          page={setting}
          go={setSetting}
          back={back}
          reading={reading}
        />
      )}
      {section === 'overview' && (
        <Page title={t('overview')} subtitle={name} close={close} back={back}>
          {active && (
            <>
              <Caption>
                {t('pending')} · {active.pending.size}
              </Caption>
              {active.items.filter((item) => active.pending.has(item.id)).map(row)}
              <Caption>
                {t('running')} · {active.items.filter((item) => !active.pending.has(item.id)).length}
              </Caption>
              {active.items.filter((item) => !active.pending.has(item.id)).map(row)}
              {active.complete && !active.items.length && <Caption>{t('noWork')}</Caption>}
            </>
          )}
          {!active && !activityFailed && <ActivityIndicator />}
          {(activityFailed || active?.complete === false) && (
            <Row icon="reconnect" label={t('refresh')} detail={t('loadFailed')} onPress={() => reload((n) => n + 1)} />
          )}
        </Page>
      )}
      {section === 'usage' && (
        <Page title={t('usage')} subtitle={name} close={close} back={back}>
          {rows.map((item) => (
            <Card key={item.id}>
              <Row icon="chat" label={item.title || t('new')} onPress={() => select(item)} link />
              <Info
                label="Tokens"
                value={
                  item.tokens
                    ? Object.values(item.tokens.cache)
                        .reduce((n, v) => n + v, item.tokens.input + item.tokens.output)
                        .toLocaleString()
                    : '—'
                }
              />
              {item.cost !== undefined && <Info label="USD" value={String(item.cost)} />}
            </Card>
          ))}
          {!rows.length && !more && <Caption>{t('noSessions')}</Caption>}
          {more}
        </Page>
      )}
      {menu === 'host' && (
        <Sheet title={t('host')} close={dismiss}>
          <Row label={t('phone')} icon="phone" checked={!remote} onPress={() => switchHost(false)} />
          {computer ? (
            <>
              <Row
                label={computer.address}
                icon="mac"
                checked={remote && !host?.space}
                onPress={() => switchHost(true)}
              />
              <SpaceTargets
                key={computer.address}
                computer={computer}
                active={remote ? host?.space?.id : undefined}
                enter={props.enterSpace}
                leave={() => switchHost(true)}
              />
              <Row
                label={t('disconnect')}
                icon="disconnect"
                disabled={props.push.busy}
                onPress={() => (computer.hasDrafts?.() ? setMenu('disconnect') : void unlink())}
              />
            </>
          ) : (
            <Row label={t('pair')} icon="mac" link onPress={() => setMenu('pair')} />
          )}
        </Sheet>
      )}
      {menu === 'pair' && <PairComputer paired={paired} close={() => setMenu('host')} />}
      {menu === 'disconnect' && computer && (
        <Sheet title={t('disconnect')} close={dismiss}>
          <Caption>{computer.address}</Caption>
          {unlinkFailed && <Caption>{t('pushRemovalPending')}</Caption>}
          <ActionButton
            disabled={props.push.busy}
            label={t(computer.drafts.hasDrafts ? 'discardDrafts' : 'disconnect')}
            icon="disconnect"
            onPress={() => void unlink()}
          />
          {unlinkFailed && (
            <Row
              label={t('disconnect') + ' · ' + t('offline')}
              disabled={props.push.busy}
              onPress={() => {
                props.push.forget();
                disconnect();
              }}
            />
          )}
        </Sheet>
      )}
      {menu === 'new' && (
        <Sheet title={t('project')} close={dismiss}>
          {!folders.length && <Caption>{t('noResults')}</Caption>}
          {failed && <Caption>{t('actionFailed')}</Caption>}
          {project && host ? (
            <>
              <Row label={t('back')} icon="back" onPress={() => showProject(undefined)} />
              <Row icon="folder" label={project} onPress={() => select(host.blank(project))} />
              <Load read={(signal) => host.api.worktrees(project, signal)}>
                {(trees) => (
                  <>
                    {trees
                      .filter((tree) => tree.directory !== project)
                      .map((tree) => (
                        <Row
                          key={tree.directory}
                          label={tree.directory}
                          icon="folder"
                          onPress={() => select(host.blank(tree.directory))}
                        />
                      ))}
                    <Field label={t('branch')} value={branch} onChange={editBranch} />
                    <Field label={t('target')} value={from} onChange={editFrom} />
                    <ActionButton
                      icon="plus"
                      label={t('create') + ' · ' + t('tree')}
                      disabled={busy || !branch.trim()}
                      onPress={() =>
                        void run(async (signal) => {
                          const [tree] = await host.api.worktrees(project, signal, {
                            branch: branch.trim(),
                            from: from.trim() || undefined,
                          });
                          if (!signal.aborted) select(host.blank(tree.directory));
                        })
                      }
                    />
                  </>
                )}
              </Load>
            </>
          ) : (
            folders.map((directory) => (
              <View key={directory} style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Row icon="folder" label={directory} onPress={() => host && select(host.blank(directory))} />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('tree')}
                  style={{ padding: 12 }}
                  onPress={() => showProject(directory)}
                >
                  <Icon name="branch" color={c.muted} />
                </Pressable>
              </View>
            ))
          )}
        </Sheet>
      )}
      {managed && (menu === 'manage' || menu === 'rename') && (
        <Sheet title={menu === 'rename' ? t('rename') : managed.title || t('new')} close={dismiss}>
          {failed && <Caption>{t('actionFailed')}</Caption>}
          {archived && host ? (
            <ArchivedChat
              key={managed.id}
              computer={host}
              item={managed}
              restore={() => {
                if (!busy) void change(managed, { archived: false });
              }}
            />
          ) : menu === 'rename' ? (
            <>
              <Field label={t('name')} value={title} onChange={setTitle} />
              <ActionButton
                label={t('done')}
                icon="check"
                disabled={!title.trim() || busy}
                onPress={() => void change(managed, { title: title.trim() })}
              />
            </>
          ) : (
            <>
              {!archived && host && (
                <Row
                  label={t(host.pinnedSessions.has(managed.id) ? 'unpin' : 'pin')}
                  icon={host.pinnedSessions.has(managed.id) ? 'unpin' : 'pin'}
                  onPress={() => {
                    if (!host.pinnedSessions.delete(managed.id)) host.pinnedSessions.add(managed.id);
                    host.saveLibrary();
                    dismiss();
                  }}
                />
              )}
              {!archived && <Row label={t('rename')} icon="rename" link onPress={() => setMenu('rename')} />}
              <Row
                label={t('archive')}
                icon="archive"
                disabled={busy}
                onPress={() => void change(managed, { archived: !archived })}
              />
            </>
          )}
        </Sheet>
      )}
    </Pages>
  );
}
