import Constants from 'expo-constants';
import { ActivityIndicator, Linking } from 'react-native';
import type { BackgroundPush } from '@/lib/push';
import { useState, useEffect, useRef } from 'react';
import { useI18n } from '@/lib/i18n';
import { promptForKey, type Connection } from '@/lib/hosts';
import type { ReadingState } from '@/lib/reading';
import type { HostSession } from '../../../ui/src/lib/opencode/native-host';
import { Page, Caption, Card, Info, Row, Search, Sheet, Segments, Toggle } from './Controls';
import { locales } from '@/lib/pageLabels';
import type { IconName } from './Icon';
import { ConfigList } from './ConfigEditor';
import { useChange } from './useChange';
import { Profile, EditText, ContextSettings } from './HostPreferences';
import { ComputerSettings } from './ComputerSettings';

const app = ['display', 'chatInput', 'notifications', 'voice', 'engine', 'about'] as const;
const runtime = [
  'sessions',
  'providers',
  'webSearch',
  'agents',
  'behavior',
  'commands',
  'skills',
  'mcp',
  'plugins',
  'snippets',
] as const;
const computerPages = [
  'account',
  'general',
  'routing',
  'projects',
  'catalog',
  'git',
  'integrations',
  'extensions',
  'usage',
  'magicPrompts',
  'isolated',
  'devices',
  'tunnel',
] as const;
export type LiveSetting = (typeof app)[number] | (typeof runtime)[number] | (typeof computerPages)[number];
const icons: Record<LiveSetting, IconName> = {
  display: 'palette',
  chatInput: 'chat',
  notifications: 'bell',
  voice: 'mic',
  engine: 'cpu',
  about: 'info',
  sessions: 'list',
  providers: 'sparkles',
  webSearch: 'globe',
  agents: 'bot',
  behavior: 'notebook',
  commands: 'command',
  skills: 'wand',
  mcp: 'server',
  plugins: 'puzzle',
  snippets: 'file',
  account: 'user',
  general: 'settings',
  routing: 'route',
  projects: 'folder',
  catalog: 'blocks',
  git: 'branch',
  integrations: 'plug',
  extensions: 'layers',
  usage: 'usage',
  magicPrompts: 'workflow',
  isolated: 'shield',
  devices: 'phone',
  tunnel: 'globe',
};
const languageNames = [
  'English',
  '简体中文',
  '繁體中文',
  '日本語',
  '한국어',
  'Deutsch',
  'Español',
  'Français',
  'Galego',
  'Italiano',
  'Nederlands',
  'Polski',
  'Português',
  'Türkçe',
  'Українська',
  'العربية',
  'עברית',
];

import { ReadingSettings } from './AppSettings';
import { Load } from './LivePanels';

type Props = {
  host?: Connection;
  phone?: Connection;
  computer?: Connection;
  push: BackgroundPush;
  name: string;
  session?: HostSession;
  reading: ReadingState;
  applyDefaults: (change: Pick<HostSession, 'agent' | 'model'>) => void;
  page?: LiveSetting;
  go: (setting: LiveSetting) => void;
  close: () => void;
  back: () => void;
};

export function LiveSettings({
  host,
  phone,
  computer,
  push,
  name,
  session,
  reading,
  page,
  go,
  close,
  back,
  applyDefaults: choose,
}: Props) {
  const { t } = useI18n();
  const { value, patch } = reading;
  const version = Constants.expoConfig?.version ?? '—';
  const [catalogRevision, reload] = useState(0);
  const [query, setQuery] = useState('');
  const defaults = session && host?.defaults.get(session.directory);
  const filter = (text: string) => text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  const providerChange = useChange();
  const toolChange = useChange();
  const [toolRevision, reloadTools] = useState(0);
  const [selectDefault, setDefault] = useState<'agent' | 'model'>();
  const [languages, showLanguages] = useState(false);
  const target = host && session ? { host, directory: session.directory } : undefined;
  const detail: Partial<Record<LiveSetting, string>> = {
    display: t(value.preference),
    chatInput: t('enter') + ' · ' + t(value.enter ? 'enabled' : 'disabled'),
    about: version,
    engine: t(phone ? 'running' : 'stopped'),
    sessions: [defaults?.model?.id, defaults?.agent].filter(Boolean).join(' · '),
  };
  const localToggle = (
    key:
      | 'spell'
      | 'tools'
      | 'collapseUser'
      | 'promptNavigator'
      | 'dictation'
      | 'dictationAutoSend'
      | 'speechButton'
      | 'autoRead'
      | 'notifications'
      | 'notifyOnCompletion'
      | 'notifyOnWaitingOnYou'
      | 'notifyOnError'
      | 'costAlert'
  ) => (
    <Toggle
      label={t(key === 'dictation' ? 'voiceInput' : key === 'notifications' ? 'focused' : key)}
      value={value[key]}
      onChange={(v) => patch({ [key]: v })}
    />
  );
  const scale = (key: 'speechRate' | 'speechPitch' | 'lineHeight') => (
    <>
      <Caption>{t(key)}</Caption>
      <Segments
        items={key === 'lineHeight' ? ['1.4', '1.6', '1.8'] : ['0.8', '1', '1.2']}
        value={String(value[key])}
        label={(v) => v + '×'}
        onChange={(v) => patch({ [key]: Number(v) })}
      />
    </>
  );
  const search = <Search value={query} onChange={setQuery} placeholder={t('search')} />;
  const languageKey = page === 'voice' ? 'dictationLanguage' : 'language';
  const selectedLanguage = value[languageKey];
  const selectLanguage = (language?: string) => {
    patch({ [languageKey]: language });
    showLanguages(false);
  };
  const languageRow = (
    <Row
      icon="globe"
      label={t('language')}
      link
      value={selectedLanguage ? languageNames[locales.indexOf(selectedLanguage)] : t('system')}
      onPress={() => showLanguages(true)}
    />
  );
  const languageSheet = languages && (
    <Sheet title={t('language')} close={() => showLanguages(false)}>
      <Row label={t('system')} checked={!selectedLanguage} onPress={() => selectLanguage()} />
      {locales.map((language, i) => (
        <Row
          key={language}
          label={languageNames[i]}
          checked={selectedLanguage === language}
          onPress={() => selectLanguage(language)}
        />
      ))}
    </Sheet>
  );
  const noResults = <Caption>{t('noResults')}</Caption>;
  const render = () => {
    if (page === 'display' || page === 'chatInput')
      return (
        <>
          <ReadingSettings
            page={page}
            preview={t('intro')}
            app={value}
            preference={value.preference}
            setPreference={(preference) => patch({ preference })}
            patch={patch}
            lineHeight={value.lineHeight}
          />
          {page === 'display' ? (
            <>
              {scale('lineHeight')}
              <Card>{languageRow}</Card>
              {languageSheet}
            </>
          ) : (
            <>
              <Card>
                {localToggle('spell')}
                {localToggle('tools')}
                {localToggle('collapseUser')}
                {localToggle('promptNavigator')}
              </Card>
              <Caption>{t('chatWidth')}</Caption>
              <Segments
                items={['standard', 'wider', 'full'] as const}
                value={value.chatWidth}
                onChange={(chatWidth) => patch({ chatWidth })}
                label={t}
              />
            </>
          )}
        </>
      );
    if (page === 'notifications')
      return (
        <>
          <Caption>
            {t('phone')} · {t('messages')}
          </Caption>
          <Card>
            {localToggle('notifications')}
            {value.notifications && (
              <>
                {localToggle('notifyOnCompletion')}
                {localToggle('notifyOnWaitingOnYou')}
                {localToggle('notifyOnError')}
              </>
            )}
          </Card>
          <Caption>{t('push')}</Caption>
          <Card>
            <Toggle
              label={t('pushSubscribe')}
              disabled={push.busy || ((!computer || push.pending) && !push.enabled)}
              value={push.enabled}
              onChange={(enable) => void push.change(enable)}
            />
            {push.busy && <ActivityIndicator />}
            {!computer && !push.pending && <Caption>{t('pairHint')}</Caption>}
            {computer && !push.pending && push.failure !== 'localOnly' && <Caption>{t('pushContent')}</Caption>}
            {computer && push.registered && <Info label={t('host')} value={computer.address} />}
            {push.pending && !push.busy && (
              <>
                <Caption>{t('pushRemovalPending')}</Caption>
                {!push.enabled &&
                  (push.retryRemoval ? (
                    <Row label={t('retryAction')} onPress={() => void push.change(false)} />
                  ) : (
                    <Row label={t('confirm')} onPress={push.confirmRemoval} />
                  ))}
              </>
            )}
            {push.failure === 'localOnly' && <Caption>{t('pushLocalOnly')}</Caption>}
            {push.failure === 'denied' && (
              <Row
                label={t('pushDenied')}
                detail={t('settings')}
                icon="settings"
                onPress={() => void Linking.openSettings().catch(() => {})}
              />
            )}
            {push.failure === 'unavailable' && <Caption>{t('pushUnsupported')}</Caption>}
            {push.failure === 'failed' && !push.pending && <Caption>{t('pushEnableFailed')}</Caption>}
            {push.enabled && !push.registered && !push.pending && !push.busy && (
              <Row label={t('retryAction')} onPress={() => void push.change(true)} />
            )}
          </Card>
          {target && !target.host.workspace && (
            <>
              <Caption>{name}</Caption>
              <Profile {...target} page={page} />
            </>
          )}
        </>
      );
    if (page === 'voice')
      return (
        <>
          <Caption>{t('speechRecognition')}</Caption>
          <Card>
            {localToggle('dictation')}
            {value.dictation && (
              <>
                {languageRow}
                {localToggle('dictationAutoSend')}
              </>
            )}
          </Card>
          {languageSheet}
          <Caption>{t('read')}</Caption>
          <Card>
            {localToggle('speechButton')}
            {localToggle('autoRead')}
          </Card>
          {scale('speechRate')}
          {scale('speechPitch')}
        </>
      );
    if (page === 'about')
      return (
        <Card>
          <Info label="Ling" value={version} />
        </Card>
      );
    if (page === 'engine')
      return (
        <Card>
          <Info label="OpenCode" value={detail.engine ?? '—'} />
          {phone?.workspace && (
            <>
              <Info label={t('workspace')} value={phone.workspace} />
              <Load read={(signal) => phone.settings.version(phone.workspace!, signal)}>
                {(v) => <Info label={t('version')} value={v} />}
              </Load>
              <Load key={toolRevision} read={(signal) => phone.settings.agentTools(signal)}>
                {(flags) => (
                  <>
                    {(['agentKnowledgeToolEnabled', 'agentRenderToolEnabled', 'agentWorkflowToolEnabled'] as const).map(
                      (name) => (
                        <Toggle
                          key={name}
                          label={t(name)}
                          value={flags[name]}
                          disabled={toolChange.busy}
                          onChange={(enabled) =>
                            void toolChange.run(
                              (signal) => phone.settings.agentTools(signal, { name, enabled }),
                              () => reloadTools((n) => n + 1)
                            )
                          }
                        />
                      )
                    )}
                    {flags.restart && <Caption>{t('toolsRestart')}</Caption>}
                  </>
                )}
              </Load>
              {toolChange.error}
            </>
          )}
        </Card>
      );
    if (!host || !session || !target || !page) return null;
    const { api } = host;
    const { directory } = session;
    if (page === 'sessions')
      return (
        <>
          <Caption>
            {t('new')} · {host.workspace ? t('phone') : directory}
          </Caption>
          <Card>
            <Row
              label={t('defaultModel')}
              value={defaults?.model?.id ?? t('auto')}
              detail={defaults?.model?.variant}
              link
              onPress={() => setDefault('model')}
            />
            <Row label={t('agent')} value={defaults?.agent ?? t('auto')} link onPress={() => setDefault('agent')} />
          </Card>
          {selectDefault === 'model' && (
            <Sheet
              title={t('defaultModel')}
              close={() => {
                setDefault(undefined);
                setQuery('');
              }}
            >
              {search}
              <Load key={catalogRevision} read={(signal) => api.models(directory, signal)}>
                {(items) => {
                  const rows = items.filter((item) => filter(item.providerID + ' ' + item.name + ' ' + item.id));
                  return (
                    <Card>
                      {!query && (
                        <Row
                          label={t('auto')}
                          checked={!defaults?.model}
                          onPress={() => choose({ model: undefined })}
                        />
                      )}
                      {rows.length
                        ? rows.map((item) => (
                            <Card key={item.providerID + '/' + item.id}>
                              <Row
                                icon="sparkles"
                                key={item.providerID + '/' + item.id}
                                label={item.name}
                                detail={item.providerID + ' · ' + item.id}
                                checked={
                                  item.id === defaults?.model?.id && item.providerID === defaults?.model?.providerID
                                }
                                onPress={() => choose({ model: { id: item.id, providerID: item.providerID } })}
                              />
                              {item.id === defaults?.model?.id &&
                                item.providerID === defaults?.model?.providerID &&
                                !!item.variants.length && (
                                  <>
                                    <Caption>{t('effort')}</Caption>
                                    {[undefined, ...item.variants.map((v) => v.id)].map((variant) => (
                                      <Row
                                        key={variant ?? ''}
                                        label={variant ?? t('auto')}
                                        checked={defaults?.model?.variant === variant}
                                        onPress={() =>
                                          choose({ model: { id: item.id, providerID: item.providerID, variant } })
                                        }
                                      />
                                    ))}
                                  </>
                                )}
                            </Card>
                          ))
                        : noResults}
                    </Card>
                  );
                }}
              </Load>
            </Sheet>
          )}
          {selectDefault === 'agent' && (
            <Sheet title={t('agent')} close={() => setDefault(undefined)}>
              <Load read={(signal) => api.agents(directory, signal)}>
                {(items) => (
                  <Card>
                    <Row label={t('auto')} checked={!defaults?.agent} onPress={() => choose({ agent: undefined })} />
                    {items.map((item) => (
                      <Row
                        key={item.id}
                        icon="bot"
                        label={item.name}
                        detail={item.description}
                        checked={defaults?.agent === item.id}
                        onPress={() => choose({ agent: item.id })}
                      />
                    ))}
                  </Card>
                )}
              </Load>
            </Sheet>
          )}
          <ContextSettings {...target} />
          <Caption>{t('phone')} · USD</Caption>
          <Card>{localToggle('costAlert')}</Card>
          {value.costAlert &&
            (['warnAt', 'criticalAt'] as const).map((key) => (
              <EditText
                key={key}
                label={t(key)}
                value={String(value[key])}
                disabled={false}
                pattern={/^\d{1,6}(\.\d{1,2})?$/}
                valid={(text) =>
                  Number(text) > 0 && (key === 'warnAt' ? Number(text) < value.criticalAt : Number(text) > value.warnAt)
                }
                save={(v) => patch({ [key]: Number(v) })}
              />
            ))}
          {!host.workspace && (
            <>
              <Caption>{name}</Caption>
              <Profile {...target} page="sessions" />
            </>
          )}
        </>
      );
    if (page === 'webSearch') return <ContextSettings {...target} web />;
    if (page === 'agents' || page === 'commands' || page === 'snippets' || page === 'skills' || page === 'mcp')
      return <ConfigList {...target} resource={page} />;
    if (page === 'behavior' || page === 'general' || page === 'projects' || page === 'git')
      return <Profile {...target} page={page} />;
    if (page === 'providers')
      return (
        <>
          {host.workspace && <KeyPicker host={host} connected={() => reload((n) => n + 1)} />}
          {!host.workspace && <Profile {...target} page="models" />}
          {search}
          {providerChange.error}
          <Load
            key={catalogRevision}
            read={(signal) =>
              Promise.all([
                host.settings.providers(directory, signal),
                host.settings.disabledProviders(directory, signal),
                api.integrations(directory, signal),
              ])
            }
          >
            {([items, config, connections]) => {
              const connected = new Set(connections.filter((c) => c.connected).map((c) => c.id));
              const labels = new Map<string, string>(
                items.map((item) => [
                  item.id,
                  item.name + (connected.has(item.integrationID ?? item.id) ? ' · ' + t('connected') : ''),
                ])
              );
              for (const id of config.providers) if (!labels.has(id)) labels.set(id, id);
              const rows = Array.from(labels).filter(([id, label]) => filter(label + ' ' + id));
              return rows.length ? (
                <Card>
                  {rows.map(([id, label]) => (
                    <Toggle
                      key={id}
                      disabled={providerChange.busy || config.enterpriseMode}
                      label={label}
                      value={!config.providers.includes(id)}
                      onChange={(enabled) =>
                        void providerChange.run(
                          (signal) => host.settings.disableProvider(directory, id, !enabled, signal),
                          () => reload((n) => n + 1)
                        )
                      }
                    />
                  ))}
                </Card>
              ) : (
                noResults
              );
            }}
          </Load>
        </>
      );
    return <ComputerSettings {...target} page={page} />;
  };
  const matches = (key: LiveSetting) =>
    filter(
      [
        t(key),
        detail[key],
        key === 'display'
          ? t('language')
          : key === 'voice'
          ? [t('voiceInput'), t('speechRecognition'), t('dictationAutoSend'), t('read')].join(' ')
          : key === 'notifications'
          ? [t('push'), t('focused')].join(' ')
          : key === 'sessions'
          ? t('defaultModel')
          : key === 'agents'
          ? t('agent')
          : key === 'providers'
          ? 'API Key'
          : '',
      ].join(' ')
    );
  const group = (title: string, items: readonly LiveSetting[]) => {
    const rows = items.filter(matches);
    return rows.length ? (
      <>
        <Caption>{title}</Caption>
        <Card>
          {rows.map((key) => (
            <Row
              key={key}
              label={t(key)}
              icon={icons[key]}
              value={detail[key]}
              link
              onPress={() => {
                setQuery('');
                go(key);
              }}
            />
          ))}
        </Card>
      </>
    ) : null;
  };
  const device = target && !host?.workspace ? computerPages : [];
  const available: readonly LiveSetting[] = !target
    ? []
    : host?.workspace
    ? [...runtime, 'magicPrompts', 'extensions']
    : runtime;
  return (
    <Page
      title={t(page ?? 'settings')}
      subtitle={page && app.some((key) => key === page) ? t('phone') : name}
      close={close}
      back={back}
    >
      {page ? (
        render()
      ) : (
        <>
          <Search value={query} onChange={setQuery} placeholder={t('searchSettings')} />
          {group(t('app'), app)}
          {group(name, available)}
          {group(t('host'), device)}
          {![...app, ...available, ...device].some(matches) && noResults}
        </>
      )}
    </Page>
  );
}

function KeyPicker({ host, connected }: { host: Connection; connected: () => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, search] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const close = () => {
    if (!pending.current) {
      setOpen(false);
      setFailed(false);
      search('');
    }
  };
  async function connect(id: string) {
    if (pending.current) return;
    const control = new AbortController();
    pending.current = control;
    setBusy(true);
    setFailed(false);
    try {
      const saved = await host.api.connectKey(
        id,
        (path) => promptForKey(path, t('connect'), t('cancel')),
        control.signal
      );
      if (saved && !control.signal.aborted) {
        setOpen(false);
        search('');
        connected();
      }
    } catch {
      if (!control.signal.aborted) setFailed(true);
    } finally {
      pending.current = null;
      if (!control.signal.aborted) setBusy(false);
    }
  }
  const directory = host.workspace;
  if (!directory) return null;
  return (
    <>
      <Card>
        <Row label={t('add') + ' · API Key'} icon="plus" link onPress={() => setOpen(true)} />
      </Card>
      {open && (
        <Sheet title={t('providers') + ' · API Key'} close={close}>
          <Search value={query} onChange={search} placeholder={t('search')} />
          {failed && <Caption>{t('actionFailed')}</Caption>}
          <Load read={(signal) => host.api.integrations(directory, signal)}>
            {(items) => {
              const rows = items.filter(
                (item) =>
                  item.key &&
                  /^[a-zA-Z0-9_-]+$/.test(item.id) &&
                  (item.name + ' ' + item.id).toLowerCase().includes(query.trim().toLowerCase())
              );
              return rows.length ? (
                rows.map((item) => (
                  <Row
                    key={item.id}
                    label={item.name}
                    detail={item.id}
                    value={item.connected ? t('connected') : undefined}
                    disabled={busy}
                    icon="lock"
                    onPress={() => void connect(item.id)}
                  />
                ))
              ) : (
                <Caption>{t('noResults')}</Caption>
              );
            }}
          </Load>
        </Sheet>
      )}
    </>
  );
}
