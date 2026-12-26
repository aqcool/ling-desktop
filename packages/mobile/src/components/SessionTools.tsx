import { GuestStatus } from './GuestStatus';
import { GuestActions, GuestView } from './ChatGuests';
import { GuestScope } from '@/lib/chatGuests';
import { useState, useEffect, useEffectEvent, useContext } from 'react';
import { Alert, View, Text } from 'react-native';
import { LeadDigest, Report } from './LeadDigest';
import { turnTasks, type HostSession, type HostSnapshot } from '../../../ui/src/lib/opencode/native-host';
import { openWorkflowQuestions, workflowQuestionPageId, canResumeWorkflowRun } from '../../../ui/src/lib/workflows/model';
import type { Connection } from '@/lib/hosts';
import { usePalette } from '@/lib/theme';
import { useI18n } from '@/lib/i18n';
import type { Run } from './ChatRequests';
import { useCopy, useOpenLink, linkFor, useExport } from '@/lib/chatActions';
import { ActionButton, Card, Caption, Field, Row, Sheet, Info } from './Controls';
import { Diff } from './ChatActions';
import { TeamOverview } from './TeamOverview';
import { Load } from './LivePanels';
import { Peek } from './ModelComparison';

type Props = {
  workflowId?: string;
  jump: (id: string) => void;
  host: Connection;
  current: HostSession;
  select: (item: HostSession) => void;
  data: HostSnapshot;
  run: Run;
  disabled: boolean;
  failed: boolean;
  close: () => void;
};
type WorkflowRun = Awaited<ReturnType<Connection['api']['workflows']>>[number];
function Workflow({
  row,
  apply,
  disabled,
}: {
  row: WorkflowRun;
  apply: (
    value: 'approve' | 'decline' | 'stop' | 'resume' | { key: string; choice: string | null; note: string }
  ) => void;
  disabled: boolean;
}) {
  const { t } = useI18n();
  const [notes, set] = useState<Record<string, string>>({});
  return (
    <Card>
      <Info label={row.name} value={row.state} />
      <Caption>{row.description}</Caption>
      {row.toolDisabled && <Info label={t('agentWorkflowToolEnabled')} value={t('disabled')} />}
      {row.phases.map((phase) => (
        <Caption key={phase}>
          {phase === row.currentPhase ? '● ' : ''}
          {phase}
        </Caption>
      ))}
      {row.agents.map((agent) => (
        <Info key={agent.key} label={agent.label} value={agent.state} />
      ))}
      {row.steps.map((step, i) => (
        <Info key={i} label={step.name} value={step.state} />
      ))}
      {(row.error || row.resultPreview) && <Caption>{row.error || row.resultPreview}</Caption>}
      {row.state === 'awaiting-approval' && (
        <>
          <Row label={t('allow')} disabled={disabled || row.toolDisabled} onPress={() => apply('approve')} />
          <Row label={t('deny')} disabled={disabled} onPress={() => apply('decline')} />
        </>
      )}
      {openWorkflowQuestions(row).map(({ key, question, choices }) => (
        <View key={key} style={{ padding: 10 }}>
          <Field
            label={question}
            value={notes[key] ?? ''}
            onChange={(note) => set({ ...notes, [key]: note })}
            multiline
          />
          {choices?.map((choice) => (
            <Row
              key={choice}
              label={choice}
              disabled={disabled || row.toolDisabled}
              onPress={() => apply({ key, choice, note: notes[key] ?? '' })}
            />
          ))}
          {!choices?.length && (
            <Row
              label={t('submitAnswer')}
              disabled={disabled || row.toolDisabled || !notes[key]?.trim()}
              onPress={() => apply({ key, choice: null, note: notes[key] })}
            />
          )}
        </View>
      ))}
      {(row.state === 'running' || row.state === 'waiting') && (
        <Row label={t('stop')} disabled={disabled} onPress={() => apply('stop')} />
      )}
      {canResumeWorkflowRun(row) && (
        <Row label={t('resume')} disabled={disabled || row.toolDisabled} onPress={() => apply('resume')} />
      )}
    </Card>
  );
}

function ContextUsage({ host, current, data, jump }: Pick<Props, 'host' | 'current' | 'data' | 'jump'>) {
  const { t } = useI18n();
  const [expanded, expand] = useState<string>();
  const tasks = turnTasks(data.lines);
  return (
    <>
      <Load read={(signal) => host.api.usage(current, signal)}>
        {(usage) => {
          const { window, cache, prompt } = usage;
          return (
            <>
              <Info label="Tokens" value={usage.estimatedTotal + ' / ' + window.limit} />
              <Info label={t('context')} value={window.measured + ' · ' + prompt.source} />
              <Info label={t('cacheRead')} value={String(cache.last.cacheRead)} />
              <Info label={t('cacheWrite')} value={String(cache.last.cacheWrite)} />
              {usage.buckets.map((b) => (
                <View key={b.id}>
                  <Row
                    label={b.id}
                    value={String(b.tokens)}
                    disabled={!b.items.length}
                    icon={expanded === b.id ? 'down' : 'next'}
                    onPress={() => expand(expanded === b.id ? undefined : b.id)}
                  />
                  {expanded === b.id &&
                    b.items.map((item, i) => {
                      const message = item.ref?.messageID;
                      return (
                        <Row
                          key={item.id + '-' + i}
                          label={item.label}
                          detail={item.ref?.source || item.ref?.toolName || item.ref?.name}
                          value={String(item.tokens)}
                          disabled={!message}
                          link={!!message}
                          onPress={() => message && jump(message)}
                        />
                      );
                    })}
                </View>
              ))}
              {(
                [
                  ['systemPrompt', prompt.system],
                  ['tools', prompt.tools],
                ] as const
              ).map(([key, parts]) =>
                parts.length ? (
                  <View key={key}>
                    <Row
                      label={t(key)}
                      value={String(parts.length)}
                      icon={expanded === key ? 'down' : 'next'}
                      onPress={() => expand(expanded === key ? undefined : key)}
                    />
                    {expanded === key &&
                      parts.map((part, index) => (
                        <Info
                          key={index}
                          label={[part.label, part.source].filter(Boolean).join(' · ')}
                          value={String(part.tokens)}
                        />
                      ))}
                  </View>
                ) : null
              )}
            </>
          );
        }}
      </Load>
      {!!tasks.length && (
        <Card>
          <Caption>{t('todo')}</Caption>
          {tasks.map((task, i) => (
            <Info
              key={i}
              label={task.content}
              value={t(
                task.status === 'completed' ? 'completed' : task.status === 'in_progress' ? 'running' : 'pending'
              )}
            />
          ))}
        </Card>
      )}
      <Row
        label={t('mcp')}
        icon={expanded === 'services' ? 'down' : 'next'}
        onPress={() => expand(expanded === 'services' ? undefined : 'services')}
      />
      {expanded === 'services' && (
        <Load read={(signal) => host.api.inventory(current.directory, 'mcp', signal)}>
          {(services) =>
            services.length ? (
              services.map((s) => <Info key={s.name} label={s.name} value={s.detail} />)
            ) : (
              <Caption>{t('noResults')}</Caption>
            )
          }
        </Load>
      )}
    </>
  );
}

export function SessionTools({ workflowId, host, current, select, run, disabled, failed, data, close, jump }: Props) {
  const { t } = useI18n();
  const copy = useCopy();
  const share = useExport();
  const { guests } = useContext(GuestScope);
  const c = usePalette();
  const { api } = host;
  const openLink = useOpenLink();
  const [objective, edit] = useState('');
  const [budget, setBudget] = useState('');
  const [revision, reload] = useState(0);
  const [section, show] = useState<string | undefined>(workflowId ? 'workflows' : undefined);

  const idle = data.active === false && !disabled;
  const sections = [
    'context',
    'changes',
    'subagent',
    'shells',
    'activity',
    'compare',
    'team',
    'review',
    'workflows',
    'goal',
    ...(!host.workspace && !host.space ? (['warming', 'move'] as const) : []),
  ] as const;
  const apply = (work: Parameters<Run>[0]) =>
    void run(async (item, signal) => {
      await work(item, signal);
      if (!signal.aborted) reload((n) => n + 1);
    });
  const confirm = (label: string, work: Parameters<Run>[0]) =>
    Alert.alert(label, current.title ?? current.id, [
      { text: t('cancel'), style: 'cancel' },
      { text: t('confirm'), onPress: () => apply(work) },
    ]);
  const goal = current.goal;
  return (
    <>
      {failed && <Caption>{t('actionFailed')}</Caption>}
      <Report session={current} />
      <Row
        icon="check"
        label={t(current.links?.work?.state === 'open' ? 'markDone' : 'trackWork')}
        disabled={disabled}
        onPress={() => apply((item, signal) => api.work(item, current.links?.work?.state !== 'open', signal))}
      />
      {current.tokens && (
        <Card>
          <Info label={t('reasoning')} value={String(current.tokens.reasoning)} />
          <Info
            label={t('preserveCache')}
            value={'↓ ' + current.tokens.cache.read + ' ↑ ' + current.tokens.cache.write}
          />
        </Card>
      )}
      {data.active && (
        <Row
          icon="move"
          label={t('backgroundAction')}
          disabled={disabled}
          onPress={() => apply((item, signal) => api.manage(item, 'background', signal))}
        />
      )}
      <Card>
        {sections.map((key) => (
          <View key={key}>
            <Row
              label={t(key)}
              value={key === 'goal' ? goal?.status : undefined}
              icon={section === key ? 'down' : 'next'}
              onPress={() => show(section === key ? undefined : key)}
            />
            {section === key && (
              <View style={{ padding: 12, gap: 8 }} key={revision}>
                {key === 'activity' &&
                  guests.map((guest) =>
                    guest.statusSource ? (
                      <GuestStatus
                        key={JSON.stringify([
                          guest.id,
                          guest.storageId,
                          guest.version,
                          guest.revision,
                          current.id,
                          current.directory,
                        ])}
                        api={api}
                        guest={guest}
                        session={current}
                        disabled={disabled}
                      />
                    ) : guest.statusEntry ? (
                      <View key={guest.id}>
                        <Caption>{guest.statusTitle ?? guest.name}</Caption>
                        <GuestView
                          api={api}
                          session={current}
                          guest={guest}
                          entry={guest.statusEntry}
                          status
                          disabled={disabled}
                        />
                      </View>
                    ) : null
                  )}
                {key === 'activity' && (
                  <Load read={(signal) => api.jobs(current, signal)}>
                    {(rows) =>
                      rows.length ? (
                        rows.map((job) => (
                          <Row
                            key={job.id}
                            label={job.title || job.kind}
                            detail={new Date(job.time.started).toLocaleString()}
                            value={t('stop')}
                            disabled={disabled}
                            onPress={() =>
                              confirm(t('stop') + ' · ' + (job.title || job.kind), (item, signal) =>
                                api.stopJob(item, job.id, signal)
                              )
                            }
                          />
                        ))
                      ) : (
                        <Caption>{t('noWork')}</Caption>
                      )
                    }
                  </Load>
                )}
                {key === 'team' && (
                  <>
                    {!current.parentID && !current.readOnly && !current.links?.kind && !current.revert && (
                      <Row
                        label={t(current.links?.lead ? 'stopLead' : 'makeLead')}
                        disabled={!idle}
                        onPress={() =>
                          confirm(t(current.links?.lead ? 'stopLead' : 'makeLead'), (item, signal) =>
                            api.setLead(item, !current.links?.lead, signal)
                          )
                        }
                      />
                    )}
                    {current.links?.lead && (
                      <Load read={(signal) => api.leadBrief(current, signal)}>
                        {({ brief }) => (
                          <>
                            <Caption>{t('leadBrief')}</Caption>
                            <Text selectable style={{ color: c.ink }}>
                              {brief?.trim() || t('leadBriefEmpty')}
                            </Text>
                          </>
                        )}
                      </Load>
                    )}
                    {current.links?.lead && (
                      <TeamOverview
                        key={current.id}
                        item={current}
                        api={api}
                        open={(id) =>
                          void run(async (_, signal) => {
                            const target = await api.lookup(id, signal);
                            if (!signal.aborted) select(target);
                          })
                        }
                      />
                    )}
                    {current.digest && (
                      <LeadDigest
                        host={host}
                        digest={current.digest}
                        disabled={disabled}
                        open={(id) =>
                          void run(async (_, signal) => {
                            const target = await api.lookup(id, signal);
                            if (!signal.aborted) select(target);
                          })
                        }
                        send={(reply) =>
                          confirm(t('submitAnswer'), (item, signal) => api.leadAnswer(item, reply, signal))
                        }
                      />
                    )}
                    {!current.links?.lead && (
                      <Load read={(signal) => api.list(signal)}>
                        {(page) => {
                          const leads = page.items.filter((row) => row.links?.lead && row.id !== current.id);
                          return leads.length ? (
                            leads.map((lead) => (
                              <Row
                                key={lead.id}
                                label={lead.title || lead.id}
                                value={t('transfer')}
                                disabled={disabled}
                                onPress={() =>
                                  confirm(t('transfer') + ' · ' + (lead.title || lead.id), (item, signal) =>
                                    api.handover(item, lead, signal)
                                  )
                                }
                              />
                            ))
                          ) : (
                            <Caption>{t('noResults')}</Caption>
                          );
                        }}
                      </Load>
                    )}
                  </>
                )}
                {key === 'context' && (
                  <>
                    <ContextUsage host={host} current={current} data={data} jump={jump} />
                    <Row
                      label={t('compactChat')}
                      disabled={!idle}
                      onPress={() => confirm(t('compactChat'), (item, signal) => api.manage(item, 'compact', signal))}
                    />
                  </>
                )}
                {key === 'changes' && <Diff api={api} item={current} />}
                {key === 'subagent' && (
                  <Load read={(signal) => api.related(current, signal)}>
                    {({ parent, children }) => (
                      <>
                        {parent && <Row icon="back" label={parent.title || parent.id} onPress={() => select(parent)} />}
                        {children.map((row) => (
                          <Row
                            key={row.id}
                            label={row.title || row.id}
                            detail={row.agent}
                            value={row.outcome}
                            link
                            onPress={() => select(row)}
                          />
                        ))}
                        {!children.length && !parent && <Caption>{t('noResults')}</Caption>}
                      </>
                    )}
                  </Load>
                )}
                {key === 'shells' && (
                  <Load read={(signal) => api.shells(current, signal)}>
                    {(rows) =>
                      rows.length ? (
                        rows.map((row) => (
                          <Row
                            key={row.id}
                            label={row.command}
                            disabled={disabled}
                            value={t('stop')}
                            onPress={() =>
                              confirm(t('stop') + ' · ' + row.command, (item, signal) =>
                                api.stopShell(item, row.id, signal)
                              )
                            }
                          />
                        ))
                      ) : (
                        <Caption>{t('noWork')}</Caption>
                      )
                    }
                  </Load>
                )}
                {key === 'review' && (
                  <>
                    <Load read={(signal) => api.reviews(current, signal)}>
                      {(rows) => (
                        <>
                          {rows.map((row) => {
                            const connected =
                              row.originalSessionID === current.id ? row.reviewSessionID : row.originalSessionID;
                            const label = row.status === 'running' ? t('stop') : t('dismissReview');
                            return (
                              <Card key={row.originalSessionID}>
                                <Row
                                  label={t(statuses[row.status])}
                                  detail={[row.step, row.error, row.dispute].filter(Boolean).join(' · ')}
                                  value={row.round + '/' + row.maxRounds}
                                  link
                                  disabled={disabled}
                                  onPress={() =>
                                    apply(async (item, signal) => {
                                      const target = await api.lookup(connected, signal);
                                      if (target.directory !== item.directory) throw new Error('Review moved');
                                      if (!signal.aborted) select(target);
                                    })
                                  }
                                />
                                <Row
                                  label={label}
                                  disabled={disabled}
                                  onPress={() => confirm(label, (item, signal) => api.stopReview(item, row, signal))}
                                />
                              </Card>
                            );
                          })}
                          {!rows.some((row) => row.status === 'running') &&
                            !current.parentID &&
                            !current.readOnly &&
                            !current.revert &&
                            current.links?.kind !== 'btw' &&
                            current.links?.kind !== 'review' && (
                              <Row
                                label={t('autoReview')}
                                detail={current.model?.id ?? t('model')}
                                disabled={!idle || !current.model}
                                onPress={() => confirm(t('autoReview'), api.startReview)}
                              />
                            )}
                        </>
                      )}
                    </Load>
                    {!host.workspace && (
                      <Load read={(signal) => api.watches(current, signal)}>
                        {(rows) =>
                          rows.map((row) => {
                            const label = watchStatus[row.status];
                            return (
                              <Card key={row.url}>
                                <Row
                                  label={'#' + row.number + ' ' + row.title}
                                  detail={label ? t(label) : row.url}
                                  link
                                  onPress={() => openLink(row.url)}
                                />
                                <Row
                                  label={t('prStop')}
                                  disabled={disabled}
                                  onPress={() =>
                                    confirm(t('prStop'), (item, signal) =>
                                      api.stopWatch(item, row.url, row.startedAt, signal)
                                    )
                                  }
                                />
                              </Card>
                            );
                          })
                        }
                      </Load>
                    )}
                  </>
                )}
                {key === 'workflows' && (
                  <Load read={(signal) => api.workflows(current, signal)}>
                    {(rows) =>
                      rows.length ? (
                        [...rows]
                          .sort((a, b) => Number(b.id === workflowId) - Number(a.id === workflowId))
                          .map((row) => (
                            <Workflow
                              key={row.id}
                              row={row}
                              disabled={disabled}
                              apply={(value) => apply((item, signal) => api.workflow(item, row, value, signal))}
                            />
                          ))
                      ) : (
                        <Caption>{t('noWork')}</Caption>
                      )
                    }
                  </Load>
                )}
                {key === 'goal' && (
                  <>
                    {goal && (
                      <>
                        <Load read={(signal) => api.objective(current, signal)}>
                          {(content) => (
                            <Text selectable style={{ color: c.ink }}>
                              {content}
                            </Text>
                          )}
                        </Load>
                        <Caption>
                          {goal.statusReason} · {goal.turnsUsed} · {goal.tokensUsed} / {goal.tokenBudget ?? '∞'}
                        </Caption>
                      </>
                    )}
                    {goal && goal.status !== 'complete' ? (
                      <>
                        <Row
                          label={t(goal.status === 'active' ? 'pause' : 'resume')}
                          disabled={disabled}
                          onPress={() =>
                            apply((item, signal) =>
                              api.goal(item, goal.status === 'active' ? 'paused' : 'active', signal)
                            )
                          }
                        />
                        <Row
                          label={t('done')}
                          disabled={disabled}
                          onPress={() => confirm(t('done'), (item, signal) => api.goal(item, 'complete', signal))}
                        />
                      </>
                    ) : (
                      <>
                        <Field label={t('goal')} value={objective} onChange={edit} multiline maxLength={5000} />
                        <Field label={t('budget') + ' · Tokens'} value={budget} onChange={setBudget} />
                        <ActionButton
                          label={t('save')}
                          icon="check"
                          disabled={
                            disabled ||
                            !objective.trim() ||
                            (!!budget && (!Number.isSafeInteger(Number(budget)) || Number(budget) < 1))
                          }
                          onPress={() =>
                            apply((item, signal) =>
                              api.goal(
                                item,
                                { objective: objective.trim(), tokenBudget: budget ? Number(budget) : null },
                                signal
                              )
                            )
                          }
                        />
                      </>
                    )}
                  </>
                )}
                {key === 'warming' && (
                  <Load read={(signal) => api.warming(current, signal)}>
                    {(warm) => (
                      <Row
                        label={t(warm ? 'stopWarm' : 'keepWarm')}
                        disabled={disabled}
                        onPress={() =>
                          apply(async (item, signal) => {
                            await api.warming(item, signal, !warm);
                          })
                        }
                      />
                    )}
                  </Load>
                )}
                {key === 'compare' && (
                  <Load read={(signal) => api.list(signal)}>
                    {(page) => <CompareList host={host} current={current} rows={page.items} select={select} />}
                  </Load>
                )}
                {key === 'move' && (
                  <MoveTargets
                    api={api}
                    current={current}
                    disabled={!idle}
                    move={(dir) =>
                      confirm(t('move') + ' · ' + dir, async (item, signal) => {
                        const moved = await api.move(item, dir, signal);
                        if (!signal.aborted) select(moved);
                      })
                    }
                  />
                )}
                <Row label={t('refresh')} icon="reconnect" onPress={() => reload((n) => n + 1)} />
              </View>
            )}
          </View>
        ))}
      </Card>
      <Card>
        <GuestActions session={current} close={close} />
        <Row label={t('copy') + ' ID'} value={current.id} onPress={() => void copy(current.id)} />
        <Row label={t('copyLink')} onPress={() => void copy(linkFor(current))} />
        <Row
          label={t('exportMarkdown')}
          disabled={disabled}
          onPress={() =>
            void run(async (item, signal) => {
              const lines = await api.history(item, signal);
              if (!signal.aborted) await share(item, lines);
            })
          }
        />
        <Row
          label={t('delete')}
          disabled={!idle}
          onPress={() =>
            confirm(t('delete'), async (item, signal) => {
              await api.manage(item, 'remove', signal);
              if (signal.aborted) return;
              host.drafts.write(item.id, '', []);
              host.positions.delete(item.id);
              host.pinnedSessions.delete(item.id);
              host.saveLibrary();
              close();
              select(host.blank(item.directory));
            })
          }
        />
      </Card>
    </>
  );
}
function CompareList({
  host,
  current,
  rows,
  select,
}: {
  host: Connection;
  current: HostSession;
  rows: HostSession[];
  select: Props['select'];
}) {
  const [other, pick] = useState<HostSession>();
  return other ? (
    <Peek host={host} item={other} select={select} />
  ) : (
    <>
      {rows
        .filter((row) => row.id !== current.id)
        .map((row) => (
          <Row key={row.id} label={row.title || row.id} link onPress={() => pick(row)} />
        ))}
    </>
  );
}

const statuses = {
  running: 'reviewRunning',
  clean: 'reviewClean',
  limit: 'reviewLimit',
  disputed: 'reviewDisputed',
  stopped: 'reviewStopped',
  failed: 'reviewFailed',
} as const;
const watchStatus = {
  unknown: undefined,
  open: undefined,
  passed: 'prPassed',
  failed: 'prFailed',
  waking: 'prWaking',
  pending: 'prPending',
} as const;

export function LiveWork({
  host,
  current,
  run,
  select,
  disabled,
  data,
  waiting,
  clear,
  refreshPending,
}: Pick<Props, 'host' | 'current' | 'run' | 'select' | 'disabled' | 'data'> & {
  waiting?: string;
  clear: () => void;
  refreshPending?: () => void;
}) {
  const { api } = host;
  const { t } = useI18n();
  const open = useOpenLink();
  const [rows, update] = useState<{
    reviews: Awaited<ReturnType<typeof api.reviews>>;
    watches: Awaited<ReturnType<typeof api.watches>>;
    workflows: WorkflowRun[];
  }>({ reviews: [], watches: [], workflows: [] });
  const [failed, fail] = useState(false);
  const [revision, reload] = useState(0);
  const refresh = () => reload((n) => n + 1);
  const loadWork = useEffectEvent((signal: AbortSignal) =>
    Promise.allSettled([
      api.reviews(current, signal),
      host.workspace ? [] : api.watches(current, signal),
      api.workflows(current, signal),
    ])
  );
  const syncPending = useEffectEvent((workflows: WorkflowRun[]) => {
    if (!refreshPending) return;
    const next = workflows.flatMap((row) => openWorkflowQuestions(row).map((q) => workflowQuestionPageId(row, q.key)));
    const known = data.waiting.filter((row) => row.id.startsWith('workflow:'));
    if (known.length !== next.length || known.some((row) => !next.includes(row.id))) refreshPending();
  });
  const scope = data.waiting.map((w) => w.id).join(',');
  const workflowCall =
    host.workspace &&
    data.lines
      .flatMap(
        (line) =>
          line.parts?.flatMap((part) =>
            part.type === 'tool' && part.name === 'ling_workflow' ? [part.id + ':' + part.state.status] : []
          ) ?? []
      )
      .join(',');
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function read() {
      const [reviews, watches, workflows] = await loadWork(signal);
      if (signal.aborted) return;
      fail([reviews, watches, workflows].some((r) => r.status === 'rejected'));
      if (host.workspace && workflows.status === 'fulfilled') syncPending(workflows.value);
      update((old) => ({
        reviews: reviews.status === 'fulfilled' ? reviews.value : old.reviews,
        watches: watches.status === 'fulfilled' ? watches.value : old.watches,
        workflows: workflows.status === 'fulfilled' ? workflows.value : old.workflows,
      }));
      if (
        (reviews.status === 'fulfilled' && reviews.value.some((r) => r.status === 'running')) ||
        (watches.status === 'fulfilled' && watches.value.length) ||
        (workflows.status === 'fulfilled' &&
          workflows.value.some((r) => ['running', 'waiting', 'awaiting-approval'].includes(r.state)))
      )
        timer = setTimeout(read, 10000);
    }
    void read();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [
    api, current.id, current.directory, current.links?.reviewSessionID,
    data.active, scope, revision, waiting, workflowCall, host.workspace,
  ]);
  const workflows = rows.workflows.filter((r) => ['running', 'waiting', 'awaiting-approval'].includes(r.state));
  const selected =
    waiting &&
    workflows.find((r) => openWorkflowQuestions(r).some((q) => workflowQuestionPageId(r, q.key) === waiting));
  const render = (row: WorkflowRun) => (
    <Workflow
      key={row.id}
      row={row}
      disabled={disabled}
      apply={(action) =>
        void run(async (item, signal) => {
          await api.workflow(item, row, action, signal);
          if (!signal.aborted) {
            refresh();
            clear();
          }
        })
      }
    />
  );
  if (waiting)
    return (
      <Sheet title={t('workflows')} close={clear}>
        {selected ? render(selected) : <Row label={t('refresh')} onPress={refresh} />}
      </Sheet>
    );
  return (
    <>
      {failed && <Row label={t('refresh')} detail={t('loadFailed')} onPress={refresh} />}
      {rows.reviews.map((r) => (
        <Row
          key={r.reviewSessionID}
          icon="next"
          label={t(statuses[r.status])}
          value={r.round + '/' + r.maxRounds}
          detail={r.error || r.dispute || r.step}
          disabled={disabled}
          onPress={() =>
            void run(async (item, signal) => {
              const other = await api.lookup(
                r.originalSessionID === item.id ? r.reviewSessionID : r.originalSessionID,
                signal
              );
              if (other.directory !== item.directory) throw new Error('Review moved');
              if (!signal.aborted) select(other);
            })
          }
        />
      ))}
      {rows.watches.map((w) => {
        const label = watchStatus[w.status];
        return (
          <Row
            key={w.url}
            label={'#' + w.number + ' ' + w.title}
            detail={label ? t(label) : w.url}
            link
            onPress={() => open(w.url)}
          />
        );
      })}
      {workflows.map(render)}
    </>
  );
}

export function MoveTargets({
  api,
  current,
  disabled,
  move,
}: {
  api: Connection['api'];
  current: HostSession;
  disabled: boolean;
  move: (dir: string) => void;
}) {
  const [moveProject, expandProject] = useState<string>();
  return (
    <Load read={(signal) => api.folders(signal)}>
      {(folders) => {
        const target = (dir: string) =>
          dir === current.directory ? null : (
            <Row
              key={dir}
              icon="move"
              label={dir}
              disabled={disabled || !!current.parentID || !!current.readOnly || !!current.revert}
              onPress={() => move(dir)}
            />
          );
        return folders.map((root) => (
          <View key={root}>
            <Row
              label={root}
              icon={moveProject === root ? 'down' : 'folder'}
              onPress={() => expandProject(root === moveProject ? undefined : root)}
            />
            {moveProject === root && (
              <>
                {target(root)}
                <Load read={(signal) => api.worktrees(root, signal)}>
                  {(trees) => trees.filter((tree) => tree.directory !== root).map((tree) => target(tree.directory))}
                </Load>
              </>
            )}
          </View>
        ));
      }}
    </Load>
  );
}
