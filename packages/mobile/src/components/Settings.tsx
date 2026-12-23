import { AppSettings } from './AppSettings';
import { HostSettings } from './HostSettings';
import { Icon, type IconName } from './Icon';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { agents, efforts, availableModels, type Choice, type State, type Action } from '@/lib/demo';
import { useI18n, type Label } from '@/lib/i18n';
import { hostItems, appItems } from '@/lib/preferences';
import { usePalette } from '@/lib/theme';
import { ActionButton, Card, Caption, Page, Row, Search, Segments, Sheet } from './Controls';

const appearance = ['system', 'light', 'dark'] as const;
export type Appearance = (typeof appearance)[number];

export function Landscape({ title, subtitle }: { title: string; subtitle: string }) {
  const c = usePalette();
  const { rtl } = useI18n();
  return (
    <View
      style={{
        backgroundColor: c.tile,
        borderRadius: 24,
        overflow: 'hidden',
        justifyContent: 'center',
        minHeight: 128,
        padding: 20,
      }}
    >
      <View style={[StyleSheet.absoluteFill, { transform: [{ scaleX: rtl ? -1 : 1 }] }]} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 360 128" preserveAspectRatio="none">
          <Circle cx={265} cy={36} r={17} fill={c.ink} opacity={0.12} />
          <Path
            d="M0 110 Q65 80 115 98 T193 83 Q215 74 237 80 Q280 63 304 68 Q337 36 360 52 V128 H0Z"
            fill={c.ink}
            opacity={0.055}
          />
          <Path
            d="M0 122 Q80 114 129 121 Q178 109 205 113 Q242 87 277 91 Q310 61 360 71 V128 H0Z"
            fill={c.ink}
            opacity={0.1}
          />
          <Path d="M173 128 Q213 107 256 109 C302 109 305 76 360 82 V128Z" fill={c.ink} opacity={0.19} />
          <Path
            d="M304 99V54L306 40L308 54V99ZM291 58Q300 58 306 52Q312 58 321 58L317 62H295ZM289 68Q300 68 306 61Q312 68 323 68L318 72H294ZM287 79Q299 79 306 71Q313 79 325 79L319 84H293ZM296 59H316V98H296Z"
            fill={c.ink}
            opacity={0.48}
            fillRule="nonzero"
          />
        </Svg>
      </View>
      <Text numberOfLines={2} style={{ maxWidth: '75%', fontSize: 23, fontWeight: '700', color: c.ink }}>
        {title}
      </Text>
      <Text style={{ maxWidth: '75%', color: c.muted, fontSize: 14, marginTop: 6 }}>{subtitle}</Text>
    </View>
  );
}

export function ModelSheet({
  value,
  models,
  title,
  onSave,
  reset,
  close,
}: {
  value: Choice;
  models: string[];
  title: string;
  onSave: (choice: Choice) => void;
  reset?: () => void;
  close: () => void;
}) {
  const { t } = useI18n();
  const [model, setModel] = useState(value.model);
  const [agent, setAgent] = useState(value.agent);
  const [effort, setEffort] = useState(value.effort);
  return (
    <Sheet title={title} close={close}>
      <Caption>{t('agent')}</Caption>
      <Segments items={agents} label={(id) => t(id)} value={agent} onChange={setAgent} />
      <Caption>{t('model')}</Caption>
      {models.map((name) => (
        <Row icon="sparkles" key={name} checked={model === name} label={name} onPress={() => setModel(name)} />
      ))}
      <Caption>{t('effort')}</Caption>
      <Segments items={efforts} label={(id) => t(id)} value={effort} onChange={setEffort} />
      {reset && <Row label={t('defaults')} icon="restore" onPress={reset} />}
      <View style={{ marginTop: 12 }}>
        <ActionButton label={t('done')} icon="check" onPress={() => onSave({ model, agent, effort })} />
      </View>
    </Sheet>
  );
}

export type HostSetting = (typeof hostItems)[number];
export type AppSetting = (typeof appItems)[number] | 'account';
export type Setting = HostSetting | AppSetting;
export type SettingsProps = {
  state: State;
  dispatch: (action: Action) => void;
  preference: Appearance;
  setPreference: (value: Appearance) => void;
};
const icons: Record<Setting, IconName> = {
  account: 'user',
  providers: 'sparkles',
  agent: 'bot',
  extensions: 'blocks',
  skills: 'wand',
  mcp: 'plug',
  plugins: 'puzzle',
  integrations: 'globe',
  engine: 'cpu',
  display: 'palette',
  chatInput: 'chat',
  notifications: 'bell',
  voice: 'mic',
  privacy: 'lock',
  about: 'info',
};
const related: Partial<Record<Setting, Label[]>> = {
  account: ['sync', 'login'],
  providers: ['defaultModel', 'modelName', 'budget', 'effort', 'routing'],
  agent: ['preferences', 'code', 'plan'],
  extensions: ['smart', 'plugins', 'routes', 'charts', 'clip', 'gallery'],
  skills: ['commands', 'templates', 'snippets', 'review', 'weekly'],
  mcp: ['server', 'docs', 'filesTool'],
  plugins: ['summary'],
  integrations: ['web', 'calendar'],
  engine: ['logs', 'autoStart', 'taskProgress'],
  display: ['appearance', 'size', 'opaque', 'quiet', 'dark', 'light'],
  chatInput: ['compact', 'enter'],
  notifications: ['activity', 'hide', 'pending'],
  voice: ['read', 'voiceInput', 'language'],
  privacy: ['previewCache', 'biometrics'],
};
const aliases: Partial<Record<Setting, string>> = {
  providers: 'API Key URL provider DeepSeek OpenAI 密钥 额度 思考强度',
  mcp: 'MCP',
  agent: 'Agent',
  extensions: 'OpenUI 智能UI 目录 可视化',
  integrations: 'GitHub Brave Exa',
  plugins: 'OpenCode',
  display: 'Liquid Glass 液态玻璃 字号 透明度 动效',
  chatInput: '键盘 换行 发送',
  voice: '麦克风 转写 语速',
  privacy: '解锁 缓存 存储',
  account: '个人 账户 云端',
  skills: '/summary /translate 快捷指令 模板',
  engine: 'Node.js SQLite',
};
const isHost = (key: Setting): key is HostSetting => hostItems.some((item) => item === key);
export function Settings(
  props: SettingsProps & { page?: Setting; go: (page: Setting) => void; back: () => void; close: () => void }
) {
  const { state, page, go, back, close, preference } = props;
  const { t } = useI18n();
  const { app, host } = state;
  const device = state[host];
  const p = device.prefs;
  const name = host === 'phone' ? t('phone') : 'MacBook Pro';
  const on = (enabled: boolean) => t(enabled ? 'enabled' : 'disabled');
  const total = (items: boolean[]) => items.filter(Boolean).length;
  const detail: Record<Setting, string> = {
    account: t(app.signedIn ? 'connected' : 'local'),
    providers: device.model,
    agent: t(device.agent),
    extensions: t('smart') + ' · ' + on(device.smart),
    skills: String(total([p.organize, p.review, p.weekly, p.summary, p.translate])) + ' · ' + t('enabled'),
    mcp: String(total([p.projectFiles, p.docs, p.serverOn])) + ' · ' + t('connected'),
    plugins: on(p.runtime),
    integrations: t('web') + ' · ' + on(p.web),
    engine: t(app.engine ? 'running' : 'stopped'),
    display: t(preference),
    chatInput: t('enter') + ' · ' + on(app.enter),
    notifications: on(app.alerts),
    voice: t('read') + ' · ' + on(app.read),
    privacy: app.cache + ' MB',
    about: '06 · ' + t('demo'),
  };
  return (
    <SettingsIndex
      name={name}
      page={page}
      go={go}
      back={back}
      close={close}
      detail={detail}
      demo
      signedIn={app.signedIn}
      modelNames={availableModels(device).join(' ')}
    >
      {page && (isHost(page) ? <HostSettings {...props} page={page} /> : <AppSettings {...props} page={page} />)}
    </SettingsIndex>
  );
}
export function SettingsIndex({
  name,
  page,
  go,
  back,
  close,
  detail,
  demo,
  signedIn,
  modelNames = '',
  apiKey = false,
  children,
}: {
  name: string;
  page?: Setting;
  go: (page: Setting) => void;
  back: () => void;
  close: () => void;
  detail: Partial<Record<Setting, string>>;
  demo?: boolean;
  signedIn?: boolean;
  modelNames?: string;
  apiKey?: boolean;
  children: ReactNode;
}) {
  const [query, setQuery] = useState('');
  const { t } = useI18n();
  const c = usePalette();
  const title = (key: Setting) => {
    if (key === 'agent') return t('agentSettings');
    if (key === 'plugins') return t('runtime');
    if (key === 'mcp' && !t(key).includes('MCP')) return 'MCP · ' + t(key);
    return t(key);
  };
  const search = query.trim().toLocaleLowerCase();
  const matches = (key: Setting) => {
    if (!(key in detail)) return false;
    if (!search) return true;
    const shared = demo || key === 'display' || key === 'chatInput';
    return [
      title(key),
      key === 'account' ? '' : appItems.some((item) => item === key) ? t('app') : t('host') + ' ' + name,
      detail[key],
      ...(shared ? (related[key] ?? []).map(t) : []),
      key,
      shared ? aliases[key] : '',
      key === 'providers' && !demo ? t('defaultModel') : '',
      key === 'providers' && apiKey ? 'API Key 密钥' : '',
      key === 'providers' ? modelNames : '',
    ]
      .join(' ')
      .toLocaleLowerCase()
      .includes(search);
  };
  const hostRows = hostItems.filter(matches),
    appRows = appItems.filter(matches);
  const row = (key: Setting) => (
    <Row key={key} link icon={icons[key]} label={title(key)} value={detail[key]} onPress={() => go(key)} />
  );

  return (
    <>
      <View style={{ flex: 1, display: page ? 'none' : 'flex' }}>
        <Page title={t('settings')} close={close} back={back}>
          <Search placeholder={t('searchSettings')} value={query} onChange={setQuery} />
          {!demo && !search ? (
            <Landscape title={name} subtitle={t('host')} />
          ) : !search ? (
            <Pressable accessibilityRole="button" accessibilityLabel={title('account')} onPress={() => go('account')}>
              <Landscape
                title={signedIn ? 'Ling · ' + t('demo') : t('account')}
                subtitle={t('phone') + ' · ' + t('preferences')}
              />
              <View
                style={{
                  position: 'absolute',
                  end: 12,
                  top: 12,
                  backgroundColor: c.tile,
                  borderRadius: 20,
                  padding: 7,
                }}
              >
                <Icon name="next" size={16} />
              </View>
            </Pressable>
          ) : (
            matches('account') && <Card>{row('account')}</Card>
          )}
          {!!hostRows.length && (
            <>
              <Caption>
                {t('host')} · {name}
              </Caption>
              <Card>{hostRows.map(row)}</Card>
            </>
          )}
          {!!appRows.length && (
            <>
              <Caption>{t('app')}</Caption>
              <Card>{appRows.map(row)}</Card>
            </>
          )}
          {!hostRows.length && !appRows.length && !matches('account') && <Caption>{t('noResults')}</Caption>}
        </Page>
      </View>
      {page && (
        <Page
          key={page}
          title={title(page)}
          subtitle={(isHost(page) ? name : t('phone')) + (demo ? ' · ' + t('demo') : '')}
          back={back}
          close={close}
        >
          {children}
        </Page>
      )}
    </>
  );
}
