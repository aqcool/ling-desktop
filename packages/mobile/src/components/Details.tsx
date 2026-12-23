import { useState } from 'react';
import { Text, View } from 'react-native';
import { current, hasDestination, sessionTitle, messageCount, type State, type Action } from '@/lib/demo';
import { useI18n } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';
import { ActionButton, Card, Caption, Info, Page, Pages, Row } from './Controls';
import { Landscape } from './Settings';
import { Icon } from './Icon';

export function Details({
  state,
  dispatch,
  close,
}: {
  state: State;
  dispatch: (action: Action) => void;
  close: () => void;
}) {
  const [moving, setMoving] = useState(false);
  const { t } = useI18n();
  const c = usePalette();
  const { host } = state;
  const item = current(state);
  const device = state[host];
  const choice = item.choice ?? device;
  const title = sessionTitle(item, t('new'));
  const destination = host === 'phone' ? 'mac' : 'phone';
  const names = { phone: t('phone'), mac: 'MacBook Pro' };
  const steps = item.example
    ? {
        scan: ['定位设计稿文件夹', '确认版本号', '核对文件名'],
        code: ['检查登录逻辑', '修改登录按钮'],
        phone: ['规划路线', '生成行程'],
        mac: ['梳理主题', '拟定选题'],
        lead: ['交互审查', '回归测试'],
      }[item.example]
    : [];
  const done = steps.length - Number(item.example === 'scan' || item.decision === 'pending');
  const status =
    item.example === 'scan'
      ? t(item.paused ? 'paused' : 'running')
      : item.decision
      ? t(item.decision)
      : item.messages.length && !item.replies?.[item.messages.length - 1] && !item.place
      ? t('sent')
      : t(item.example || item.messages.length ? 'completed' : 'draft');
  const cancel = () => {
    if (state.offline) dispatch({ type: 'reconnect' });
    setMoving(false);
  };
  const transferable = hasDestination(state);
  return (
    <Pages back={moving ? cancel : close}>
      {moving ? (
        <Page
          key="move"
          title={t('move')}
          subtitle={t('demo')}
          close={() => {
            cancel();
            close();
          }}
          back={cancel}
        >
          <Landscape title={title} subtitle={item.project} />
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', padding: 16 }}>
              {([host, destination] as const).map((id, i) => (
                <View key={id} style={{ flex: 1, alignItems: 'center', gap: 8 }}>
                  <Icon name={state.offline && i === 1 ? 'disconnect' : id} size={26} />
                  <Text style={{ fontWeight: '600', textAlign: 'center', color: c.ink }}>{names[id]}</Text>
                  <Text style={{ textAlign: 'center', fontSize: 13, color: c.muted }}>
                    {i === 0 ? choice.model : state.offline ? t('offline') : state[id].model}
                  </Text>
                </View>
              ))}
              <View style={{ position: 'absolute' }}>
                <Icon name="next" color={c.muted} />
              </View>
            </View>
          </Card>
          {!state.offline && (
            <Card>
              <Info label={t('project')} value={item.project} />
              {item.project === '溪山周刊' && <Info label={t('branch')} value="main" />}
              <Info label={t('agent')} value={t(state[destination].agent)} />
              <Info label={t('messages')} value={String(messageCount(item))} />
            </Card>
          )}
          <Caption>{state.app.engine ? t('transfer') : t('engine') + ' · ' + t('stopped')}</Caption>
          {state.offline ? (
            <ActionButton label={t('reconnect')} icon="reconnect" onPress={() => dispatch({ type: 'reconnect' })} />
          ) : (
            <>
              <ActionButton
                label={t('move') + ' · ' + names[destination]}
                icon="move"
                disabled={!transferable || !state.app.engine}
                onPress={() => {
                  dispatch({ type: 'move', host, index: device.selected });
                  close();
                }}
              />
              <Row icon="disconnect" label={t('disconnect')} onPress={() => dispatch({ type: 'disconnect' })} />
            </>
          )}
        </Page>
      ) : (
        <Page
          key="status"
          title={t('status')}
          subtitle={names[host] + ' · ' + item.project + ' · ' + t('demo')}
          close={close}
        >
          <Landscape title={title} subtitle={status} />
          {!!steps.length && (
            <>
              <Caption>
                {t('steps')} · {done} / {steps.length}
              </Caption>
              <Card>
                {steps.map((step, index) => (
                  <Info
                    key={step}
                    label={step}
                    value={
                      index >= done ? status : t(index === 1 && item.decision === 'denied' ? 'denied' : 'completed')
                    }
                  />
                ))}
              </Card>
            </>
          )}
          <Card>
            <Info label={t('model')} value={choice.model} />
            <Info label={t('agent')} value={t(choice.agent)} />
            <Info label={t('effort')} value={t(choice.effort)} />
            <Info
              label="MCP"
              value={
                item.place
                  ? '0'
                  : String([device.prefs.projectFiles, device.prefs.docs, device.prefs.serverOn].filter(Boolean).length)
              }
            />
            <Info label={t('permissions')} value={t(device.prefs.readOnly ? 'readOnly' : 'ask')} />
          </Card>
          <Card>
            <Info label={t('messages')} value={String(messageCount(item))} />
            {item.example && (
              <>
                <Info label={t('context')} value="12%" />
                <Info label={t('usage')} value="1,420 Token" />
              </>
            )}
          </Card>
          {transferable && (
            <Card>
              <Row link icon="move" label={t('move')} detail={names[destination]} onPress={() => setMoving(true)} />
            </Card>
          )}
        </Page>
      )}
    </Pages>
  );
}
