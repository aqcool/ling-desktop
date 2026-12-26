import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import type { NativeSpace } from '../../../ui/src/lib/locations/native-space';
import type { HostSession } from '../../../ui/src/lib/opencode/native-host';
import { runningSpace, spaceActions, type SpaceRow } from '../../../ui/src/lib/opencode/native-spaces';
import type { Connection } from '@/lib/hosts';
import { useI18n } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';
import { ActionButton, Caption, Card, Field, Info, Row, Toggle } from './Controls';
import { Load } from './LivePanels';

type Props = { computer: Connection; active?: string; enter: (space: NativeSpace) => void; leave: () => void };
type Job = (signal: AbortSignal) => Promise<void>;
const statuses = {
  running: 'spaceRunning',
  preparing: 'spacePreparing',
  exited: 'spaceStopped',
  unreachable: 'spaceOffline',
  missing: 'spaceMissing',
  failed: 'spaceFailed',
} as const;
const actions = {
  start: 'spaceStart',
  stop: 'spaceStop',
  restart: 'spaceRestart',
  'restart-opencode': 'spaceServer',
  remove: 'spaceRemove',
} as const;

export function SpaceTargets(props: Props) {
  const { computer, active, enter, leave } = props;
  const { t } = useI18n();
  const api = computer.settings.spaceManager;
  const [version, refresh] = useState(0);
  const [view, set] = useState<{ id: string; mode: 'actions' | 'access' | 'apply' }>();
  const [creating, create] = useState(false);
  const [busy, setBusy] = useState(false);
  const live = useRef(true);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      pending.current?.abort();
    };
  }, [computer]);
  const reload = () => refresh((n) => n + 1);
  async function run(job: Job) {
    if (!live.current || pending.current) return;
    const control = new AbortController();
    pending.current = control;
    setBusy(true);
    try {
      await job(control.signal);
      if (!control.signal.aborted) {
        set(undefined);
        create(false);
        reload();
      }
    } catch {
      if (!control.signal.aborted) Alert.alert(t('actionFailed'));
    } finally {
      pending.current = null;
      if (!control.signal.aborted) setBusy(false);
    }
  }
  function confirm(title: string, message: string, label: string, job: Job, destructive = false) {
    Alert.alert(title, message, [
      { text: t('cancel'), style: 'cancel' },
      { text: label, style: destructive ? 'destructive' : 'default', onPress: () => void run(job) },
    ]);
  }
  function row(entry: SpaceRow) {
    const directory = entry.projectDirectory;
    const target = runningSpace(entry);
    const label = entry.name || entry.id;
    const detail =
      entry.damage === 'gatekeeper_gone' ? t('spaceGone') : entry.damage ? t('spaceDamaged') : t(statuses[entry.state]);
    const expanded = view?.id === entry.id;
    const available = spaceActions(entry);
    return (
      <Card key={entry.id}>
        <Row
          icon="folder"
          label={label}
          detail={[detail, entry.projectDirectory, entry.failure?.message].filter(Boolean).join(' · ')}
          checked={active === entry.id}
          disabled={busy || !target}
          onPress={() => target && enter(target)}
        />
        {!!available.length && (
          <Row
            label={t('spaceActions')}
            disabled={busy}
            link
            onPress={() => set(expanded ? undefined : { id: entry.id, mode: 'actions' })}
          />
        )}
        {expanded && view.mode === 'actions' && (
          <>
            {entry.projectDirectory &&
              entry.projectFolder?.found !== false &&
              entry.damage !== 'gatekeeper_gone' &&
              entry.state === 'running' && (
                <Row label={t('spaceApply')} link onPress={() => set({ id: entry.id, mode: 'apply' })} />
              )}
            {target && entry.projectDirectory && (
              <Row
                label={t('spaceAccess')}
                detail={entry.needsAccess.join(', ')}
                link
                onPress={() => set({ id: entry.id, mode: 'access' })}
              />
            )}
            {available.map((action) => {
              const remove = action === 'remove';
              const text = t(actions[action]);
              return (
                <Row
                  key={action}
                  label={text}
                  disabled={busy}
                  onPress={() =>
                    confirm(
                      remove ? t('spaceDeleteTitle').replace('{name}', label) : text,
                      remove ? t('spaceDeleteBody') : label,
                      remove ? t('spaceDelete') : text,
                      async (signal) => {
                        await api.change(entry, action, signal);
                        if (!signal.aborted && active === entry.id && (remove || action === 'stop')) leave();
                      },
                      remove
                    )
                  }
                />
              );
            })}
          </>
        )}
        {expanded && view.mode === 'access' && directory && (
          <Load read={(signal) => api.providers(directory, signal)}>
            {(providers) => (
              <>
                <Caption>{t('spaceGrantInfo')}</Caption>
                {!providers.length && <Caption>{t('empty')}</Caption>}
                {providers.map((p) => (
                  <Row
                    key={p.id}
                    label={p.name}
                    detail={t('spaceStored')}
                    disabled={busy}
                    checked={entry.grants.some((g) => g.provider === p.id) && !entry.needsAccess.includes(p.id)}
                    onPress={() =>
                      confirm(
                        t('spaceGrant'),
                        [label, p.name, entry.machine && t('spaceMachine').replace('{machine}', entry.machine)]
                          .filter(Boolean)
                          .join('\n'),
                        t('spaceGrant'),
                        (signal) => api.authorize(entry, p.id, signal)
                      )
                    }
                  />
                ))}
              </>
            )}
          </Load>
        )}
        {expanded && view.mode === 'apply' && (
          <ApplySpace computer={computer} entry={entry} busy={busy} confirm={confirm} />
        )}
      </Card>
    );
  }
  return (
    <Load
      key={version}
      read={async (signal) => {
        const state = await computer.settings.spaces(signal);
        if (!state.enabled) return null;
        if (!state.spaces) throw new Error('Inventory unavailable');
        return api.list(signal);
      }}
    >
      {(data) =>
        data && (
          <>
            <Row label={t('isolated')} icon="reconnect" value={t('refresh')} disabled={busy} onPress={reload} />
            {data.partial && <Caption>{t('loadFailed')}</Caption>}
            {busy && <ActivityIndicator />}
            {data.rows.some((entry) => entry.state === 'preparing') && !busy && !creating && !view && (
              <RefreshSpaces reload={reload} />
            )}
            {data.rows.map(row)}
            <Row
              label={creating ? t('cancel') : t('spaceNew')}
              icon="plus"
              disabled={busy}
              onPress={() => {
                set(undefined);
                create(!creating);
              }}
            />
            {creating && <CreateSpace computer={computer} busy={busy} run={run} />}
          </>
        )
      }
    </Load>
  );
}

function RefreshSpaces({ reload }: { reload: () => void }) {
  const refresh = useEffectEvent(reload);
  useEffect(() => {
    const timer = setTimeout(refresh, 4000);
    return () => clearTimeout(timer);
  }, []);
  return null;
}

type Form = { computer: Connection; busy: boolean };
function CreateSpace({ computer, busy, run }: Form & { run: (job: Job) => void }) {
  const { t } = useI18n();
  const api = computer.settings.spaceManager;
  const [directory, select] = useState('');
  const [name, rename] = useState('');
  const [provider, grant] = useState('');
  const [placeId, choose] = useState('');
  const [changes, include] = useState(false);
  const [domains, network] = useState('');
  return (
    <Card>
      <Field label={t('name')} value={name} onChange={rename} />
      <Caption>{t('project')}</Caption>
      <Load read={(signal) => computer.api.folders(signal)}>
        {(folders) =>
          folders.length ? (
            folders.map((path) => (
              <Row
                key={path}
                label={path}
                checked={path === directory}
                onPress={() => {
                  select(path);
                  grant('');
                  include(false);
                  network('');
                }}
              />
            ))
          ) : (
            <Caption>{t('empty')}</Caption>
          )
        }
      </Load>
      {directory && (
        <Load key={directory} read={(signal) => api.places(signal)}>
          {(places) => {
            const place = places.find((p) => p.id === placeId);
            return (
              <>
                <Caption>{t('spacePlace')}</Caption>
                {!places.length && <Caption>{t('empty')}</Caption>}
                {places.map((p) => (
                  <Row
                    key={p.id}
                    label={p.machine || t('spaceLocal')}
                    checked={p.id === placeId}
                    onPress={() => choose(p.id)}
                  />
                ))}
                {place?.machine && <Caption>{t('spaceMachine').replace('{machine}', place.machine)}</Caption>}
                <Toggle label={t(changes ? 'spaceChanges' : 'spaceClean')} value={changes} onChange={include} />
                <Field
                  label={t('spaceNetwork')}
                  value={domains}
                  onChange={network}
                  placeholder={t('spaceDomain')}
                  multiline
                />
                <Caption>{t('spaceGrantInfo')}</Caption>
                <Load read={(signal) => api.providers(directory, signal)}>
                  {(providers) => (
                    <>
                      {providers.length === 0 && <Caption>{t('empty')}</Caption>}
                      {providers.map((p) => (
                        <Row
                          key={p.id}
                          label={p.name}
                          detail={t('spaceStored')}
                          checked={provider === p.id}
                          onPress={() => grant(p.id)}
                        />
                      ))}
                      <ActionButton
                        label={t('spaceCreate')}
                        icon="plus"
                        disabled={busy || !place || !name.trim() || !providers.some((p) => p.id === provider)}
                        onPress={() =>
                          run(async (signal) => {
                            await api.create(
                              {
                                directory,
                                name,
                                provider,
                                placeId,
                                machine: place?.machine,
                                changes,
                                domains: domains.split(/[\s,，]+/).filter(Boolean),
                              },
                              signal
                            );
                          })
                        }
                      />
                    </>
                  )}
                </Load>
              </>
            );
          }}
        </Load>
      )}
    </Card>
  );
}

function ApplySpace({
  entry,
  computer,
  busy,
  confirm,
}: Form & { entry: SpaceRow; confirm: (title: string, message: string, label: string, job: Job) => void }) {
  const { t } = useI18n();
  const api = computer.settings.spaceManager;
  const [changes, toggle] = useState(false);
  const [branch, rename] = useState(entry.name);
  return (
    <Load read={(signal) => api.inspect(entry, signal)}>
      {(data) => {
        const summary = t(
          !data.changedPaths ? 'spaceApplyNone' : data.changedPaths === 1 ? 'spaceApplySingle' : 'spaceApplyCount'
        )
          .replace('{count}', String(data.changedPaths))
          .replace('{size}', data.changedBytes + ' B');
        const asChanges = changes && data.changesRoute === 'open' && !data.newPathsUndecided && data.newPaths !== 0;
        return (
          <>
            <Caption>{summary}</Caption>
            {!!data.nestedRepositories.count && (
              <Caption>{t('spaceNested') + ' ' + data.nestedRepositories.paths.join(', ')}</Caption>
            )}
            {!!data.unmerged.count && <Caption>{t('spaceConflicts') + ' ' + data.unmerged.paths.join(', ')}</Caption>}
            {data.changesRoute === 'open' && !data.newPathsUndecided && data.newPaths !== 0 && (
              <Toggle label={t('spaceUncommitted')} value={asChanges} onChange={toggle} />
            )}
            {asChanges && data.newPaths !== null && (
              <Caption>
                {t(data.newPaths === 1 ? 'spaceOneNew' : 'spaceNewCount').replace('{count}', String(data.newPaths))}
              </Caption>
            )}
            {!asChanges && <Field label={t('spaceBranch')} value={branch} onChange={rename} />}
            <ActionButton
              label={t('spaceConfirm')}
              icon="check"
              disabled={busy || !data.changedPaths || !!data.unmerged.count || (!asChanges && !branch.trim())}
              onPress={() =>
                confirm(
                  t('spaceConfirm'),
                  [entry.projectDirectory, asChanges ? t('spaceUncommitted') : branch, summary].join('\n'),
                  t('spaceConfirm'),
                  async (signal) => {
                    const outcome = await api.apply(entry, data, asChanges ? undefined : branch, signal);
                    if (!signal.aborted)
                      Alert.alert(
                        outcome.status === 'nothing_to_apply'
                          ? t('spaceApplyNone')
                          : 'branch' in outcome
                          ? t('spaceApplied').replace('{branch}', outcome.branch)
                          : t(outcome.appliedPaths === 1 ? 'spaceAppliedSingle' : 'spaceAppliedFiles').replace(
                              '{count}',
                              String(outcome.appliedPaths)
                            )
                      );
                  }
                )
              }
            />
          </>
        );
      }}
    </Load>
  );
}

export function ArchivedChat({
  computer,
  item,
  restore,
}: {
  computer: Connection;
  item: HostSession;
  restore: () => void;
}) {
  const { t } = useI18n();
  const c = usePalette();
  const button = <Row label={t('restore')} icon="restore" onPress={restore} />;
  if (computer.workspace || computer.space) return button;
  return (
    <Load read={(signal) => computer.settings.spaceManager.archives(signal)}>
      {(archives) => {
        const archive = archives.find((row) => row.directory === item.directory);
        if (!archive) return button;
        return (
          <>
            <Caption>{t('spaceArchive').replace('{name}', archive.name)}</Caption>
            <Load read={(signal) => computer.api.history(item, signal)}>
              {(lines) =>
                lines.map((line) => (
                  <View key={line.id} style={{ padding: 12 }}>
                    <Info
                      label={line.kind === 'user' ? t('message') : t('agent')}
                      value={line.tools?.join(' · ') || ''}
                    />
                    <Text selectable style={{ color: c.ink }}>
                      {line.text || line.attachments?.map((a) => a.name).join(', ')}
                    </Text>
                  </View>
                ))
              }
            </Load>
          </>
        );
      }}
    </Load>
  );
}
