import { testChange } from '@/lib/atlas';
import { Workflows } from './Workflows';
import { ApplyPlace } from './Atlas';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  current,
  writable,
  runnable,
  routes,
  routeFile,
  itineraryText,
  checklist,
  type State,
  type Action,
  type Route,
} from '@/lib/demo';
import { useI18n } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';
import { ActionButton, Info, Card, Caption, Page, Pages, Row, Segments, Toggle } from './Controls';
import { Landscape } from './Settings';

const before = '<Button onPress={login}>登录</Button>';
const after = '<Button disabled={pending} onPress={login}>登录</Button>';
type Document = { name: string; text: string; route?: Route };

export function documents(state: State): Document[] {
  const device = state[state.host];
  const session = current(state);
  const tests = { name: 'src/login.test.ts', text: testChange };
  if (session.place) return session.messages.length ? [tests] : [];
  switch (session.project) {
    case 'Atlas': {
      const written = device.sessions.some((item) => item.decision === 'allowed');
      return [
        { name: 'src/LoginButton.tsx', text: written ? after : before },
        { name: '设计稿索引.md', text: '登录页 · v3\n首页 · v2' },
        ...(state.atlas.places.some((p) => p.applied) ? [tests] : []),
      ];
    }
    case '溪山周刊':
      return [
        {
          name: '春季刊前言.md',
          text: '春天沿着溪流回到山里。\n\n这一期，我们从旧桥边出发，记录一条河流经过的村落、田野和人家。',
        },
        { name: '采访提纲.md', text: '第一次来溪边是什么时候？\n最喜欢哪一段路？' },
      ];
    case '个人':
      return [...device.files.map((route) => ({ name: routeFile, text: itineraryText(route), route })), checklist];
  }
}

export function Diff() {
  const c = usePalette();
  return (
    <View style={{ padding: 12, gap: 8 }}>
      <Text style={{ color: c.muted }}>src/LoginButton.tsx</Text>
      <Text selectable style={{ color: c.muted, textDecorationLine: 'line-through', lineHeight: 22 }}>
        − {before}
      </Text>
      <Text selectable style={{ color: c.ink, lineHeight: 22 }}>
        + {after}
      </Text>
    </View>
  );
}

export function Workspace({
  state,
  dispatch,
  close,
  file,
}: {
  state: State;
  dispatch: (action: Action) => void;
  close: () => void;
  file?: string;
}) {
  const { t } = useI18n();
  const c = usePalette();
  const device = state[state.host];
  const session = current(state);
  const { project } = session;
  const place = state.atlas.places.find((p) => p.name === session.place);
  const [command, setCommand] = useState<'pwd' | 'ls'>();
  const [knowledge, setKnowledge] = useState<'notes' | 'todo' | 'plan' | 'memory'>('notes');
  const knowledgeText = {
    个人: {
      todo: '出发前检查天气',
      plan: '确认集合地点，带好雨具，出发前检查天气。',
      memory: '行程尽量安排在步行可达的范围内。',
    },
    溪山周刊: { todo: '整理本期采访提纲', plan: '周三定稿，周五发布。', memory: '采访内容使用第一人称。' },
    Atlas: {
      todo: '复核登录按钮',
      plan: '检查重复提交、弱网和异常恢复三个场景。',
      memory: '代码审查时同时检查键盘操作。',
    },
  }[project];
  const tabs =
    project === 'Atlas'
      ? (['files', 'changes', 'knowledge', 'preview', 'terminal', 'workflows'] as const)
      : (['files', 'knowledge', 'preview'] as const);
  const [tab, setTab] = useState<(typeof tabs)[number]>('files');
  const docs = documents(state);
  const [selected, setSelected] = useState(() => docs.find((doc) => doc.name === file));
  const back = () => setSelected(undefined);
  const subtitle = (state.host === 'phone' ? t('phone') : 'MacBook Pro') + ' · ' + project;
  const savedNote = device.notes[project] ?? '';
  const note = device.noteDrafts[project] ?? savedNote;
  const preview = selected ?? docs[0];
  if (place)
    return (
      <Pages back={close}>
        <Page title={place.name} subtitle={t(place.kind) + ' · Atlas / main'} close={close}>
          <Info label={t('host')} value="MacBook Pro" />
          {session.messages.length ? (
            <ApplyPlace place={place} state={state} dispatch={dispatch} />
          ) : (
            <Caption>{t('noChanges')}</Caption>
          )}
        </Page>
      </Pages>
    );
  return (
    <Pages back={selected && !file ? back : close}>
      <Page
        key={selected?.name ?? 'workspace'}
        title={selected?.name ?? t('workspace')}
        subtitle={subtitle}
        back={selected && !file ? back : undefined}
        close={close}
      >
        {!selected && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 3 }}
          >
            {tabs.map((item) => (
              <Pressable
                key={item}
                accessibilityRole="tab"
                accessibilityState={{ selected: item === tab }}
                onPress={() => setTab(item)}
                style={{
                  minHeight: 44,
                  justifyContent: 'center',
                  borderRadius: 22,
                  paddingHorizontal: 14,
                  backgroundColor: item === tab ? c.tile : 'transparent',
                }}
              >
                <Text style={{ color: item === tab ? c.ink : c.muted, fontWeight: item === tab ? '600' : '400' }}>
                  {t(item)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
        {selected || tab === 'preview' ? (
          <>
            {!selected && <Landscape title={project} subtitle={preview.name} />}
            <Card>
              {!selected && project === 'Atlas' ? (
                <View style={{ padding: 22, alignItems: 'center', gap: 14 }}>
                  <Text style={{ fontWeight: '700', fontSize: 22, color: c.ink }}>Atlas</Text>
                  <Caption>登录后继续使用 Atlas</Caption>
                  <Text
                    style={{
                      backgroundColor: c.ink,
                      color: c.bg,
                      borderRadius: 22,
                      paddingVertical: 12,
                      paddingHorizontal: 40,
                    }}
                  >
                    {t('login')}
                  </Text>
                </View>
              ) : preview.route ? (
                <>
                  <Caption>{routes[preview.route].title}</Caption>
                  <Itinerary route={preview.route} />
                </>
              ) : (
                <Text selectable style={{ color: c.ink, fontSize: 16, lineHeight: 26, padding: 14 }}>
                  {preview.text}
                </Text>
              )}
            </Card>
            {selected && session.attachment && (
              <Row
                icon="close"
                label={session.attachment}
                detail={t('remove')}
                onPress={() => dispatch({ type: 'attach' })}
              />
            )}
            {selected && !session.attachment && (
              <ActionButton
                label={t('add')}
                icon="plus"
                onPress={() => {
                  dispatch({ type: 'attach', name: selected.name });
                  close();
                }}
              />
            )}
          </>
        ) : tab === 'files' ? (
          <Card>
            {docs.map((doc) => (
              <Row key={doc.name} link icon="file" label={doc.name} onPress={() => setSelected(doc)} />
            ))}
          </Card>
        ) : tab === 'changes' ? (
          <>
            <Caption>Atlas · main</Caption>
            {device.sessions.some((item) => item.decision === 'allowed') ? (
              <Card>
                <Diff />
                <Row icon="file" label={docs[0].name} link onPress={() => setSelected(docs[0])} />
              </Card>
            ) : (
              !state.atlas.places.some((p) => p.applied) && <Caption>{t('noChanges')}</Caption>
            )}
            {state.atlas.places.some((p) => p.applied) && (
              <Card>
                <Caption>+ src/login.test.ts</Caption>
                <Text selectable style={{ color: c.ink, padding: 14 }}>
                  {testChange}
                </Text>
              </Card>
            )}
          </>
        ) : tab === 'workflows' ? (
          <Workflows state={state} dispatch={dispatch} />
        ) : tab === 'terminal' ? (
          device.prefs.blockShell ? (
            <Caption>
              {t('terminal')} · {t('disabled')}
            </Caption>
          ) : (
            <>
              <Caption>Atlas · {t('demo')}</Caption>
              <Card>
                <Text selectable style={{ color: c.ink, padding: 14, lineHeight: 25 }}>
                  {command === 'pwd'
                    ? '$ pwd\n~/Projects/Atlas'
                    : command === 'ls'
                    ? '$ ls\nsrc    设计稿索引.md'
                    : '$'}
                </Text>
              </Card>
              <Row icon="terminal" label="pwd" onPress={() => setCommand('pwd')} />
              <Row icon="terminal" label="ls" onPress={() => setCommand('ls')} />
            </>
          )
        ) : (
          <>
            <Segments
              items={['notes', 'todo', 'plan', 'memory'] as const}
              value={knowledge}
              label={(key) => t(key)}
              onChange={setKnowledge}
            />
            {knowledge === 'todo' ? (
              <>
                <Card>
                  <Toggle
                    label={knowledgeText.todo}
                    disabled={!writable(state)}
                    value={!!device.todos[project]}
                    onChange={(checked) => dispatch({ type: 'todo', checked })}
                  />
                </Card>
                <ActionButton
                  icon="bot"
                  label={t('new') + ' · ' + t('draft')}
                  onPress={() => {
                    dispatch({ type: 'new', project, draft: '请帮我起草：' + knowledgeText.todo });
                    close();
                  }}
                />
              </>
            ) : knowledge !== 'notes' ? (
              <Card>
                <Text style={{ padding: 14, color: c.ink, fontSize: 16, lineHeight: 26 }}>
                  {knowledgeText[knowledge]}
                </Text>
              </Card>
            ) : (
              <>
                <Caption>
                  {project} · {t('notes')}
                  {!writable(state) && ' · ' + t(runnable(state) ? 'readOnly' : 'stopped')}
                </Caption>
                <Card>
                  <TextInput
                    editable={writable(state)}
                    multiline
                    textAlignVertical="top"
                    value={note}
                    onChangeText={(text) =>
                      dispatch({ type: 'noteDraft', text, host: state.host, index: device.selected })
                    }
                    placeholder={t('notes')}
                    accessibilityLabel={t('notes')}
                    placeholderTextColor={c.muted}
                    style={{ minHeight: 176, padding: 14, lineHeight: 24, fontSize: 16, color: c.ink }}
                  />
                </Card>
                {writable(state) && (
                  <ActionButton
                    label={t(note === savedNote && savedNote ? 'noteSaved' : 'write')}
                    icon="check"
                    disabled={note === savedNote}
                    onPress={() => dispatch({ type: 'note', text: note, host: state.host, index: device.selected })}
                  />
                )}
              </>
            )}
          </>
        )}
      </Page>
    </Pages>
  );
}

export function Itinerary({ route }: { route: keyof typeof routes }) {
  const c = usePalette();
  return (
    <View style={{ gap: 10, padding: 16 }}>
      {routes[route].fields.map(({ label: time, value: name, note }) => (
        <View key={time} style={styles.stop}>
          <Text style={{ color: c.muted, fontVariant: ['tabular-nums'] }}>{time}</Text>
          <View style={[styles.dot, { borderColor: c.muted }]} />
          <Text style={{ color: c.ink, fontWeight: '600', flex: 1 }}>{name}</Text>
          <Text style={{ color: c.muted, fontSize: 13 }}>{note}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stop: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 21 },
  dot: { width: 7, height: 7, borderRadius: 4, borderWidth: 1 },
});
