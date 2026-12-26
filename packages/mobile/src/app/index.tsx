import { useLocalSearchParams } from 'expo-router';
import { LiveHosts } from '@/components/LiveHosts';
import { Conversation, Composer } from '@/components/Conversation';
import { useReducer, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, Text, type TextInputInstance, useColorScheme } from 'react-native';
import { Row, Sheet } from '@/components/Controls';
import { palettes } from '@/lib/theme';
import { Icon } from '@/components/Icon';
import { Team } from '@/components/Atlas';
import { Transcript } from '@/components/Transcript';
import { Details } from '@/components/Details';
import { Sessions, type Origin } from '@/components/Sessions';
import { ModelSheet, type Appearance } from '@/components/Settings';
import { Workspace } from '@/components/Workspace';
import {
  availableModels,
  writable,
  runnable,
  current,
  sessionTitle,
  initial,
  update,
  type Action,
  hasDraft,
  documents,
} from '@/lib/demo';
import { useI18n } from '@/lib/i18n';

type Source = Origin | (Pick<Origin, 'host' | 'index' | 'target'> & { section: 'team' });
type Panel = 'team' | 'sessions' | 'files' | 'status' | 'model' | 'add' | 'pick' | 'intro' | 'voice';

export default function Home() {
  if (Platform.OS === 'web') return <Demo />;
  return <LiveHosts />;
}

function Demo() {
  const [state, dispatch] = useReducer(update, initial);
  const [origin, setOrigin] = useState<Source>();
  const [positions] = useState(() => new Map<string, { offset: number; count: number }>());
  const { intro } = useLocalSearchParams<{ intro?: string }>();
  const [panel, setPanel] = useState<Panel | undefined>(intro === '1' ? 'intro' : undefined);
  const [preference, setPreference] = useState<Appearance>('system');
  const [file, setFile] = useState<string>();
  const system = useColorScheme();
  const scheme = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
  const c = palettes[scheme];
  const { t, code } = useI18n();
  const { host } = state;
  const device = state[host];
  const session = current(state);
  const p = device.prefs;
  const { app } = state;
  const input = useRef<TextInputInstance>(null);
  const canSend = runnable(state) && (!session.place || writable(state)) && hasDraft(session);
  const english = app.language === 'English' || (app.language === 'auto' && !code.startsWith('zh'));
  const voiceSample =
    session.project === '个人'
      ? english
        ? 'Show my packing checklist.'
        : '帮我整理行前清单。'
      : session.project === 'Atlas'
      ? english
        ? 'Review these code changes.'
        : '检查这次代码变更。'
      : english
      ? 'Summarize the project notes.'
      : '整理项目笔记。';
  const place = state.atlas.places.find((item) => item.name === session.place);
  const inserts = session.place
    ? [p.snippet]
    : [
        p.summary && '/summary',
        p.translate && '/translate',
        p.organize && '整理笔记',
        p.review && '审查代码',
        p.weekly && '整理周报',
        p.runtime && '整理项目摘要',
        p.installed.clip === 'enabled' && '摘录以下文字',
        p.snippet,
        p.template,
      ].filter((text): text is string => typeof text === 'string' && !!text);

  const choice = session.choice ?? device;
  const name = host === 'phone' ? t('phone') : 'MacBook Pro';
  const open = (next?: Panel) => {
    Keyboard.dismiss();
    setPanel(next);
  };
  const choose = (action: Action) => {
    dispatch(action);
    open();
    if (action.type === 'draft' || action.type === 'attach') requestAnimationFrame(() => input.current?.focus());
  };
  const inspecting = origin?.host === host && origin?.target === device.selected;
  const peek = (source: Source) => {
    setOrigin(source);
    dispatch({ type: 'open', host: source.host, index: source.target });
    open();
  };
  const showSessions = () => {
    if (origin && inspecting) dispatch({ type: 'open', host, index: origin.index });
    else setOrigin(undefined);
    open(inspecting && origin?.section === 'team' ? 'team' : 'sessions');
  };
  const close = () => {
    if (panel === 'sessions' || panel === 'team') setOrigin(undefined);
    setFile(undefined);
    open();
  };
  const workspace = (name?: string) => {
    setFile(name);
    open('files');
  };

  return (
    <Conversation
      preference={preference}
      opaque={app.opaque}
      quiet={app.quiet}
      host={host}
      title={sessionTitle(session, t('new'))}
      subtitle={name + ' · ' + (session.place ?? session.project) + ' · ' + t('demo')}
      inspecting={inspecting}
      pending={device.sessions.some((item) => item.decision === 'pending')}
      sessions={showSessions}
      details={() => open('status')}
      workspace={() => workspace()}
      composer={
        <Composer
          key={host + device.selected}
          input={input}
          enter={app.enter}
          draft={session.draft}
          edit={(text) => dispatch({ type: 'draft', text, host, index: device.selected })}
          placeholder={
            session.place && !writable(state)
              ? t('readOnly')
              : session.example === 'scan'
              ? t('queue')
              : runnable(state)
              ? t('message')
              : t('engine') + ' · ' + t('stopped')
          }
          model={(choice.agent !== 'general' ? t(choice.agent) + ' · ' : '') + choice.model}
          pick={place?.kind === 'isolated' ? undefined : () => open('model')}
          add={() => open('add')}
          voice={() => open('voice')}
          canSend={canSend}
          send={() => dispatch({ type: 'send' })}
        >
          {!runnable(state) && (
            <Text style={{ color: c.muted, paddingHorizontal: 12, paddingVertical: 5 }}>
              {t('engine')} · {t('stopped')}
            </Text>
          )}
          {session.attachment && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('remove') + ' · ' + session.attachment}
              onPress={() => dispatch({ type: 'attach' })}
              style={[
                { flexDirection: 'row', alignItems: 'center', gap: 6 },
                { paddingHorizontal: 14, minHeight: 44 },
              ]}
            >
              <Icon name="file" />
              <Text numberOfLines={1} style={{ color: c.ink, flexShrink: 1 }}>
                {session.attachment}
              </Text>
              <Icon name="close" size={16} />
            </Pressable>
          )}
        </Composer>
      }
      panels={
        <>
          {panel === 'team' && (
            <Sheet title="Atlas · Lead" close={close}>
              <Team
                state={state}
                dispatch={dispatch}
                peek={(target) => peek({ host, index: device.selected, target, section: 'team' })}
              />
            </Sheet>
          )}
          {(panel === 'sessions' || panel === 'intro') && (
            <Sessions
              intro={panel === 'intro'}
              origin={origin?.section === 'team' ? undefined : origin}
              peek={peek}
              state={state}
              dispatch={dispatch}
              close={close}
              preference={preference}
              setPreference={setPreference}
            />
          )}
          {panel === 'status' && <Details state={state} dispatch={dispatch} close={close} />}
          {panel === 'files' && <Workspace state={state} dispatch={dispatch} close={close} file={file} />}
          {panel === 'model' && (
            <ModelSheet
              title={t('model')}
              value={choice}
              models={availableModels(device)}
              reset={session.choice ? () => choose({ type: 'choice' }) : undefined}
              onSave={(choice) => choose({ type: 'choice', choice })}
              close={close}
            />
          )}
          {panel === 'voice' && (
            <Sheet title={t('voiceInput') + ' · ' + t('demo')} close={close}>
              <Text style={{ color: c.ink, fontSize: 17, lineHeight: 26, padding: 14 }}>{voiceSample}</Text>
              <Row
                icon="plus"
                label={t('add')}
                onPress={() => choose({ type: 'draft', text: [session.draft, voiceSample].filter(Boolean).join(' ') })}
              />
            </Sheet>
          )}
          {(panel === 'add' || panel === 'pick') && (
            <Sheet
              title={panel === 'pick' ? session.project + ' · ' + t('files') : t('add')}
              close={panel === 'pick' ? () => open('add') : close}
            >
              {panel === 'pick' ? (
                documents(state).map((doc) => (
                  <Row
                    key={doc.name}
                    label={doc.name}
                    icon="file"
                    onPress={() => choose({ type: 'attach', name: doc.name })}
                  />
                ))
              ) : (
                <>
                  {inserts.map((command, index) => (
                    <Row
                      key={index}
                      label={command === p.template ? t('templates') : command === p.snippet ? t('snippets') : command}
                      detail={command === p.template || command === p.snippet ? command : undefined}
                      icon="sparkles"
                      onPress={() =>
                        choose({ type: 'draft', text: command + ' ' + session.draft, host, index: device.selected })
                      }
                    />
                  ))}
                  {!session.attachment && !session.place && (
                    <Row icon="folder" label={t('files')} detail={session.project} link onPress={() => open('pick')} />
                  )}
                </>
              )}
            </Sheet>
          )}
        </>
      }
    >
      <Transcript
        key={host + device.selected}
        state={state}
        dispatch={dispatch}
        positions={positions}
        team={() => open('team')}
        status={() => open('status')}
        files={workspace}
      />
    </Conversation>
  );
}
