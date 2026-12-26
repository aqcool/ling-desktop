import { useState } from 'react';
import { useI18n, type Label } from '@/lib/i18n';
import type { ComputerSettings } from '../../../ui/src/lib/opencode/native-settings';
import { ActionButton, Caption, Card, Field, Info, Row, Segments, Sheet, Toggle } from './Controls';
import { Load } from './LivePanels';
import type { Target } from './ConfigEditor';
import { useChange } from './useChange';

export function ContextSettings({ host, directory, web = false }: Target & { web?: boolean }) {
  const [revision, reload] = useState(0);
  const { t } = useI18n();
  const { busy, error, run } = useChange();
  const { settings } = host;
  const update = (key: 'compaction' | 'warming' | 'websearch', change: Record<string, unknown>) =>
    void run(
      (signal) => settings.change(directory, key, change, signal),
      () => reload((n) => n + 1)
    );
  return (
    <>
      {error}
      <Load key={revision} read={(signal) => settings.context(directory, signal)}>
        {({ warming, selection, compaction }) =>
          web ? (
            <Card>
              <Row
                disabled={busy}
                label={t('auto')}
                checked={selection === null}
                onPress={() => update('websearch', { selection: null })}
              />
              <Row
                disabled={busy}
                label={t('disabled')}
                checked={selection === false}
                onPress={() => update('websearch', { selection: false })}
              />
              <Load read={(signal) => settings.websearch(directory, signal)}>
                {(items) =>
                  items.map(({ id, name }) => (
                    <Row
                      key={id}
                      label={name}
                      detail={id}
                      disabled={busy}
                      checked={selection === id}
                      onPress={() => update('websearch', { selection: id })}
                    />
                  ))
                }
              </Load>
            </Card>
          ) : (
            <>
              <Caption>{t('compaction')}</Caption>
              <Card>
                <Toggle
                  label={t('autoCompact')}
                  disabled={busy}
                  value={compaction.auto !== false}
                  onChange={(auto) => update('compaction', { auto })}
                />
                <Toggle
                  label={t('background')}
                  disabled={busy}
                  value={compaction.background !== false}
                  onChange={(background) => update('compaction', { background })}
                />
                <Toggle
                  label={t('warming')}
                  disabled={busy}
                  value={!!warming}
                  onChange={(enabled) => update('warming', { enabled })}
                />
              </Card>
              <EditText
                label={t('buffer')}
                value={String(compaction.buffer ?? '')}
                disabled={busy}
                save={(v) => update('compaction', { buffer: !v ? null : v.endsWith('%') ? v : Number(v) })}
                pattern={/^([1-9]\d{0,7}|[1-9]\d?(\.\d+)?%)?$/}
              />
              <EditText
                label={t('keepTokens')}
                value={String(compaction.keep?.tokens ?? '')}
                disabled={busy}
                save={(v) => update('compaction', { keepTokens: v ? Number(v) : null })}
                pattern={/^([1-9]\d{0,7})?$/}
              />
            </>
          )
        }
      </Load>
    </>
  );
}

export function EditText({
  label,
  value,
  disabled,
  save,
  pattern,
  valid,
  long = false,
}: {
  label: string;
  value: string;
  disabled: boolean;
  save: (v: string) => void;
  pattern?: RegExp;
  valid?: (v: string) => boolean;
  long?: boolean;
}) {
  const { t } = useI18n();
  const [text, set] = useState(value);
  return (
    <>
      <Field label={label} multiline={long} value={text} maxLength={long ? 131072 : 1024} onChange={set} />
      {text !== value && (
        <ActionButton
          icon="check"
          label={t('save')}
          disabled={disabled || (!!pattern && !pattern.test(text)) || (!!valid && !valid(text))}
          onPress={() => save(text)}
        />
      )}
    </>
  );
}

const defaults = {
  agentControlToolEnabled: true,
  agentScheduleToolEnabled: true,
  agentWebToolEnabled: true,
  agentTerminalToolEnabled: false,
  agentActionsToolEnabled: false,
  agentImageToolEnabled: false,
  agentNotifyToolEnabled: false,
  agentUsageToolEnabled: false,
  agentKnowledgeToolEnabled: true,
  agentRenderToolEnabled: true,
  agentSecretToolEnabled: true,
  agentMemoryToolEnabled: false,
  agentMemoryDreamingEnabled: false,
  agentWorkflowToolEnabled: false,
  leadsAutoCompact: true,
  autoDeleteEnabled: false,
  sessionRetentionOnlyArchived: false,
  sessionRetentionIncludeInWork: false,
  mergedWorktreeCleanupEnabled: false,
  worktreeArchiveOnDoneEnabled: false,
  messageSearchEnabled: false,
  gitmojiEnabled: false,
  filesViewShowGitignored: false,
  responseStyleEnabled: false,
  nativeNotificationsEnabled: false,
  notifyOnCompletion: true,
  notifyOnError: true,
  notifyOnQuestion: true,
  notifyOnSubtasks: true,
  notifyOnSubagentErrors: false,
  notifyOnWaitingOnYou: false,
  notifyOnWorkDone: false,
  notifyOnPullRequests: true,
  suppressMobilePushWhileDesktopActive: false,
  smallModelUseDefault: true,
} satisfies ComputerSettings;
type ToggleName = keyof typeof defaults;
export type ProfilePage = 'general' | 'sessions' | 'notifications' | 'behavior' | 'git' | 'projects' | 'models';
const styles = ['concise', 'detailed', 'mentor', 'pushback', 'noFiller', 'matchEnergy', 'warmPeer', 'custom'] as const;
const models = [
  'defaultModel',
  'fallbackModel',
  'smallModelOverride',
  'titleModelOverride',
  'walkthroughModelOverride',
] as const;

const variants = {
  defaultModel: 'defaultVariant',
  fallbackModel: 'fallbackVariant',
  smallModelOverride: 'smallModelVariant',
  titleModelOverride: 'titleModelVariant',
  walkthroughModelOverride: 'walkthroughModelVariant',
} as const;
export function Profile(props: Target & { page: ProfilePage }) {
  const { host, directory, page } = props;
  const { t } = useI18n();
  const { run, busy, error } = useChange();
  const [revision, reload] = useState(0);
  const [environment, setEnvironment] = useState<{ name: string; project?: string }>();
  const [agentPicker, setAgentPicker] = useState(false);
  const [pick, setPick] = useState<(typeof models)[number]>();
  const refresh = () => {
    setEnvironment(undefined);
    setPick(undefined);
    setAgentPicker(false);
    reload((n) => n + 1);
  };
  if (host.workspace) {
    return page === 'behavior' ? (
      <>
        {error}
        <Load key={revision} read={(signal) => host.settings.instructions(directory, signal)}>
          {(before) => (
            <EditText
              label="AGENTS.md"
              long
              value={before ?? ''}
              disabled={busy}
              save={(text) =>
                void run((signal) => host.settings.writeInstructions(directory, text, before, signal), refresh)
              }
            />
          )}
        </Load>
      </>
    ) : null;
  }
  return (
    <>
      {error}
      <Load key={revision} read={(signal) => host.settings.profile(signal)}>
        {(data) => {
          const update = (change: ComputerSettings) =>
            void run(async (signal) => {
              const latest = await host.settings.profile(signal);
              for (const key of Object.keys(change))
                if (Reflect.get(data, key) !== Reflect.get(latest, key)) throw new Error('Setting changed');
              await host.settings.patch(change, signal);
            }, refresh);
          function toggle(
            key: ToggleName,
            label: Label = key === 'responseStyleEnabled'
              ? 'responseStyle'
              : key === 'sessionRetentionOnlyArchived'
              ? 'archived'
              : key
          ) {
            return (
              <Toggle
                key={key}
                label={t(label)}
                disabled={busy}
                value={data[key] ?? defaults[key]}
                onChange={(v) => update({ [key]: v })}
              />
            );
          }
          switch (page) {
            case 'general':
              return (
                <Card>
                  {toggle('messageSearchEnabled')}
                  {toggle('agentControlToolEnabled')}
                  {toggle('agentScheduleToolEnabled')}
                  {toggle('agentWebToolEnabled')}
                  {toggle('agentTerminalToolEnabled')}
                  {toggle('agentActionsToolEnabled')}
                  {toggle('agentImageToolEnabled')}
                  {toggle('agentNotifyToolEnabled')}
                  {toggle('agentUsageToolEnabled')}
                  {toggle('agentKnowledgeToolEnabled')}
                  {toggle('agentRenderToolEnabled')}
                  {toggle('agentSecretToolEnabled')}
                  {data.agentWorkflowFeatureAvailable && toggle('agentWorkflowToolEnabled')}
                  {data.agentMemoryFeatureAvailable && toggle('agentMemoryToolEnabled')}
                  {data.agentMemoryToolEnabled && toggle('agentMemoryDreamingEnabled')}
                  {toggle('leadsAutoCompact')}
                </Card>
              );
            case 'sessions':
              return (
                <>
                  <Caption>
                    {t('new')} · {t('permissions')}
                  </Caption>
                  <Load read={host.settings.modes}>
                    {({ allowed, forced }) => (
                      <Card>
                        {forced ? (
                          <Info label={t('readOnly')} value={t(forced)} />
                        ) : (
                          allowed.map((mode) => (
                            <Row
                              key={mode}
                              label={t(mode)}
                              checked={(data.permissionDefaultMode ?? 'ask') === mode}
                              disabled={busy}
                              onPress={() => update({ permissionDefaultMode: mode })}
                            />
                          ))
                        )}
                      </Card>
                    )}
                  </Load>
                  <Card>
                    {toggle('autoDeleteEnabled')}
                    {toggle('sessionRetentionOnlyArchived')}
                    {toggle('sessionRetentionIncludeInWork')}
                  </Card>
                  <EditText
                    label={t('autoDeleteAfterDays') + ' · ' + t('days')}
                    value={String(data.autoDeleteAfterDays ?? 30)}
                    disabled={busy}
                    pattern={/^(?:[1-9]|[1-9]\d|[12]\d{2}|3[0-5]\d|36[0-5])$/}
                    save={(v) => update({ autoDeleteAfterDays: Number(v) })}
                  />
                  <Caption>{t('sessionRetentionAction')}</Caption>
                  <Segments
                    items={['archive', 'delete'] as const}
                    value={data.sessionRetentionAction ?? 'archive'}
                    label={t}
                    onChange={(sessionRetentionAction) => update({ sessionRetentionAction })}
                  />
                </>
              );
            case 'notifications':
              return (
                <Card>
                  {toggle('nativeNotificationsEnabled')}
                  {toggle('notifyOnCompletion')}
                  {toggle('notifyOnQuestion')}
                  {toggle('notifyOnError')}
                  {toggle('notifyOnSubtasks')}
                  {toggle('notifyOnSubagentErrors')}
                  {toggle('suppressMobilePushWhileDesktopActive')}
                  {toggle('notifyOnPullRequests')}
                  {toggle('notifyOnWorkDone')}
                  {toggle('notifyOnWaitingOnYou')}
                </Card>
              );
            case 'behavior':
              return (
                <>
                  <Load read={(signal) => host.settings.instructions(directory, signal)}>
                    {(before) => (
                      <EditText
                        long
                        label={t('globalBehaviorPrompt')}
                        value={before ?? data.globalBehaviorPrompt ?? ''}
                        disabled={busy}
                        save={(text) =>
                          void run(
                            (signal) => host.settings.writeInstructions(directory, text, before, signal),
                            refresh
                          )
                        }
                      />
                    )}
                  </Load>
                  <Card>
                    {toggle('responseStyleEnabled')}
                    {data.responseStyleEnabled &&
                      styles.map((style) => (
                        <Row
                          key={style}
                          label={t(style)}
                          disabled={busy}
                          checked={(data.responseStylePreset ?? 'concise') === style}
                          onPress={() => update({ responseStylePreset: style })}
                        />
                      ))}
                  </Card>
                  {data.responseStylePreset === 'custom' && (
                    <EditText
                      long
                      label={t('custom')}
                      value={data.responseStyleCustomInstructions ?? ''}
                      disabled={busy}
                      save={(responseStyleCustomInstructions) => update({ responseStyleCustomInstructions })}
                    />
                  )}
                </>
              );

            case 'git':
              return (
                <>
                  <Card>
                    {toggle('gitmojiEnabled')}
                    {toggle('filesViewShowGitignored')}
                    {toggle('mergedWorktreeCleanupEnabled')}
                    {toggle('worktreeArchiveOnDoneEnabled')}
                  </Card>
                  <Load read={(signal) => host.settings.git(signal)}>
                    {(rows) =>
                      rows.map((item) => (
                        <Info key={item.id} label={item.name} value={item.userEmail + ' · ' + item.transport} />
                      ))
                    }
                  </Load>
                </>
              );
            case 'projects':
              return (
                <>
                  <Card>
                    <Row
                      label={t('environment')}
                      value={t('global')}
                      link
                      onPress={() => setEnvironment({ name: t('global') })}
                    />
                  </Card>
                  {data.projects?.length ? (
                    <Card>
                      {data.projects.map((item) => (
                        <Row
                          key={item.id}
                          label={item.name || item.path}
                          detail={item.path}
                          link
                          onPress={() => setEnvironment({ project: item.id, name: item.name || item.path })}
                        />
                      ))}
                    </Card>
                  ) : (
                    <Caption>{t('noResults')}</Caption>
                  )}
                  {environment && (
                    <Sheet title={environment.name} close={() => setEnvironment(undefined)}>
                      {error}
                      <Load read={(signal) => host.settings.environment(environment.project, signal)}>
                        {(info) => (
                          <>
                            <Info label={t('environment')} value={info.names.join(', ') || '—'} />
                            <Info label={t('savedSecrets')} value={String(info.secrets)} />
                            {environment.project && info.agents !== undefined && (
                              <Toggle
                                label={t('projectAgents')}
                                value={info.agents}
                                disabled={busy}
                                onChange={(enabled) => {
                                  const project = environment.project;
                                  if (project)
                                    void run(
                                      (signal) => host.settings.projectEnvironment(project, enabled, signal),
                                      refresh
                                    );
                                }}
                              />
                            )}
                          </>
                        )}
                      </Load>
                    </Sheet>
                  )}
                </>
              );
            case 'models':
              return (
                <>
                  <Caption>
                    {t('global')} · {t('defaults')}
                  </Caption>
                  <Card>
                    <Row
                      label={t('agent')}
                      link
                      disabled={busy}
                      value={data.defaultAgent ?? t('auto')}
                      onPress={() => setAgentPicker(true)}
                    />
                    {toggle('smallModelUseDefault')}
                    {models.map((key) => (
                      <Row
                        key={key}
                        label={t(key)}
                        disabled={busy}
                        detail={[data[key] || t('auto'), data[variants[key]]].filter(Boolean).join(' · ')}
                        link
                        onPress={() => setPick(key)}
                      />
                    ))}
                  </Card>
                  {agentPicker && (
                    <Sheet title={t('agent')} close={() => setAgentPicker(false)}>
                      {error}
                      <Row
                        label={t('auto')}
                        checked={!data.defaultAgent}
                        disabled={busy}
                        onPress={() => update({ defaultAgent: '' })}
                      />
                      <Load read={(signal) => host.api.agents(directory, signal)}>
                        {(items) =>
                          items.map((item) => (
                            <Row
                              key={item.id}
                              label={item.name}
                              detail={item.description}
                              checked={data.defaultAgent === item.id}
                              disabled={busy}
                              onPress={() => update({ defaultAgent: item.id })}
                            />
                          ))
                        }
                      </Load>
                    </Sheet>
                  )}
                  {pick && (
                    <Sheet title={t(pick)} close={() => setPick(undefined)}>
                      {error}
                      <Row
                        label={t('auto')}
                        disabled={busy}
                        onPress={() => update({ [pick]: '', [variants[pick]]: '' })}
                      />
                      <Load read={(signal) => host.api.models(directory, signal)}>
                        {(items) =>
                          items.map((item) => {
                            const value = item.providerID + '/' + item.id;
                            return (
                              <Card key={value}>
                                <Row
                                  key={value}
                                  label={item.name}
                                  detail={value}
                                  checked={data[pick] === value}
                                  disabled={busy}
                                  onPress={() => update({ [pick]: value, [variants[pick]]: '' })}
                                />
                                {data[pick] === value &&
                                  item.variants.map(({ id }) => (
                                    <Row
                                      key={id}
                                      label={id}
                                      checked={data[variants[pick]] === id}
                                      disabled={busy}
                                      onPress={() => update({ [variants[pick]]: id })}
                                    />
                                  ))}
                              </Card>
                            );
                          })
                        }
                      </Load>
                    </Sheet>
                  )}
                </>
              );
          }
        }}
      </Load>
    </>
  );
}
