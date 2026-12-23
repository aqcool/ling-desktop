import { Fragment, useState } from 'react';
import { Text } from 'react-native';
import { testChange, validPlace, type Place } from '@/lib/atlas';
import { sessionTitle, writable, type State, type Action } from '@/lib/demo';
import { useI18n } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';
import { ActionButton, Card, Caption, Field, Info, Row, Segments, Sheet, Toggle } from './Controls';

type Props = { state: State; dispatch: (action: Action) => void; close: () => void };
const lanes = [
  {
    model: 'DeepSeek V4 Pro',
    name: '从提交入口去重',
    code: 'if (pending) return\npending = true\ntry { await send() }\nfinally { pending = false }',
    note: '同时覆盖回车和点击，需维护请求状态。',
  },
  {
    model: 'GPT-5.4',
    name: '给用户即时反馈',
    code: '<Button disabled={pending}>\n  {pending ? "提交中…" : "登录"}\n</Button>',
    note: '反馈清晰，仍要检查其他提交入口。',
  },
  {
    model: 'GPT-5.4',
    name: '入口去重，按钮同步反馈',
    code: 'if (pending) return\nsetPending(true)\ntry { await send() }\nfinally { setPending(false) }',
    note: '补充键盘回车和失败重试测试。',
  },
];
export function Comparison({ state, dispatch }: Props) {
  const { t } = useI18n();
  const { kept, fused } = state.atlas;
  const [lane, setLane] = useState<number>();
  const [confirm, setConfirm] = useState(false);
  const c = usePalette();
  const dismiss = () => {
    setLane(undefined);
    setConfirm(false);
  };
  return (
    <>
      <Caption>Atlas · 避免重复登录</Caption>
      {lanes.map(
        (item, index) =>
          (index !== 2 || fused) &&
          (kept === undefined || kept === index) && (
            <Card key={index}>
              <Row
                icon="branch"
                label={item.name}
                detail={(index === 2 ? t('combine') : index === 0 ? 'A' : 'B') + ' · ' + item.model}
                link
                onPress={() => setLane(index)}
              />
            </Card>
          )
      )}
      {kept !== undefined ? (
        <ActionButton
          icon="restore"
          label={t('restore') + ' · ' + t('archived')}
          onPress={() => dispatch({ type: 'restoreResults' })}
        />
      ) : (
        !fused && <ActionButton icon="compare" label={t('combine')} onPress={() => setConfirm(true)} />
      )}
      {(lane !== undefined || confirm) && (
        <Sheet title={lane !== undefined ? lanes[lane].name : t('combine')} close={dismiss}>
          {lane === undefined ? (
            <>
              <Info label="A + B" value="GPT-5.4" />
              <Caption>
                {t('tree')} · {t('demo')}
              </Caption>
              <ActionButton
                label={t('confirm') + ' · ' + t('combine')}
                icon="compare"
                onPress={() => {
                  dispatch({ type: 'combine' });
                  dismiss();
                }}
              />
            </>
          ) : (
            <>
              <Text
                selectable
                style={{ backgroundColor: c.secondary, color: c.ink, padding: 16, lineHeight: 22, borderRadius: 14 }}
              >
                {lanes[lane].code}
              </Text>
              <Caption>{lanes[lane].note}</Caption>
              {confirm && (
                <>
                  <Caption>{t('archive')}</Caption>
                  {lanes.map(
                    (item, i) => i !== lane && (i < 2 || fused) && <Info key={i} label={item.name} value={item.model} />
                  )}
                </>
              )}
              {kept === undefined && (
                <ActionButton
                  label={t(confirm ? 'confirm' : 'keep')}
                  icon="check"
                  onPress={() => {
                    if (!confirm) return setConfirm(true);
                    dispatch({ type: 'keep', index: lane });
                    dismiss();
                  }}
                />
              )}
            </>
          )}
        </Sheet>
      )}
    </>
  );
}

export function Board({ dispatch, close }: Props) {
  const { t } = useI18n();
  const [opened, setOpened] = useState(false);
  return (
    <>
      <Card>
        <Row icon="board" label="重复提交登录表单" detail="Atlas · #42" link onPress={() => setOpened(true)} />
      </Card>
      {opened && (
        <Sheet title={t('issue') + ' · #42'} close={() => setOpened(false)}>
          <Caption>网络较慢时，连续两次点击登录会发出两次请求。期望首次提交后锁定按钮。</Caption>
          <ActionButton
            icon="plus"
            label={t('new') + ' · ' + t('draft')}
            onPress={() => {
              dispatch({
                type: 'new',
                project: 'Atlas',
                draft: '检查 Atlas #42，修复网络较慢时登录表单重复提交的问题。',
              });
              close();
            }}
          />
        </Sheet>
      )}
    </>
  );
}
const workers = [
  {
    name: '交互审查',
    task: '核对键盘和连点行为',
    result: '键盘回车也会触发提交。建议让鼠标点击与回车走同一个提交入口。',
    time: '42 s',
  },
  {
    name: '回归测试',
    task: '检查请求失败后的恢复',
    result: '请求失败后应恢复按钮状态。补充失败后重试与网络超时两个用例。',
    time: '76 s',
  },
];
export const conclusion = '提交入口需要去重，失败时还要支持重试。';
export function Team({ state, dispatch, peek }: Omit<Props, 'close'> & { peek: (target: number) => void }) {
  const { t } = useI18n();
  const [worker, setWorker] = useState<(typeof workers)[number]>();
  return (
    <>
      <Caption>Atlas · Lead · 2 / 2</Caption>
      <Card>
        {workers.map((item) => (
          <Fragment key={item.name}>
            <Row
              label={item.name}
              detail={item.task}
              value={item.time}
              icon="check"
              checked={item === worker}
              onPress={() => setWorker(worker === item ? undefined : item)}
            />
            {worker === item && <Caption>{item.result}</Caption>}
          </Fragment>
        ))}
      </Card>
      {state.mac.sessions.some((item) => item.delegated) && <Caption>Lead · {t('sessions')}</Caption>}
      {state.mac.sessions.map(
        (item, index) =>
          item.delegated && (
            <Card key={index}>
              <Row
                label={sessionTitle(item, t('new'))}
                icon="chat"
                link
                detail={item.archived ? t('restore') : undefined}
                onPress={() => {
                  if (item.archived) dispatch({ type: 'restore', index });
                  peek(index);
                }}
              />
            </Card>
          )
      )}
      {state.atlas.published ? (
        <Caption>{conclusion}</Caption>
      ) : (
        <ActionButton icon="file" label={t('write') + ' · Lead'} onPress={() => dispatch({ type: 'publish' })} />
      )}
    </>
  );
}

export function ApplyPlace({ state, dispatch, place }: Omit<Props, 'close'> & { place: Place }) {
  const [confirm, setConfirm] = useState(false);
  const { t } = useI18n();
  const c = usePalette();
  return (
    <>
      <Caption>src/login.test.ts</Caption>
      <Text
        selectable
        style={{ padding: 14, color: c.ink, lineHeight: 22, backgroundColor: c.secondary, borderRadius: 16 }}
      >
        {testChange}
      </Text>
      {place.applied ? (
        <Info label="Atlas / main" value={t('completed')} />
      ) : (
        <ActionButton
          icon="branch"
          disabled={!writable(state)}
          label={writable(state) ? t('apply') + ' · Atlas / main' : t('readOnly')}
          onPress={() => setConfirm(true)}
        />
      )}
      {confirm && (
        <Sheet title={t('apply')} close={() => setConfirm(false)}>
          <Info label={place.name} value="Atlas / main" />
          <Caption>+ src/login.test.ts</Caption>
          <ActionButton
            icon="check"
            disabled={!writable(state)}
            label={t('confirm')}
            onPress={() => {
              dispatch({ type: 'applyPlace', name: place.name });
              setConfirm(false);
            }}
          />
        </Sheet>
      )}
    </>
  );
}
export function Environments({ state, dispatch, close }: Props) {
  const { t } = useI18n();
  const [selected, select] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [kind, setKind] = useState<Place['kind']>('tree');
  const [network, setNetwork] = useState(false);
  const [name, setName] = useState('login-review');
  const { places } = state.atlas;
  const active = places.find((item) => item.name === selected);
  const dismiss = () => {
    select(undefined);
    setCreating(false);
  };
  const thread = active?.thread;
  return (
    <>
      <Caption>Atlas · main</Caption>
      {places.map((place) => (
        <Card key={place.name}>
          <Row
            icon={place.kind === 'tree' ? 'branch' : 'shield'}
            label={place.name}
            detail={
              t(place.kind) + ' · ' + t(place.applied ? 'completed' : place.thread === undefined ? 'draft' : 'sessions')
            }
            link
            onPress={() => select(place.name)}
          />
        </Card>
      ))}
      <ActionButton
        label={t('create')}
        icon="plus"
        onPress={() => {
          setName(places.length ? '' : 'login-review');
          setNetwork(false);
          setCreating(true);
        }}
      />
      {creating && (
        <Sheet title={t('environment')} close={dismiss}>
          <Segments items={['tree', 'isolated'] as const} label={t} value={kind} onChange={setKind} />
          <Field label={t('name')} value={name} onChange={setName} />
          <Info label={t('branch')} value="Atlas / main" />
          {kind === 'isolated' && (
            <>
              <Toggle label="registry.npmjs.org" value={network} onChange={setNetwork} />
              <Info label={t('model')} value="GPT-5.4" />
            </>
          )}
          <ActionButton
            icon="plus"
            label={t('create') + ' · ' + t('demo')}
            disabled={!validPlace(places, name.trim())}
            onPress={() => {
              dispatch({ type: 'place', place: { kind, network, name: name.trim() } });
              setCreating(false);
              select(name.trim());
            }}
          />
        </Sheet>
      )}
      {active && (
        <Sheet title={active.name} close={dismiss}>
          <Info label={t(active.kind)} value="Atlas / main" />
          {active.kind === 'isolated' && (
            <Info label="registry.npmjs.org" value={t(active.network ? 'enabled' : 'disabled')} />
          )}
          {thread === undefined ? (
            <>
              <ActionButton
                icon="plus"
                label={t('new') + ' · ' + t('draft')}
                onPress={() => {
                  dispatch({ type: 'draftPlace', name: active.name });
                  close();
                }}
              />
              <Row
                icon="trash"
                label={t('remove')}
                onPress={() => {
                  dispatch({ type: 'forgetPlace', name: active.name });
                  dismiss();
                }}
              />
            </>
          ) : (
            <>
              {!!state.mac.sessions[thread].messages.length && (
                <ApplyPlace state={state} dispatch={dispatch} place={active} />
              )}
              <Row
                icon="chat"
                label={sessionTitle(state.mac.sessions[thread], t('new'))}
                link
                onPress={() => {
                  if (state.mac.sessions[thread].archived) dispatch({ type: 'restore', index: thread });
                  dispatch({ type: 'open', host: 'mac', index: thread });
                  close();
                }}
              />
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
