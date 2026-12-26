import { Alert } from 'react-native';
import { getDocumentAsync } from 'expo-document-picker';
import { File } from 'expo-file-system';
import { phoneGuestCapabilities } from '@/lib/guestCapabilities';
import { sessionDefinitions } from '../../../ui/src/lib/opencode/session-prompts';
import { Fragment, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { ActionButton, Caption, Card, Field, Info, Row, Search, Sheet, Toggle } from './Controls';
import { Load } from './LivePanels';
import type { Target } from './ConfigEditor';
import { useChange } from './useChange';
import { EditText } from './HostPreferences';
import { ExtensionPluginOptions } from './ExtensionPluginOptions';
import { ExtensionSettings } from './ExtensionSettings';
import type { NativeHost } from '../../../ui/src/lib/opencode/native-host';

function ExtensionServiceStatus({ settings, id }: { settings: NativeHost['settings']; id: string }) {
  const { t } = useI18n();
  return (
    <Load read={(signal) => settings.extensionServiceStatus(id, signal)}>
      {(status) =>
        status === 'failed' ? (
          <Caption>{t('serviceFailed')}</Caption>
        ) : (
          <Info
            label={t('capService')}
            value={t(status === 'ready' ? 'running' : status === 'starting' ? 'pending' : 'stopped')}
          />
        )
      }
    </Load>
  );
}

export type ComputerPage =
  | 'integrations'
  | 'account'
  | 'devices'
  | 'tunnel'
  | 'routing'
  | 'isolated'
  | 'extensions'
  | 'usage'
  | 'catalog'
  | 'magicPrompts'
  | 'plugins';
const promptIds = [
  'git.commit.generate.visible',
  'git.commit.generate.instructions',
  'git.pr.generate.visible',
  'git.pr.generate.instructions',
  'walkthrough.instructions',
  'git.conflict.resolve.visible',
  'git.conflict.resolve.instructions',
  'git.integrate.cherrypick.resolve.visible',
  'git.integrate.cherrypick.resolve.instructions',
  'plan.improve.visible',
  'plan.improve.instructions',
  'plan.todo.visible',
  'plan.todo.instructions',
  'plan.implement.visible',
  'plan.implement.instructions',
  'session.summary.visible',
  'session.summary.instructions',
  'session.review.visible',
  'session.review.instructions',
  'session.plan.visible',
  'session.plan.instructions',
  'session.craftGoal.visible',
  'session.craftGoal.instructions',
  'session.catchup.visible',
  'session.catchup.instructions',
  'session.debug.visible',
  'session.debug.instructions',
  'session.weigh.visible',
  'session.weigh.instructions',
  'session.explore.visible',
  'session.explore.instructions',
  'session.fusion.visible',
  'session.fusion.instructions',
  'session.fusion.codeInstructions',
  'memory.tidy.visible',
  'memory.tidy.instructions',
  'memory.toDocs.visible',
  'memory.toDocs.instructions',
];

export function ComputerSettings({ host, directory, page }: Target & { page: ComputerPage }) {
  const { t } = useI18n();
  const { settings } = host;
  const [revision, reload] = useState(0);
  const [selected, select] = useState<string>();
  const [text, set] = useState('');
  const { busy, error, run } = useChange();
  const refresh = () => {
    select(undefined);
    set('');
    reload((v) => v + 1);
  };
  const empty = <Caption>{t('noResults')}</Caption>;
  function content() {
    switch (page) {
      case 'integrations':
        return (
          <>
            <Caption>Git · SSH</Caption>
            <Load read={settings.sourceControl}>
              {(state) => (
                <Card>
                  {state.instances.map((row) => (
                    <Info key={row.provider + row.instance} label={row.provider} value={row.instance} />
                  ))}
                  {state.unavailableProviders?.map((provider) => (
                    <Info key={provider} label={provider} value={t('loadFailed')} />
                  ))}
                  {!state.instances.length && !state.unavailableProviders?.length && empty}
                </Card>
              )}
            </Load>
            <Caption>{t('integrations')}</Caption>
            <Load read={settings.trackers}>
              {(items) =>
                items.length ? (
                  <Card>
                    {items.map((item) => (
                      <Load key={item.id} read={(signal) => settings.trackerStatus(item.id, signal)}>
                        {(connected) => <Info label={item.name} value={t(connected ? 'connected' : 'offline')} />}
                      </Load>
                    ))}
                  </Card>
                ) : (
                  empty
                )
              }
            </Load>
          </>
        );
      case 'account':
        return (
          <Load read={settings.account}>
            {(state) =>
              state.available ? (
                <Card>
                  <Info label="Ling" value={t(state.reachable ? 'connected' : 'offline')} />
                  {state.accounts.length
                    ? state.accounts.map((item) => (
                        <Info
                          key={item.id}
                          label={item.email}
                          value={[item.firstName, item.lastName].filter(Boolean).join(' ')}
                        />
                      ))
                    : empty}
                  {state.machine && <Info label={t('host')} value={state.machine.relay} />}
                </Card>
              ) : (
                <Caption>{t('disabled')}</Caption>
              )
            }
          </Load>
        );
      case 'devices':
        return (
          <Load read={settings.devices}>
            {(rows) =>
              rows.length ? (
                <Card>
                  {rows.map((item, i) => (
                    <Info
                      key={i}
                      label={item.deviceName || item.label || t('host')}
                      value={[item.devicePlatform, item.lastTransport].filter(Boolean).join(' · ')}
                    />
                  ))}
                </Card>
              ) : (
                empty
              )
            }
          </Load>
        );
      case 'tunnel':
        return (
          <Load read={settings.tunnel}>
            {(info) => (
              <Card>
                <Info label={info.provider} value={t(info.active ? 'running' : 'stopped')} />
                <Info label={t('mode')} value={info.mode} />
              </Card>
            )}
          </Load>
        );
      case 'routing':
        return (
          <Load read={settings.routing}>
            {(state) => {
              const config = state.config;
              if (!state.available || !config) return <Caption>{t('disabled')}</Caption>;
              return (
                <Card>
                  <Toggle
                    disabled={busy || state.enterpriseMode}
                    value={config.enabled}
                    label={t('routing')}
                    onChange={(v) => void run((signal) => settings.setRouting('enabled', v, signal), refresh)}
                  />
                  {config.preserveCache !== undefined && (
                    <Toggle
                      disabled={busy || state.enterpriseMode}
                      value={config.preserveCache}
                      label={t('preserveCache')}
                      onChange={(v) => void run((signal) => settings.setRouting('preserveCache', v, signal), refresh)}
                    />
                  )}
                  {config.categories.map((row) => (
                    <Info key={row.id} label={row.name} value={row.id} />
                  ))}
                </Card>
              );
            }}
          </Load>
        );
      case 'isolated':
        return (
          <Load read={settings.spaces}>
            {(state) => (
              <Card>
                <Toggle
                  label={t('isolated')}
                  value={state.enabled}
                  disabled={busy || (state.enabled && state.spaces === null)}
                  onChange={(enabled) =>
                    enabled ? void run((signal) => settings.setSpaces(true, signal), refresh) : select('stop')
                  }
                />
                {state.enabled &&
                  (state.spaces === null ? (
                    <Caption>{t('loadFailed')}</Caption>
                  ) : (
                    state.spaces.map((space) => <Info key={space.id} label={space.name} value={space.state} />)
                  ))}
                {selected && (
                  <Sheet title={t('stop') + ' · ' + t('isolated')} close={() => select(undefined)}>
                    {error}
                    <ActionButton
                      icon="power"
                      label={t('confirm')}
                      disabled={busy}
                      onPress={() => void run((signal) => settings.setSpaces(false, signal), refresh)}
                    />
                  </Sheet>
                )}
              </Card>
            )}
          </Load>
        );
      case 'usage':
        return (
          <Load read={settings.usage}>
            {(providers) =>
              providers.length
                ? providers.map((provider) => (
                    <Card key={provider}>
                      <Row
                        label={provider}
                        icon="usage"
                        link
                        onPress={() => select(provider === selected ? undefined : provider)}
                      />
                      {selected === provider && (
                        <Load read={(signal) => settings.quota(provider, signal)}>
                          {(rows) =>
                            rows.length
                              ? rows.map(([id, window]) => (
                                  <Info
                                    key={id}
                                    label={id}
                                    value={[
                                      window.valueLabel ??
                                        (window.usedPercent == null ? '—' : window.usedPercent + '%'),
                                      window.resetAtFormatted,
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  />
                                ))
                              : empty
                          }
                        </Load>
                      )}
                    </Card>
                  ))
                : empty
            }
          </Load>
        );
      case 'extensions':
        if (host.workspace)
          return (
            <>
              <ActionButton
                icon="plus"
                label={t('zipBrowse')}
                disabled={busy}
                onPress={() =>
                  void run(async (signal) => {
                    const picked = await getDocumentAsync({ type: 'application/zip', copyToCacheDirectory: true });
                    if (picked.canceled || signal.aborted) return;
                    const zip = new File(picked.assets[0].uri);
                    if (!zip.size || zip.size > 50 * 1024 * 1024) throw new Error('Invalid archive size');
                    await settings.uploadExtension(await zip.arrayBuffer(), signal);
                  }, refresh)
                }
              />
              <Load read={settings.extensions}>
                {(rows) =>
                  rows.length
                    ? rows.map((item) => {
                        const requested = item.capabilities?.requested ?? [];
                        const approved =
                          !!item.capabilities && requested.every((key) => item.capabilities?.granted.includes(key));
                        const supported =
                          !!item.capabilities && requested.every((key) => phoneGuestCapabilities.has(key));
                        const builtIn = item.source === 'bundled';
                        const labels: Record<string, string> = {
                          conversation: t('capConversation'),
                          sessions: t('capSessions'),
                          network: t('capNetwork'),
                          prompt: t('capPrompt'),
                          microphone: t('capMic'),
                          notify: t('capNotify'),
                          files: t('capFiles'),
                          model: t('capModel'),
                          workflows: t('capWorkflows'),
                          knowledge: t('capKnowledge'),
                          shells: t('capShells'),
                          service: t('capService'),
                          sessionControl: t('capSessionControl'),
                          sessionAnswers: t('capSessionAnswers'),
                          transcript: t('capTranscript'),
                          instructions: t('capInstructions'),
                          skills: t('capSkills'),
                          marks: t('capMarks'),
                          opencode: t('capOpenCode'),
                          opencodePlugin: t('capOpenCodePlugin'),
                        };
                        const descriptions: Record<string, string> = {
                          service: t('capServiceDetail'),
                          sessionControl: t('capSessionControlDetail'),
                          sessionAnswers: t('capSessionAnswersDetail'),
                          transcript: t('capTranscriptDetail'),
                          instructions: t('capInstructionsDetail'),
                          skills: t('capSkillsDetail'),
                          marks: t('capMarksDetail'),
                          opencode: t('capOpenCodeDetail'),
                          opencodePlugin: t('capOpenCodePluginDetail'),
                        };
                        const detail = requested
                          .map((key) => {
                            const label = labels[key] ?? key;
                            return descriptions[key] ? label + '\n' + descriptions[key] : label;
                          })
                          .join('\n\n');
                        const grant = (keys: string[]) =>
                          void run(async (signal) => {
                            await settings.grantExtension(item.id, keys, signal);
                            if (keys.length && !item.enabled) await settings.enableExtension(item.id, true, signal);
                          }, refresh);
                        return (
                          <Card key={item.id}>
                            <Toggle
                              label={item.name}
                              value={item.enabled && approved && supported}
                              disabled={busy || !supported || !approved}
                              onChange={(v) =>
                                void run((signal) => settings.enableExtension(item.id, v, signal), refresh)
                              }
                            />
                            {supported && approved && requested.includes('notify') && (
                              <Toggle
                                label={t('capNotify')}
                                disabled={busy || !item.enabled}
                                value={item.notifyEnabled === true}
                                onChange={(value) =>
                                  void run((signal) => settings.notifyExtension(item.id, value, signal), refresh)
                                }
                              />
                            )}
                            {!supported ? (
                              <Info label={t('disabled')} value={detail} />
                            ) : (
                              !builtIn &&
                              requested.length > 0 && (
                                <Row
                                  label={t('extensionReview')}
                                  detail={detail}
                                  disabled={busy}
                                  onPress={() =>
                                    Alert.alert(item.name, detail, [
                                      { text: t('cancel'), style: 'cancel' },
                                      approved
                                        ? { text: t('deny'), style: 'destructive', onPress: () => grant([]) }
                                        : { text: t('extensionApprove'), onPress: () => grant(requested) },
                                    ])
                                  }
                                />
                              )
                            )}
                            {item.enabled && approved && item.service?.granted && (
                              <ExtensionServiceStatus settings={settings} id={item.id} />
                            )}
                            {supported && approved && item.enabled && !!item.settings?.length && (
                              <ExtensionSettings
                                settings={settings}
                                extension={{ ...item, settings: item.settings }}
                                disabled={busy}
                              />
                            )}
                            {item.opencodePlugin && (
                              <ExtensionPluginOptions settings={settings} plugin={item} disabled={busy} />
                            )}
                            {!builtIn && (
                              <Row
                                label={t('remove')}
                                disabled={busy}
                                onPress={() =>
                                  Alert.alert(t('remove'), item.name, [
                                    { text: t('cancel'), style: 'cancel' },
                                    {
                                      text: t('remove'),
                                      style: 'destructive',
                                      onPress: () =>
                                        void run((signal) => settings.removeExtension(item.id, signal), refresh),
                                    },
                                  ])
                                }
                              />
                            )}
                          </Card>
                        );
                      })
                    : empty
                }
              </Load>
            </>
          );
        return (
          <Load read={settings.extensions}>
            {(rows) =>
              rows.length ? (
                <Card>
                  {rows.map((item) => (
                    <Fragment key={item.id}>
                      <Toggle
                        disabled={busy}
                        label={item.name}
                        value={item.enabled}
                        onChange={(v) => void run((signal) => settings.enableExtension(item.id, v, signal), refresh)}
                      />
                      {item.capabilities?.granted.includes('notify') && (
                        <Toggle
                          label={t('capNotify')}
                          disabled={busy || !item.enabled}
                          value={item.notifyEnabled === true}
                          onChange={(value) =>
                            void run((signal) => settings.notifyExtension(item.id, value, signal), refresh)
                          }
                        />
                      )}
                      {item.enabled && item.service?.granted && (
                        <ExtensionServiceStatus settings={settings} id={item.id} />
                      )}
                      {item.enabled && !!item.settings?.length && (
                        <ExtensionSettings
                          settings={settings}
                          extension={{ ...item, settings: item.settings }}
                          disabled={busy}
                        />
                      )}
                      {item.opencodePlugin && (
                        <ExtensionPluginOptions settings={settings} plugin={item} disabled={busy} />
                      )}
                    </Fragment>
                  ))}
                </Card>
              ) : (
                empty
              )
            }
          </Load>
        );
      case 'magicPrompts':
        return (
          <Load read={settings.prompts}>
            {(overrides) => (
              <>
                <Search placeholder={t('search')} value={text} onChange={set} />
                <Card>
                  {(host.workspace ? sessionDefinitions.map((d) => d.id) : promptIds)
                    .filter((id) => id.toLowerCase().includes(text.trim().toLowerCase()))
                    .map((id) => (
                      <Row
                        key={id}
                        label={id}
                        value={overrides[id] ? t('custom') : undefined}
                        link
                        onPress={() => select(id)}
                      />
                    ))}
                </Card>
                {selected && (
                  <Sheet title={selected} close={() => select(undefined)}>
                    {error}
                    <EditText
                      long
                      label={t('prompt')}
                      disabled={busy}
                      value={overrides[selected] ?? ''}
                      save={(v) => void run((signal) => settings.prompt(selected, v || null, signal), refresh)}
                    />
                    {overrides[selected] && (
                      <Row
                        icon="restore"
                        label={t('restore')}
                        disabled={busy}
                        onPress={() => void run((signal) => settings.prompt(selected, null, signal), refresh)}
                      />
                    )}
                  </Sheet>
                )}
              </>
            )}
          </Load>
        );
      case 'catalog':
        return (
          <Load read={(signal) => settings.catalog(directory, signal)}>
            {(sources) =>
              sources.length ? (
                <Card>
                  {sources.map((source) => (
                    <Row key={source.id} label={source.label ?? source.id} link onPress={() => select(source.id)} />
                  ))}
                  {selected && (
                    <Sheet title={t('catalog')} close={() => select(undefined)}>
                      {error}
                      <Load read={(signal) => settings.catalogItems(directory, selected, signal)}>
                        {(items) =>
                          items.length
                            ? items.map((item) => (
                                <Row
                                  key={item.skillDir}
                                  label={item.skillName}
                                  detail={[item.description, ...(item.warnings ?? [])].filter(Boolean).join(' · ')}
                                  value={t(item.installed?.isInstalled ? 'installed' : 'install')}
                                  disabled={busy || !item.installable || item.installed?.isInstalled}
                                  onPress={() =>
                                    void run((signal) => settings.installSkill(directory, item, signal), refresh)
                                  }
                                />
                              ))
                            : empty
                        }
                      </Load>
                    </Sheet>
                  )}
                </Card>
              ) : (
                empty
              )
            }
          </Load>
        );
      case 'plugins':
        return (
          <>
            {host.workspace ? (
              <Load read={(signal) => host.api.inventory(directory, 'plugins', signal)}>
                {(items) =>
                  items.length ? (
                    <Card>
                      {items.map((item, i) => (
                        <Info key={i} label={item.name} value={item.detail} />
                      ))}
                    </Card>
                  ) : (
                    empty
                  )
                }
              </Load>
            ) : (
              <>
                <Field label="npm" value={text} onChange={set} maxLength={214} />
                <ActionButton
                  icon="plus"
                  label={t('install')}
                  disabled={busy || !text.trim()}
                  onPress={() => void run((signal) => settings.installPlugin(directory, text.trim(), signal), refresh)}
                />
                <Load read={(signal) => settings.plugins(directory, signal)}>
                  {({ entries, files }) => (
                    <Card>
                      {[...entries, ...files].map((item) => {
                        const kind = 'spec' in item ? 'entry' : 'file';
                        const name = 'spec' in item ? item.spec : item.fileName;
                        return item.switchState === 'on' || item.switchState === 'off' ? (
                          <Toggle
                            key={item.id}
                            label={name}
                            disabled={busy}
                            value={item.switchState === 'on'}
                            onChange={(v) =>
                              void run((signal) => settings.enablePlugin(directory, kind, item.id, v, signal), refresh)
                            }
                          />
                        ) : (
                          <Info key={item.id} label={name} value={item.switchState ?? t('readOnly')} />
                        );
                      })}
                      {!entries.length && !files.length && empty}
                    </Card>
                  )}
                </Load>
              </>
            )}
            <Row icon="reconnect" label={t('refresh')} disabled={busy} onPress={() => select('updates')} />
            {selected && (
              <Load read={(signal) => settings.pluginUpdates(directory, signal)}>
                {(items) =>
                  items.length
                    ? items.map((pkg) => (
                        <Row
                          key={pkg}
                          label={pkg}
                          value={t('install')}
                          disabled={busy}
                          onPress={() => void run((signal) => settings.updatePlugin(directory, pkg, signal), refresh)}
                        />
                      ))
                    : empty
                }
              </Load>
            )}
          </>
        );
    }
  }
  return (
    <>
      {error}
      <Fragment key={revision}>{content()}</Fragment>
    </>
  );
}
