import { Board, Comparison, Environments } from './Atlas';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  current,
  examples,
  projects,
  sessionTitle,
  isBlank,
  type State,
  type Host,
  type Action,
  type Project,
} from '@/lib/demo';
import { usePalette } from '@/lib/theme';
import { useI18n } from '@/lib/i18n';
import { styles } from '@/lib/styles';
import { ActionButton, Caption, Card, Info, Page, Pages, Row, Field, Search, Sheet, Segments } from './Controls';
import { Glass } from './Glass';
import { Icon } from './Icon';
import { Landscape, Settings, type Appearance, type Setting } from './Settings';
import { Schedules } from './Schedules';

type Section = 'board' | 'compare' | 'environment' | 'intro' | 'overview' | 'usage' | 'schedule' | 'settings';
type Menu = 'pair' | 'confirm' | 'team' | 'host' | 'new' | 'manage';
export type Origin = {
  host: Host;
  index: number;
  target: number;
  section: 'schedule' | 'overview';
  project: Project;
  filter: 'all' | 'pending' | 'running';
};
export function Sessions({
  origin,
  intro,
  peek,
  state,
  dispatch,
  close,
  preference,
  setPreference,
}: {
  state: State;
  origin?: Origin;
  intro: boolean;
  peek: (origin: Origin) => void;
  dispatch: (action: Action) => void;
  close: () => void;
  preference: Appearance;
  setPreference: (value: Appearance) => void;
}) {
  const c = usePalette();
  const { t, code } = useI18n();
  const { host } = state;
  const device = state[host];
  const names = { phone: t('phone'), mac: 'MacBook Pro' };
  const [section, setSection] = useState<Section | undefined>(intro ? 'intro' : origin?.section);
  const [setting, setSetting] = useState<Setting>();
  const [menu, setMenu] = useState<Menu>();
  const [managed, setManaged] = useState(0);
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [archived, setArchived] = useState(false);
  const [collapsed, setCollapsed] = useState<Project[]>([]);
  const rows = device.sessions.map((item, index) => ({ item, index, title: sessionTitle(item, t('new')) }));

  const [filter, setFilter] = useState<'all' | 'pending' | 'running'>(origin?.filter ?? 'all');
  const running = rows.filter(({ item }) => item.example === 'scan' && !item.paused && !item.archived);
  const pending = rows.filter(({ item }) => item.decision === 'pending');
  const search = query.trim().toLocaleLowerCase();
  const visible = rows
    .filter(
      ({ item, title }) =>
        !isBlank(item) &&
        !!item.archived === archived &&
        (item.project + ' ' + title).toLocaleLowerCase().includes(search)
    )
    .sort((a, b) => Number(!!b.item.pinned) - Number(!!a.item.pinned) || b.index - a.index);
  const comparison =
    host === 'mac' && !archived && ('Atlas ' + t('compare') + ' 避免重复登录').toLocaleLowerCase().includes(search);
  const work = { all: [...pending, ...running], pending, running };
  const back = () => {
    if (intro) return close();
    if (setting) return setSetting(undefined);
    setSection(undefined);
    setFilter('all');
  };
  const dismiss = () => setMenu(undefined);
  const backMenu = () => {
    if (menu === 'confirm') return setMenu('pair');
    if (menu === 'pair' && !intro) return setMenu('host');
    if (menu === 'team') return setMenu('manage');
    dismiss();
  };
  const choose = (action: Action) => {
    dispatch(action);
    close();
  };
  const open = (index: number) => choose({ type: 'open', host, index });
  const inspect = (target: number) =>
    peek({
      target,
      host,
      index: device.selected,
      section: section === 'schedule' ? 'schedule' : 'overview',
      filter,
      project: rows[target].item.project,
    });
  const active = rows[managed];
  const apply = (action: Action) => {
    dispatch(action);
    dismiss();
  };
  return (
    <Pages back={section ? back : close}>
      <View style={{ flex: 1, display: section ? 'none' : 'flex' }}>
        <SessionPage
          host={host}
          name={names[host]}
          close={close}
          chooseHost={() => setMenu('host')}
          create={() => setMenu('new')}
          settings={() => setSection('settings')}
          actions={host === 'mac' ? ['overview', 'board', 'schedule', 'usage'] : ['overview', 'schedule', 'usage']}
          open={setSection}
          pending={pending.length}
          query={query}
          setQuery={setQuery}
          archived={archived}
          archivedCount={rows.filter((row) => row.item.archived).length}
          toggleArchive={() => setArchived(!archived)}
        >
          {!visible.length && !comparison && <Caption>{t(search ? 'noResults' : 'noSessions')}</Caption>}
          {projects[host].map((project) => {
            const group = visible.filter((row) => row.item.project === project);
            const atlas = project === 'Atlas' && !archived;
            const compare = atlas && comparison;
            if (!group.length && !compare) return null;
            const expanded = !!search || !collapsed.includes(project);
            return (
              <View key={project}>
                <View style={s.line}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    disabled={!!search}
                    onPress={() =>
                      setCollapsed(expanded ? [...collapsed, project] : collapsed.filter((p) => p !== project))
                    }
                    style={[s.line, { flex: 1, gap: 8, minHeight: 44, paddingHorizontal: 5 }]}
                  >
                    <Icon name="folder" color={c.muted} size={17} />
                    <Text style={{ color: c.muted, fontWeight: '600', flex: 1 }}>
                      {project} · {group.length + Number(compare)}
                    </Text>
                    {!search && <Icon name={expanded ? 'down' : 'next'} color={c.muted} size={15} />}
                  </Pressable>
                  {atlas && (
                    <Pressable
                      accessibilityRole="button"
                      style={[s.line, { minHeight: 44, gap: 5, paddingStart: 12 }]}
                      onPress={() => setSection('environment')}
                    >
                      <Icon name="branch" size={16} />
                      <Text style={{ color: c.ink }}>{t('environment')}</Text>
                    </Pressable>
                  )}
                </View>
                {expanded && compare && (
                  <Row
                    icon="compare"
                    label="避免重复登录"
                    detail={
                      t('compare') +
                      ' · ' +
                      (state.atlas.kept !== undefined
                        ? t('keep')
                        : state.atlas.fused
                        ? t('combine')
                        : '2 ' + t('model'))
                    }
                    onPress={() => setSection('compare')}
                  />
                )}
                {expanded &&
                  group.map(({ item, index, title }) => {
                    const selected = index === device.selected;
                    const summary =
                      item.example === 'scan'
                        ? t(item.paused ? 'paused' : 'running') + ' · 2 / 3'
                        : item.example === 'lead'
                        ? t('team') + ' · 2 / 2'
                        : item.decision
                        ? t(item.decision)
                        : item.draft || item.attachment
                        ? t('draft') + ' · ' + (item.draft || item.attachment)
                        : item.messages.at(-1) ??
                          (item.example ? examples[item.example].prompt : item.choice?.model ?? device.model);
                    const manage = () => {
                      setManaged(index);
                      setName(title);
                      setMenu('manage');
                    };
                    return (
                      <View
                        key={index}
                        style={[s.line, { backgroundColor: selected ? c.tile : 'transparent', borderRadius: 18 }]}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          onPress={archived ? manage : () => open(index)}
                          style={[styles.row, { flex: 1 }]}
                        >
                          <Icon
                            name={item.pinned ? 'pin' : item.decision === 'pending' ? 'pending' : 'chat'}
                            size={18}
                          />
                          <View style={{ flex: 1, gap: 4 }}>
                            <Text
                              numberOfLines={1}
                              style={{ color: c.ink, fontSize: 16, fontWeight: selected ? '600' : '500' }}
                            >
                              {title}
                            </Text>
                            <Text numberOfLines={1} style={{ color: c.muted, fontSize: 13 }}>
                              {summary}
                            </Text>
                          </View>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t('more') + ' · ' + title}
                          style={styles.circle}
                          onPress={manage}
                        >
                          <Icon name="more" color={c.muted} />
                        </Pressable>
                      </View>
                    );
                  })}
              </View>
            );
          })}
        </SessionPage>
      </View>
      {section === 'settings' && (
        <Settings
          state={state}
          dispatch={dispatch}
          preference={preference}
          setPreference={setPreference}
          page={setting}
          go={setSetting}
          back={back}
          close={close}
        />
      )}
      {section === 'intro' && (
        <Page title="Ling" subtitle={t('demo')} close={close}>
          <Landscape title={t('welcome')} subtitle={t('intro')} />
          <ActionButton icon="phone" label={t('phone')} onPress={() => choose({ type: 'new', project: '个人' })} />
          <Card>
            <Row icon="mac" label={t('pair')} link onPress={() => setMenu('pair')} />
          </Card>
          <Caption>{t('demoInfo')}</Caption>
        </Page>
      )}
      {section && section !== 'settings' && section !== 'intro' && (
        <Page title={t(section)} subtitle={names[host] + ' · ' + t('demo')} close={close} back={back}>
          {section === 'board' && <Board state={state} dispatch={dispatch} close={close} />}
          {section === 'compare' && <Comparison state={state} dispatch={dispatch} close={close} />}
          {section === 'environment' && <Environments state={state} dispatch={dispatch} close={close} />}
          {section === 'overview' &&
            (work.all.length ? (
              <>
                <Segments
                  items={['all', 'pending', 'running'] as const}
                  value={filter}
                  onChange={setFilter}
                  label={(key) => t(key) + ' · ' + work[key].length}
                />
                {!work[filter].length && <Caption>{t('noResults')}</Caption>}
                {work[filter].map(({ item, index, title }) => (
                  <Card key={index}>
                    <Row
                      link
                      label={title}
                      icon={item.example === 'scan' ? 'play' : 'approval'}
                      detail={
                        item.example === 'scan'
                          ? 'Atlas · 核对设计稿文件名 · 2 / 3'
                          : item.project + ' / src/LoginButton.tsx'
                      }
                      onPress={() => inspect(index)}
                    />
                  </Card>
                ))}
              </>
            ) : (
              <Landscape title={t('noWork')} subtitle={names[host]} />
            ))}
          {section === 'schedule' && (
            <Schedules
              state={state}
              dispatch={dispatch}
              initialProject={origin?.host === host && origin.section === 'schedule' ? origin.project : undefined}
              open={inspect}
            />
          )}
          {section === 'usage' && (
            <Card>
              <View style={{ padding: 16, gap: 12 }}>
                <Text style={{ color: c.muted }}>7 d</Text>
                <Text style={{ color: c.ink, fontWeight: '700', fontSize: 28 }}>
                  {host === 'mac' ? '42,700' : '18,600'} Token
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 10 }}>
                  {(host === 'mac' ? [32, 48, 50, 30, 88, 86, 60] : [40, 25, 52, 32, 39, 92, 61]).map(
                    (height, index) => (
                      <View key={index} style={{ flex: 1, gap: 6 }}>
                        <View style={{ backgroundColor: c.ink, height, borderRadius: 6 }} />
                        <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>
                          {new Date(2024, 0, 1 + index).toLocaleDateString(code, { weekday: 'narrow' })}
                        </Text>
                      </View>
                    )
                  )}
                </View>
              </View>
              <Info
                label={host === 'mac' ? 'GPT-5.4' : 'DeepSeek V4 Flash'}
                value={host === 'mac' ? '36,500' : '15,400'}
              />
              <Info label="DeepSeek V4 Pro" value={host === 'mac' ? '6,200' : '3,200'} />
            </Card>
          )}
        </Page>
      )}
      {menu && (
        <Sheet title={menu === 'manage' ? t('sessions') : t(menu)} close={backMenu}>
          {menu === 'host' &&
            (['phone', 'mac'] as const).map((id) => (
              <Row
                key={id}
                icon={id}
                checked={id === host}
                label={names[id]}
                detail={
                  id === 'phone' ? t('engine') + ' · ' + t(state.app.engine ? 'running' : 'stopped') : t('connected')
                }
                onPress={() => (id === host ? dismiss() : choose({ type: 'open', host: id }))}
              />
            ))}
          {menu === 'host' && (
            <>
              <Info label="Mac mini" value={t('offline')} />
              <ActionButton icon="scan" label={t('pair')} onPress={() => setMenu('pair')} />
            </>
          )}
          {menu === 'pair' && (
            <>
              <View style={{ alignItems: 'center', padding: 24 }}>
                <Icon name="scan" size={68} />
              </View>
              <Caption>{t('demoInfo')}</Caption>
              <ActionButton icon="scan" label={t('scanQR')} onPress={() => setMenu('confirm')} />
            </>
          )}
          {menu === 'confirm' && (
            <>
              <Info label={t('host')} value="MacBook Pro" />
              <ActionButton
                icon="mac"
                label={t('connect') + ' · ' + t('demo')}
                onPress={() => choose({ type: 'open', host: 'mac' })}
              />
            </>
          )}
          {menu === 'new' &&
            projects[host].map((project) => (
              <Row
                key={project}
                icon="folder"
                label={project}
                checked={project === current(state).project}
                onPress={() => choose({ type: 'new', project })}
              />
            ))}
          {menu === 'manage' && (
            <>
              <Field label={t('rename')} value={name} onChange={setName} />
              {name.trim() !== active.title && (
                <ActionButton
                  label={t('write')}
                  disabled={!name.trim()}
                  icon="check"
                  onPress={() => apply({ type: 'rename', index: managed, name })}
                />
              )}
              {!archived && (
                <Row
                  icon={active.item.pinned ? 'unpin' : 'pin'}
                  label={t(active.item.pinned ? 'unpin' : 'pin')}
                  onPress={() => apply({ type: 'pin', index: managed })}
                />
              )}
              {active.item.project === 'Atlas' &&
                !archived &&
                active.item.example !== 'lead' &&
                !active.item.place &&
                !active.item.delegated &&
                rows.some((row) => row.item.example === 'lead' && !row.item.archived) && (
                  <Row icon="users" label="Lead · Atlas 发布协调" onPress={() => setMenu('team')} />
                )}
              {active.item.decision === 'pending' ? (
                <Caption>
                  {t('archive')} · {t('pending')}
                </Caption>
              ) : device.jobs.some((job) => job.target === managed) ? (
                <Caption>
                  {t('schedule')} · {t('target')}
                </Caption>
              ) : (
                <Row
                  icon={archived ? 'restore' : 'archive'}
                  label={t(archived ? 'restore' : 'archive')}
                  onPress={() => apply({ type: archived ? 'restore' : 'archive', index: managed })}
                />
              )}
            </>
          )}
          {menu === 'team' && (
            <>
              <Caption>{active.title} → Atlas 发布协调</Caption>
              <ActionButton
                icon="users"
                label={t('confirm') + ' · Lead'}
                onPress={() => apply({ type: 'delegate', index: managed })}
              />
            </>
          )}
        </Sheet>
      )}
    </Pages>
  );
}
const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center' },
  quick: {
    flex: 1,
    borderRadius: 20,
    minHeight: 84,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    padding: 8,
  },
  badge: { position: 'absolute', top: -3, end: -5, width: 7, height: 7, borderRadius: 4 },
});

type Shortcut = 'overview' | 'board' | 'schedule' | 'usage';
export function SessionPage<T extends Shortcut>({
  host,
  name,
  close,
  chooseHost,
  create,
  settings,
  actions,
  open,
  pending,
  query,
  setQuery,
  archived,
  archivedCount,
  toggleArchive,
  children,
}: {
  host: Host;
  name: string;
  close: () => void;
  chooseHost: () => void;
  create: () => void;
  settings: () => void;
  actions: readonly T[];
  open: (action: T) => void;
  pending: number;
  query: string;
  setQuery: (text: string) => void;
  archived: boolean;
  archivedCount?: number;
  toggleArchive: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const c = usePalette();
  const footer = (
    <View style={[s.line, { justifyContent: 'space-between', gap: 14, paddingTop: 6 }]}>
      <Pressable
        style={[s.line, { minHeight: 44, gap: 8, flexShrink: 1 }]}
        accessibilityRole="button"
        onPress={settings}
      >
        <Icon name="settings" />
        <Text style={{ color: c.ink, fontWeight: '500', flexShrink: 1 }}>{t('settings')}</Text>
      </Pressable>
      <View style={{ flexShrink: 1 }}>
        <ActionButton icon="plus" label={t('new')} onPress={create} />
      </View>
    </View>
  );
  const leading = (
    <Glass style={{ maxWidth: '80%' }}>
      <Pressable
        accessibilityRole="button"
        style={[s.line, { gap: 8, paddingHorizontal: 16, minHeight: 46 }]}
        onPress={chooseHost}
      >
        <Icon name={host} />
        <Text numberOfLines={1} style={{ color: c.ink, fontWeight: '600', fontSize: 16, flexShrink: 1 }}>
          {name}
        </Text>
        <Icon name="down" size={15} />
      </Pressable>
    </Glass>
  );
  return (
    <Page leading={leading} close={close} footer={footer}>
      <Search placeholder={t('find')} value={query} onChange={setQuery} />
      <View style={[s.line, { gap: 8, alignItems: 'stretch' }]}>
        {actions.map((id) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            onPress={() => open(id)}
            style={[s.quick, { backgroundColor: c.tile }]}
          >
            <View>
              <Icon name={id} size={22} />
              {id === 'overview' && pending > 0 && <View style={[s.badge, { backgroundColor: c.ink }]} />}
            </View>
            <Text style={{ color: c.ink, fontSize: 13, fontWeight: '500', textAlign: 'center' }}>
              {t(id)}
              {id === 'overview' && pending ? ' · ' + pending : ''}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={[s.line, { justifyContent: 'space-between' }]}>
        <Text style={{ fontSize: 19, fontWeight: '700', color: c.ink, flexShrink: 1 }}>
          {t(archived ? 'archived' : 'recent')}
        </Text>
        <Pressable
          style={[s.line, { minHeight: 44, gap: 6 }]}
          accessibilityRole="button"
          onPress={() => toggleArchive()}
        >
          <Icon name={archived ? 'back' : 'archive'} size={16} color={c.muted} />
          <Text style={{ color: c.muted }}>
            {archived ? t('recent') : t('archived') + (archivedCount === undefined ? '' : ' ' + archivedCount)}
          </Text>
        </Pressable>
      </View>
      {children}
    </Page>
  );
}
