import { useState } from 'react';
import { agents, efforts, models, availableModels, type Choice } from '@/lib/demo';
import { extensions, type Extension } from '@/lib/preferences';
import { useI18n } from '@/lib/i18n';
import { ActionButton, Card, Caption, Field, Info, Row, Segments, Sheet, Toggle } from './Controls';
import type { HostSetting, SettingsProps } from './Settings';

type Dialog = 'providers' | 'remove' | 'addService' | 'commands' | 'snippets' | 'templates' | Extension;
const version = { routes: '1.2.0', charts: '1.1.0', clip: '1.0.0' };
export function HostSettings({ page, state, dispatch }: SettingsProps & { page: HostSetting }) {
  const { host } = state;
  const device = state[host];
  const p = device.prefs;
  const { t } = useI18n();
  const [dialog, show] = useState<Dialog>();
  const [name, setName] = useState('Local');
  const [model, setModel] = useState('Local Chat');
  const [verified, setVerified] = useState(false);
  const [draft, setDraft] = useState(p.preference);
  const [removing, setRemoving] = useState(false);
  const close = () => {
    show(undefined);
    setRemoving(false);
  };
  const patch = (patch: Partial<typeof p>) => dispatch({ type: 'prefs', host, patch });
  const defaults = (choice: Partial<Choice>) =>
    dispatch({
      type: 'defaults',
      choice: { model: device.model, agent: device.agent, effort: device.effort, ...choice },
    });
  const toggle = (
    key:
      | 'routing'
      | 'budget'
      | 'organize'
      | 'review'
      | 'weekly'
      | 'summary'
      | 'translate'
      | 'projectFiles'
      | 'docs'
      | 'serverOn'
      | 'runtime'
      | 'web'
      | 'github'
      | 'calendar',
    label: string
  ) => <Toggle label={label} value={p[key]} onChange={(enabled) => patch({ [key]: enabled })} />;
  const extensionRow = (key: Extension) => (
    <Row
      key={key}
      icon={key === 'routes' ? 'route' : key === 'charts' ? 'usage' : 'notebook'}
      label={t(key)}
      detail={t(
        p.installed[key] === 'enabled' ? 'enabled' : p.installed[key] === 'disabled' ? 'disabled' : 'permissions'
      )}
      link
      onPress={() => show(key)}
    />
  );
  const extension = (key: Extension) => {
    const installed = p.installed[key] !== 'absent';
    const set = (status: (typeof p.installed)[Extension]) => patch({ installed: { ...p.installed, [key]: status } });
    return (
      <Sheet title={t(key)} close={close}>
        <Caption>
          {t('demo')} · v{version[key]}
        </Caption>
        <Card>
          <Info label={t('readOnly')} value={t('messages') + ' · ' + t(key)} />
          <Info label={t('deny')} value={t('files') + ' · API Key · ' + t('terminal')} />
        </Card>
        {installed ? (
          <>
            <Toggle
              label={t('enabled')}
              value={p.installed[key] === 'enabled'}
              onChange={(enabled) => set(enabled ? 'enabled' : 'disabled')}
            />
            {!device.smart && key !== 'clip' && (
              <Caption>
                {t('smart')} · {t('disabled')}
              </Caption>
            )}
            {removing ? (
              <ActionButton
                label={t('confirm') + ' · ' + t('remove')}
                icon="trash"
                onPress={() => {
                  set('absent');
                  close();
                }}
              />
            ) : (
              <Row icon="trash" label={t('remove')} onPress={() => setRemoving(true)} />
            )}
          </>
        ) : (
          <ActionButton
            label={t('install') + ' · ' + t('demo')}
            icon="check"
            onPress={() => {
              set('enabled');
              close();
            }}
          />
        )}
      </Sheet>
    );
  };
  const editor = (key: 'snippets' | 'templates') => (
    <Sheet title={t(key)} close={close}>
      <Field label={t(key === 'snippets' ? 'snippets' : 'review')} value={draft} onChange={setDraft} multiline />
      <ActionButton
        label={t('write')}
        icon="check"
        disabled={!draft.trim()}
        onPress={() => {
          patch(key === 'snippets' ? { snippet: draft.trim() } : { template: draft.trim() });
          close();
        }}
      />
    </Sheet>
  );
  switch (page) {
    case 'providers':
      return (
        <>
          <Caption>
            {t('new')} · {t('defaultModel')}
          </Caption>
          <Card>
            {availableModels(device).map((value, i) => (
              <Row
                key={value}
                checked={device.model === value}
                label={value}
                detail={i === models.length ? device.provider?.name : i === 2 ? 'OpenAI' : 'DeepSeek'}
                icon="sparkles"
                onPress={() => defaults({ model: value })}
              />
            ))}
          </Card>
          <Card>
            {device.provider ? (
              <Row
                link
                icon="server"
                label={device.provider.name}
                detail={device.provider.model}
                onPress={() => show('remove')}
              />
            ) : (
              <Row
                link
                icon="plus"
                label={t('addModel')}
                detail="OpenAI"
                onPress={() => {
                  setVerified(false);
                  show('providers');
                }}
              />
            )}
          </Card>
          <Caption>{t('effort')}</Caption>
          <Segments items={efforts} value={device.effort} label={t} onChange={(effort) => defaults({ effort })} />
          <Card>
            {toggle('routing', t('routing'))}
            {toggle('budget', t('budget'))}
          </Card>
          {dialog === 'providers' && (
            <Sheet title={t('addModel')} close={close}>
              <Caption>{t('demoInfo')}</Caption>
              <Field
                label={t('name')}
                value={name}
                onChange={(text) => {
                  setName(text);
                  setVerified(false);
                }}
              />
              <Field
                label={t('modelName')}
                value={model}
                onChange={(text) => {
                  setModel(text);
                  setVerified(false);
                }}
              />
              {models.includes(model.trim()) && (
                <Caption>
                  {t('installed')} · {model.trim()}
                </Caption>
              )}
              <Row
                icon={verified ? 'check' : 'shield'}
                label={'API Key · ' + t('demo')}
                detail={t(verified ? 'connected' : 'testConnection')}
                onPress={() => setVerified(!!name.trim() && !!model.trim())}
              />
              <ActionButton
                icon="plus"
                label={t('addModel') + ' · ' + t('defaults')}
                disabled={!name.trim() || !model.trim() || models.includes(model.trim())}
                onPress={() => {
                  dispatch({ type: 'provider', host, provider: { name: name.trim(), model: model.trim() } });
                  close();
                }}
              />
            </Sheet>
          )}
          {dialog === 'remove' && device.provider && (
            <Sheet title={device.provider.name} close={close}>
              <Info label={t('model')} value={device.provider.model} />
              <Caption>
                {t('defaults')} →{' '}
                {device.model === device.provider.model ? (host === 'phone' ? models[0] : models[2]) : device.model}
              </Caption>
              <ActionButton
                icon="trash"
                label={t('confirm') + ' · ' + t('remove')}
                onPress={() => {
                  dispatch({ type: 'provider', host });
                  close();
                }}
              />
            </Sheet>
          )}
        </>
      );
    case 'agent':
      return (
        <>
          <Caption>
            {t('new')} · {t('defaults')}
          </Caption>
          <Card>
            {agents.map((agent) => (
              <Row
                icon={agent === 'general' ? 'sparkles' : agent === 'plan' ? 'list' : 'terminal'}
                key={agent}
                label={t(agent)}
                checked={device.agent === agent}
                onPress={() => defaults({ agent })}
              />
            ))}
          </Card>
          <Field label={t('preferences')} value={draft} onChange={setDraft} multiline />
          <ActionButton
            disabled={p.preference === draft.trim()}
            icon="check"
            label={t('write')}
            onPress={() => patch({ preference: draft.trim() })}
          />
        </>
      );
    case 'extensions': {
      const installed = extensions.filter((key) => p.installed[key] !== 'absent');
      const gallery = extensions.filter((key) => p.installed[key] === 'absent');
      return (
        <>
          <Card>
            <Toggle
              label={t('smart')}
              value={device.smart}
              onChange={(enabled) => dispatch({ type: 'smart', enabled })}
            />
          </Card>
          {!!installed.length && (
            <>
              <Caption>{t('installed')}</Caption>
              <Card>{installed.map(extensionRow)}</Card>
            </>
          )}
          {!!gallery.length && (
            <>
              <Caption>{t('gallery')}</Caption>
              <Card>{gallery.map(extensionRow)}</Card>
            </>
          )}
          {(dialog === 'routes' || dialog === 'charts' || dialog === 'clip') && extension(dialog)}
        </>
      );
    }
    case 'skills':
      return (
        <>
          <Card>
            {toggle('organize', t('notes'))}
            {toggle('review', t('review'))}
            {toggle('weekly', t('weekly'))}
          </Card>
          <Caption>{t('add')}</Caption>
          <Card>
            <Row link icon="command" label={t('commands')} onPress={() => show('commands')} />
            <Row
              link
              icon="notebook"
              label={t('snippets')}
              detail={p.snippet}
              onPress={() => {
                setDraft(p.snippet);
                show('snippets');
              }}
            />
            <Row
              link
              icon="rename"
              label={t('templates')}
              detail={p.template}
              onPress={() => {
                setDraft(p.template);
                show('templates');
              }}
            />
          </Card>
          {dialog === 'commands' && (
            <Sheet title={t('commands')} close={close}>
              {toggle('summary', '/summary')}
              {toggle('translate', '/translate')}
            </Sheet>
          )}
          {(dialog === 'snippets' || dialog === 'templates') && editor(dialog)}
        </>
      );
    case 'mcp':
      return (
        <>
          <Card>
            {toggle('projectFiles', t('filesTool'))}
            {toggle('docs', t('docs'))}
            {p.server ? (
              toggle('serverOn', p.server)
            ) : (
              <Row
                icon="plus"
                label={t('addService')}
                link
                onPress={() => {
                  setName('Knowledge');
                  show('addService');
                }}
              />
            )}
          </Card>
          <Caption>{t('demoInfo')}</Caption>
          {dialog === 'addService' && (
            <Sheet title={t('addService')} close={close}>
              <Field label={t('serviceName')} value={name} onChange={setName} />
              <ActionButton
                label={t('connect') + ' · ' + t('demo')}
                disabled={!name.trim()}
                icon="plug"
                onPress={() => {
                  patch({ server: name.trim(), serverOn: true });
                  close();
                }}
              />
            </Sheet>
          )}
        </>
      );
    case 'plugins':
      return (
        <>
          <Caption>OpenCode · {t('plugins')}</Caption>
          <Card>{toggle('runtime', t('summary'))}</Card>
          <Caption>{t('demoInfo')}</Caption>
        </>
      );
    case 'integrations':
      return (
        <>
          <Card>{toggle('web', t('web'))}</Card>
          {p.web && (
            <Segments
              items={['auto', 'Brave', 'Exa'] as const}
              label={(id) => (id === 'auto' ? t('auto') : id)}
              value={p.searchEngine}
              onChange={(searchEngine) => patch({ searchEngine })}
            />
          )}
          <Caption>
            {t('integrations')} · {t('demo')}
          </Caption>
          <Card>
            {toggle('github', 'GitHub')}
            {toggle('calendar', t('calendar'))}
          </Card>
          <Caption>{t('demoInfo')}</Caption>
        </>
      );
  }
}
