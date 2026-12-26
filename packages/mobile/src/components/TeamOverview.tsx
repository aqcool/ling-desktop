import { useEffect, useEffectEvent, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import type { HostSession, NativeHost } from '../../../ui/src/lib/opencode/native-host';
import { useI18n } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';
import { Caption, Info, Row, Toggle } from './Controls';
import { Load } from './LivePanels';
import { useChange } from './useChange';

type Props = { api: NativeHost; item: HostSession; open: (id: string) => void };
type Overview = Awaited<ReturnType<NativeHost['leadOverview']>>;
type Records = Pick<Overview, 'evidence' | 'squads' | 'decisions'>;
type Squad = Records['squads'][number];

function SquadQueue({ api, item, open, squad }: Props & { squad: Squad }) {
  const { t } = useI18n();
  const [expanded, expand] = useState(false);
  const [selected, select] = useState<string>();
  const request = { sessionId: item.id, squadId: squad.squadId, revision: squad.revision };
  const c = usePalette();
  return (
    <>
      <Row
        label={squad.goal}
        icon={expanded ? 'down' : 'next'}
        value={squad.done + ' / ' + squad.total}
        detail={
          t('leadSquad') +
          ' · ' +
          squad.state +
          ' · ' +
          t('running') +
          ' ' +
          squad.running +
          ' · ' +
          t('leadWait') +
          ' ' +
          squad.blocked
        }
        onPress={() => expand(!expanded)}
      />
      {expanded && (
        <Load key={squad.revision} read={(signal) => api.squad(item, signal, request, selected)}>
          {(queue) =>
            queue.tasks.length ? (
              queue.tasks.map((task) => {
                const detail = queue.details?.key === task.key ? queue.details : null;
                return (
                  <View key={task.key} style={{ paddingHorizontal: 10 }}>
                    <Row
                      label={task.brief}
                      icon={selected === task.key ? 'down' : 'next'}
                      detail={[task.role, task.state, task.model, task.machine, task.question, ...task.waiting]
                        .filter(Boolean)
                        .join(' · ')}
                      onPress={() => select(selected === task.key ? undefined : task.key)}
                    />
                    {selected === task.key && (
                      <Load
                        read={(signal) =>
                          detail ? Promise.resolve(detail) : api.squadTask(item, signal, queue, task.key)
                        }
                      >
                        {(row) => (
                          <>
                            <Text style={{ color: c.ink }} selectable>
                              {[row.brief, row.acceptance, row.question, row.answer, row.summary]
                                .filter(Boolean)
                                .join('\n')}
                            </Text>
                            {!!row.dependsOn.length && (
                              <Info label={t('leadDepends')} value={row.dependsOn.join(', ')} />
                            )}
                            {!!row.resources.length && (
                              <Info label={t('leadResources')} value={row.resources.join(', ')} />
                            )}
                            {!!row.evidence?.length && (
                              <>
                                <Caption>{t('leadEvidence')}</Caption>
                                <Text style={{ color: c.ink }} selectable>
                                  {row.evidence.join('\n')}
                                </Text>
                              </>
                            )}
                            {task.sessionId && !task.machineId && !task.machine && (
                              <Row label={t('agent')} value={task.sessionId} onPress={() => open(task.sessionId!)} />
                            )}
                          </>
                        )}
                      </Load>
                    )}
                  </View>
                );
              })
            ) : (
              <Caption>{t('noResults')}</Caption>
            )
          }
        </Load>
      )}
    </>
  );
}

function Decisions({
  api,
  item,
  rows,
  before,
}: Pick<Props, 'api' | 'item'> & { rows: Records['decisions']; before?: number | null }) {
  const { t } = useI18n();
  const [more, expand] = useState(false);
  const c = usePalette();
  return (
    <>
      {rows.map((row) => (
        <View key={row.id}>
          <Caption>
            {row.topic} · {new Date(row.at).toLocaleString()}
          </Caption>
          <Text selectable style={{ color: c.ink, textDecorationLine: row.supersededBy ? 'line-through' : 'none' }}>
            {[row.decision, row.reason, row.note].filter(Boolean).join('\n')}
          </Text>
        </View>
      ))}
      {before != null &&
        (more ? (
          <Load key={before} read={(signal) => api.leadHistory(item, signal, before)}>
            {(page) => <Decisions api={api} item={item} rows={page.decisions} before={page.nextBefore} />}
          </Load>
        ) : (
          <Row label={t('more')} onPress={() => expand(true)} />
        ))}
    </>
  );
}

function Results({ page, ...props }: Props & { page: Records & { nextBefore?: number | null } }) {
  const { t } = useI18n();
  const c = usePalette();
  return (
    <>
      {page.squads.map((squad) => (
        <SquadQueue key={squad.squadId} {...props} squad={squad} />
      ))}
      {!!page.evidence.length && <Caption>{t('leadEvidence')}</Caption>}
      {page.evidence.map((row) => (
        <View key={row.id}>
          {row.sessionId && !row.machineId && !row.machine ? (
            <Row label={row.title || t('agent')} value={row.state} onPress={() => props.open(row.sessionId!)} />
          ) : (
            <Caption>{[row.title, row.machine, row.state].filter(Boolean).join(' · ')}</Caption>
          )}
          <Text selectable style={{ color: c.ink }}>
            {row.text}
          </Text>
        </View>
      ))}
      {!!page.decisions.length && <Caption>{t('leadDecisions')}</Caption>}
      <Decisions {...props} rows={page.decisions} before={page.nextBefore} />
    </>
  );
}

export function TeamOverview(props: Props) {
  const { api, item, open } = props;
  const { t, code } = useI18n();
  const c = usePalette();
  const [page, set] = useState<Overview>();
  const [direction, choose] = useState<string>();
  const [failed, fail] = useState(false);
  const [revision, reload] = useState(0);
  const { run, busy, error } = useChange();
  const readOverview = useEffectEvent((signal: AbortSignal) => api.leadOverview(item, signal, code));
  useEffect(() => {
    if (busy) return;
    const controller = new AbortController();
    const { signal } = controller;
    let reading = false;
    async function refresh() {
      if (reading || AppState.currentState !== 'active') return;
      reading = true;
      try {
        const result = await readOverview(signal);
        if (!signal.aborted) {
          set(result);
          fail(false);
        }
      } catch {
        if (!signal.aborted) fail(true);
      } finally {
        reading = false;
      }
    }
    void refresh();
    const timer = setInterval(refresh, 10000);
    const subscription = AppState.addEventListener('change', () => void refresh());
    return () => {
      clearInterval(timer);
      controller.abort();
      subscription.remove();
    };
  }, [api, item.id, item.directory, code, busy, revision]);
  const change = (value: boolean | 'refresh') =>
    void run(
      async (signal) => {
        const next = await api.leadOverview(item, signal, code, value);
        if (!signal.aborted) set(next);
      },
      () => reload((v) => v + 1)
    );
  return (
    <>
      {error}
      {failed && <Row icon="reconnect" label={t('loadFailed')} onPress={() => reload((v) => v + 1)} />}
      {page && (
        <>
          <Row
            label={t('overview')}
            icon="reconnect"
            disabled={busy || page.refresh.running || !!item.readOnly || (page.refresh.nextAllowedAt ?? 0) > Date.now()}
            value={page.refresh.running ? t('running') : t('refresh')}
            onPress={() => change('refresh')}
          />
          {(page.stale || page.summaryOutdated || page.refresh.error || page.strategy.error) && (
            <Caption>{t('leadStale')}</Caption>
          )}
          {!!page.summary && (
            <Text selectable style={{ color: c.ink }}>
              {page.summary}
            </Text>
          )}
          {page.stats && (
            <Info
              label={t('leadActive').replace('{active}', String(page.stats.activeAgents))}
              value={String(page.stats.agents)}
            />
          )}
          <Toggle
            label={t('leadReview')}
            value={page.strategy.enabled}
            disabled={busy || !!item.readOnly}
            onChange={change}
          />
          {!!page.directions?.length && <Caption>{t('leadDirections')}</Caption>}
          {page.directions?.map((row) => (
            <View key={row.id}>
              <Row
                label={row.title}
                detail={row.line}
                icon={direction === row.id ? 'down' : 'next'}
                onPress={() => choose(direction === row.id ? undefined : row.id)}
              />
              {direction === row.id && (
                <Load key={row.updatedAt} read={(signal) => api.leadDirection(item, signal, row.id)}>
                  {(full) => (
                    <>
                      {!!full.goal && <Caption>{full.goal}</Caption>}
                      {!!full.results.length && (
                        <Text selectable style={{ color: c.ink }}>
                          {full.results.join('\n')}
                        </Text>
                      )}
                      {full.sessions.map((agent) =>
                        agent.machineId ? (
                          <Caption key={agent.machineId + agent.sessionId}>{agent.title || agent.sessionId}</Caption>
                        ) : (
                          <Row
                            key={agent.sessionId}
                            label={agent.title || agent.sessionId}
                            onPress={() => open(agent.sessionId)}
                          />
                        )
                      )}
                      <Results {...props} page={full} />
                    </>
                  )}
                </Load>
              )}
            </View>
          ))}
          <Results {...props} page={page} />
        </>
      )}
    </>
  );
}
