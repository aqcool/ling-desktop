import { styles as controls } from '@/lib/styles';
import { Icon } from './Icon';
import { conclusion } from './Atlas';
import { sizes } from '@/lib/preferences';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useEffect, useRef, useState } from 'react';
import { Clipboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  current,
  writable,
  runnable,
  examples,
  routes,
  hasDraft,
  routeFile,
  checklist,
  itineraryText,
  type State,
  type Action,
} from '@/lib/demo';
import { useI18n } from '@/lib/i18n';
import Svg, { Path } from 'react-native-svg';
import { OPEN_CHAMBER_LOGO_ART as logo } from '../../../ui/src/components/ui/lingLogoArt';
import { ActionButton, Row, Sheet, Caption } from './Controls';
import { usePalette } from '@/lib/theme';
import RouteScene from './RouteScene';
import { Diff, Itinerary } from './Workspace';

export function Transcript({
  state,
  dispatch,
  files,
  status,
  team,
  positions,
}: {
  state: State;
  dispatch: (action: Action) => void;
  files: (name: string) => void;
  status: () => void;
  team: () => void;
  positions: Map<string, { offset: number; count: number }>;
}) {
  const { t } = useI18n();
  const c = usePalette();
  const session = current(state);
  const { messages, route, example, decision, replies, place, paused, queue } = session;
  const fontSize = sizes[state.app.size];
  const messageStyle = { fontSize, lineHeight: Math.round(fontSize * 1.6), marginBottom: state.app.compact ? 7 : 16 };
  const blocked = !writable(state);
  const busyDraft = hasDraft(session);
  const reason = t(runnable(state) ? 'readOnly' : 'stopped');
  const [sheet, setSheet] = useState<'save' | 'details'>();
  const [copied, setCopied] = useState(false);
  const device = state[state.host];
  const smart = device.smart && device.prefs.installed.routes === 'enabled';
  const saved = device.files.includes(route);
  const replacing = !!device.files.length && !saved;
  const copy = async () => {
    const text = itineraryText(route);
    try {
      if (Platform.OS === 'web') await navigator.clipboard.writeText(text);
      else Clipboard.setString(text);
      setCopied(true);
    } catch {
      setSheet('details');
    }
  };
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  const saveRoute = (
    <ActionButton
      disabled={!saved && blocked}
      label={!saved && blocked ? reason : t(saved ? 'saved' : 'save')}
      icon={saved ? 'check' : 'folder'}
      onPress={() => {
        if (!saved) return setSheet('save');
        setSheet(undefined);
        files(routeFile);
      }}
    />
  );
  const list = useRef<FlashListRef<string>>(null);
  const id = state.host + device.selected;
  const count = messages.length;
  const previous = useRef(count);
  useEffect(() => {
    if (count !== previous.current) list.current?.scrollToEnd({ animated: false });
    previous.current = count;
    const view = list.current;
    return () => {
      if (view) positions.set(id, { offset: view.getAbsoluteLastScrollOffset(), count });
    };
  }, [id, count, positions]);
  const bubble = (message: string) => (
    <Text selectable style={[styles.bubble, messageStyle, { color: c.ink, backgroundColor: c.secondary }]}>
      {message}
    </Text>
  );
  return (
    <FlashList
      ref={list}
      data={messages}
      onLoad={() => {
        const position = positions.get(id);
        if (position?.count === count) list.current?.scrollToOffset({ offset: position.offset, animated: false });
        else if (count) list.current?.scrollToEnd({ animated: false });
      }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 17, paddingBottom: 130 }}
      ListHeaderComponent={
        example ? (
          <View>
            {bubble(examples[example].prompt)}
            <Author />
            <Text selectable style={[styles.answer, messageStyle, { color: c.ink }]}>
              {example === 'phone'
                ? routes[route].reply
                : example === 'scan'
                ? paused
                  ? '已确认版本号，文件名检查已暂停。'
                  : '已定位设计稿目录并确认版本号，正在核对文件名。'
                : example === 'lead'
                ? state.atlas.published
                  ? conclusion
                  : '交互审查和回归测试已完成，可以查看两项检查结果。'
                : example === 'code'
                ? '登录请求完成前，按钮仍可重复点击。建议在请求期间禁用登录按钮。'
                : '建议从溪谷徒步、山居访谈和手绘地图三个角度展开。用一张路线图串起各篇，沿途标出几处可以停下来阅读的地点。'}
            </Text>
            {example === 'lead' && <ActionButton label={t('team') + ' · Lead'} icon="users" onPress={team} />}
            {example === 'scan' && (
              <>
                <Row icon="list" link label={t('steps')} detail="2 / 3" onPress={status} />
                <ActionButton
                  icon={paused ? 'play' : 'pause'}
                  label={t(paused ? 'resume' : 'pause')}
                  onPress={() => dispatch({ type: 'pause' })}
                />
                {!!queue?.length && (
                  <Caption>
                    {t('queue')} · {queue.length}
                  </Caption>
                )}
                {queue?.map((queued, index) => (
                  <Row
                    key={index}
                    label={[queued.attachment, queued.draft].filter(Boolean).join(' · ')}
                    detail={t(busyDraft ? 'unsaved' : 'withdraw')}
                    icon="restore"
                    disabled={busyDraft}
                    onPress={() => dispatch({ type: 'dequeue', index })}
                  />
                ))}
              </>
            )}
            {decision && (
              <View style={[styles.card, { backgroundColor: c.tile, padding: 8 }]}>
                <Text style={{ color: c.ink, fontSize: 16, fontWeight: '600', padding: 10 }}>
                  {decision === 'pending' ? '允许修改登录按钮？' : t(decision)}
                </Text>
                <Diff />
                {decision === 'pending' && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Row
                        label={t('deny')}
                        icon="close"
                        onPress={() =>
                          dispatch({
                            type: 'decide',
                            decision: 'denied',
                            host: state.host,
                            index: device.selected,
                          })
                        }
                      />
                    </View>
                    <ActionButton
                      disabled={blocked}
                      label={blocked ? reason : t('allow')}
                      icon="check"
                      onPress={() =>
                        dispatch({
                          type: 'decide',
                          decision: 'allowed',
                          host: state.host,
                          index: device.selected,
                        })
                      }
                    />
                  </View>
                )}
              </View>
            )}
            {example === 'phone' && (
              <View style={[styles.card, { backgroundColor: c.tile }]}>
                {smart ? (
                  <RouteScene
                    route={route}
                    dom={{ useExpoDOMWebView: false, scrollEnabled: false, style: { height: 145, flex: 0 } }}
                    onSelect={async (value) => {
                      setCopied(false);
                      dispatch({ type: 'route', route: value, host: state.host, index: device.selected });
                    }}
                  />
                ) : (
                  <Text style={[styles.author, { color: c.ink, margin: 16 }]}>{routes[route].title}</Text>
                )}
                <Itinerary route={route} />
                <View style={{ marginHorizontal: 12 }}>{saveRoute}</View>
              </View>
            )}
            {example === 'phone' && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t(copied ? 'copied' : 'copy')}
                  style={controls.circle}
                  onPress={copy}
                >
                  <Icon name={copied ? 'check' : 'copy'} size={17} color={c.muted} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('details')}
                  style={controls.circle}
                  onPress={() => setSheet('details')}
                >
                  <Icon name="map" size={17} color={c.muted} />
                </Pressable>
                <Text style={{ color: c.muted, flex: 1, textAlign: 'right', fontSize: 12 }}>
                  {copied ? t('copied') : smart ? t('routes') + ' · ' + t('plugins') : routes[route].title}
                </Text>
              </View>
            )}
            {sheet && (
              <Sheet
                title={sheet === 'details' ? routes[route].title : t(replacing ? 'replace' : 'save')}
                close={() => setSheet(undefined)}
              >
                <Caption>
                  {state.host === 'phone' ? t('phone') : 'MacBook Pro'} · {session.project} / {routeFile}
                </Caption>
                <Text selectable style={[styles.answer, messageStyle, { color: c.ink, padding: 12 }]}>
                  {itineraryText(route)}
                </Text>
                {sheet === 'save' ? (
                  <>
                    <ActionButton
                      label={t(replacing ? 'replace' : 'allow')}
                      icon="check"
                      disabled={blocked}
                      onPress={() => {
                        dispatch({ type: 'save', host: state.host, index: device.selected, route });
                        setSheet(undefined);
                      }}
                    />
                    <Row label={t('deny')} icon="close" onPress={() => setSheet(undefined)} />
                  </>
                ) : (
                  saveRoute
                )}
              </Sheet>
            )}
          </View>
        ) : messages.length ? null : (
          <EmptyConversation>
            {state.host === 'phone' ? t('phone') : 'MacBook Pro'} · {session.project} ·{' '}
            {t((session.choice ?? device).agent)}
          </EmptyConversation>
        )
      }
      renderItem={({ item, index }) => {
        const requested = replies?.[index];
        const reply = place
          ? '已保留连点测试的示例改动。请在工作区核对差异。'
          : requested === 'job'
          ? '模拟运行已完成，未调用外部工具。'
          : requested === 'checklist'
          ? '已找到你的行前清单，可以查看要带的物品。'
          : requested
          ? '已切换行程：' + routes[requested].title + '。'
          : t('sent');
        return (
          <View>
            {bubble(item)}
            <Text style={[styles.author, { color: c.ink, marginBottom: 6 }]}>Ling</Text>
            <Text selectable style={[styles.answer, messageStyle, { color: c.ink }]}>
              {reply}
            </Text>
            {requested === 'checklist' && (
              <Row label={checklist.name} link icon="file" onPress={() => files(checklist.name)} />
            )}
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  bubble: {
    alignSelf: 'flex-end',
    maxWidth: '87%',
    borderRadius: 23,
    borderBottomEndRadius: 6,
    paddingVertical: 11,
    paddingHorizontal: 16,
    fontSize: 16,
    lineHeight: 25,
    marginBottom: 20,
    writingDirection: 'auto',
  },
  author: { fontSize: 16, fontWeight: '700' },
  answer: { fontSize: 16, lineHeight: 27, marginBottom: 14 },
  card: { borderRadius: 24, overflow: 'hidden', paddingBottom: 12, boxShadow: '0 2px 12px #00000008' },
});

export function EmptyConversation({ children }: { children: React.ReactNode }) {
  const c = usePalette();
  const { t } = useI18n();
  return (
    <View style={{ alignItems: 'center', marginTop: 90, gap: 12 }}>
      <Svg width={48} height={48} viewBox="0 0 32 32">
        {logo.tiers.map((d, index) => (
          <Path key={d} d={d} fill={c.ink} opacity={logo.tierOpacity[index]} />
        ))}
      </Svg>
      <Text style={{ fontWeight: '600', color: c.ink, fontSize: 21 }}>{t('new')}</Text>
      <Text style={{ color: c.muted }}>{children} </Text>
    </View>
  );
}

export function Author() {
  const c = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 8 }}>
      <Svg width={19} height={19} viewBox="0 0 32 32">
        {logo.tiers.map((d, index) => (
          <Path key={d} d={d} fill={c.ink} opacity={logo.tierOpacity[index]} />
        ))}
      </Svg>
      <Text style={[styles.author, { color: c.ink }]}>Ling</Text>
    </View>
  );
}

export { styles as messageStyles };
