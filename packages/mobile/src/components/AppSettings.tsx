import { useState } from 'react';
import { Text } from 'react-native';
import { rates, sizes } from '@/lib/preferences';
import { useI18n, type Label } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';
import { ActionButton, Card, Caption, Info, Row, Segments, Sheet, Toggle } from './Controls';
import type { AppSetting, SettingsProps } from './Settings';

export function AppSettings({
  page,
  state,
  dispatch,
  preference,
  setPreference,
}: SettingsProps & { page: AppSetting }) {
  const { app } = state;
  const { t } = useI18n();
  const c = usePalette();
  const [dialog, setDialog] = useState<'stop' | 'logs' | 'previewCache'>();
  const patch = (value: Partial<typeof app>) => dispatch({ type: 'app', patch: value });
  const toggle = (
    key:
      | 'sync'
      | 'autoStart'
      | 'recents'
      | 'opaque'
      | 'quiet'
      | 'enter'
      | 'compact'
      | 'alerts'
      | 'ask'
      | 'done'
      | 'errors'
      | 'hide'
      | 'activity'
      | 'read'
      | 'biometrics',
    label: Label,
    disabled = false
  ) => (
    <Toggle label={t(label)} disabled={disabled} value={app[key]} onChange={(enabled) => patch({ [key]: enabled })} />
  );
  const close = () => setDialog(undefined);
  const dialogView = dialog && (
    <Sheet title={t(dialog)} close={close}>
      {dialog === 'logs' ? (
        <>
          <Caption>
            {t('engine')} · {t('demo')}
          </Caption>
          <Card>
            <Text selectable style={{ color: c.ink, padding: 14, fontVariant: ['tabular-nums'], lineHeight: 24 }}>
              {[
                '09:40:11   OpenCode 2.6.6 · Node.js 24',
                '09:40:12   SQLite · ' + t('connected'),
                '09:40:12   ' + t('filesTool') + ' · ' + t('connected'),
                '09:40:13   ' + t('sessions') + ' · ' + t('running'),
                '09:41:00   ' + t('engine') + ' · ' + t(app.engine ? 'running' : 'stopped'),
              ].join('\n')}
            </Text>
          </Card>
        </>
      ) : (
        <>
          <Caption>{dialog === 'stop' ? t('stopInfo') : t('previewCache') + ' · ' + app.cache + ' MB'}</Caption>
          <ActionButton
            icon={dialog === 'stop' ? 'power' : 'trash'}
            label={t('confirm')}
            onPress={() => {
              patch(dialog === 'stop' ? { engine: false } : { cache: 0 });
              close();
            }}
          />
          <Row label={t('cancel')} onPress={close} />
        </>
      )}
    </Sheet>
  );
  switch (page) {
    case 'account':
      return (
        <>
          <Card>
            <Info label="Ling" value={t(app.signedIn ? 'connected' : 'local')} />
          </Card>
          <ActionButton
            icon="user"
            label={t(app.signedIn ? 'logout' : 'login') + ' · ' + t('demo')}
            onPress={() => patch({ signedIn: !app.signedIn })}
          />
          <Card>{toggle('sync', 'sync', !app.signedIn)}</Card>
          <Caption>{t('demoInfo')}</Caption>
        </>
      );
    case 'engine':
      return (
        <>
          <Card>
            <Info label="OpenCode 2.6.6" value={t(app.engine ? 'running' : 'stopped')} />
            <Info label="Node.js 24" value={t('demo')} />
          </Card>
          <ActionButton
            icon="power"
            label={t(app.engine ? 'stop' : 'start')}
            onPress={() => (app.engine ? setDialog('stop') : patch({ engine: true }))}
          />
          <Card>
            {toggle('autoStart', 'autoStart')}
            {toggle('recents', 'taskProgress')}
          </Card>
          <Card>
            <Row icon="list" label={t('logs')} link onPress={() => setDialog('logs')} />
          </Card>
          {dialogView}
        </>
      );
    case 'display':
    case 'chatInput':
      return (
        <ReadingSettings
          page={page}
          app={app}
          preference={preference}
          setPreference={setPreference}
          patch={patch}
          preview="沿着白堤往西走，到平湖秋月看日落。"
        />
      );
    case 'notifications':
      return (
        <>
          <Card>{toggle('alerts', 'notifications')}</Card>
          <Caption>{t('messages')}</Caption>
          <Card>
            {toggle('ask', 'pending', !app.alerts)}
            {toggle('done', 'completed', !app.alerts)}
            {toggle('errors', 'errors', !app.alerts)}
            {toggle('hide', 'hide', !app.alerts)}
          </Card>
          <Caption>{t('taskProgress')}</Caption>
          <Card>{toggle('activity', 'activity', !app.alerts)}</Card>
          <Caption>{t('demoInfo')}</Caption>
        </>
      );
    case 'voice':
      return (
        <>
          <Caption>
            {t('voiceInput')} · {t('language')}
          </Caption>
          <Segments
            items={['auto', '中文', 'English'] as const}
            value={app.language}
            label={(key) => (key === 'auto' ? t(key) : key)}
            onChange={(language) => patch({ language })}
          />
          <Card>{toggle('read', 'read')}</Card>
          <Segments items={rates} label={(rate) => rate} value={app.rate} onChange={(rate) => patch({ rate })} />
          <Caption>{t('demoInfo')}</Caption>
        </>
      );
    case 'privacy':
      return (
        <>
          <Card>{toggle('biometrics', 'biometrics')}</Card>
          <Card>
            {app.cache ? (
              <Row
                icon="database"
                link
                label={t('previewCache')}
                detail={app.cache + ' MB'}
                onPress={() => setDialog('previewCache')}
              />
            ) : (
              <Info label={t('previewCache')} value="0 MB" />
            )}
          </Card>
          <Caption>{t('demoInfo')}</Caption>
          {dialogView}
        </>
      );
    case 'about':
      return (
        <>
          <Text style={{ textAlign: 'center', fontWeight: '700', fontSize: 36, color: c.ink, marginVertical: 28 }}>
            Ling
          </Text>
          <Card>
            <Info label={t('version')} value="Mobile · 06" />
            <Info label="Expo" value="SDK 58" />
            <Info label="React Native" value="0.88" />
          </Card>
          <Caption>{t('demoInfo')}</Caption>
        </>
      );
  }
}

export type ReadingPreferences = Pick<SettingsProps['state']['app'], 'size' | 'opaque' | 'quiet' | 'enter' | 'compact'>;
export function ReadingSettings({
  page,
  app,
  preference,
  setPreference,
  patch,
  preview,
  lineHeight = 1.65,
}: Pick<SettingsProps, 'preference' | 'setPreference'> & {
  page: 'display' | 'chatInput';
  app: ReadingPreferences;
  patch: (change: Partial<ReadingPreferences>) => void;
  preview: string;
  lineHeight?: number;
}) {
  const { t } = useI18n();
  const c = usePalette();
  const toggle = (key: Exclude<keyof ReadingPreferences, 'size'>) => (
    <Toggle label={t(key)} value={app[key]} onChange={(enabled) => patch({ [key]: enabled })} />
  );
  switch (page) {
    case 'display':
      return (
        <>
          <Card>
            <Text
              style={{ fontSize: sizes[app.size], color: c.ink, lineHeight: sizes[app.size] * lineHeight, padding: 16 }}
            >
              {preview}
            </Text>
          </Card>
          <Caption>{t('appearance')}</Caption>
          <Segments
            items={['system', 'light', 'dark'] as const}
            value={preference}
            label={t}
            onChange={setPreference}
          />
          <Caption>{t('size')}</Caption>
          <Segments
            items={['small', 'normal', 'large'] as const}
            value={app.size}
            label={(key) => sizes[key] + ' pt'}
            onChange={(size) => patch({ size })}
          />
          <Caption>Liquid Glass</Caption>
          <Card>
            {toggle('opaque')}
            {toggle('quiet')}
          </Card>
        </>
      );
    case 'chatInput':
      return (
        <Card>
          {toggle('enter')}
          {toggle('compact')}
        </Card>
      );
  }
}
