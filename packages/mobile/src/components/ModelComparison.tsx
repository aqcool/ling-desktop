import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Text, View } from 'react-native';
import { uuid } from 'expo';
import { isAutoModel } from '../../../ui/src/lib/routing/autoModel';
import type {
  HostModel,
  ChatLine,
  HostSession,
  PromptAttachment,
  HostSnapshot,
} from '../../../ui/src/lib/opencode/native-host';
import { FusionGate } from '../../../ui/src/lib/opencode/native-runs';
import { ascendingId } from '../../../ui/src/lib/opencode/ids';
import type { Connection } from '@/lib/hosts';
import { restoreParts } from '@/lib/chatFiles';
import { useI18n } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';
import { ActionButton, Caption, Card, Row, Sheet, Search, Field, Info, Toggle } from './Controls';
import { Load } from './LivePanels';

export function Peek({
  host,
  item,
  select,
}: {
  host: Connection;
  item: HostSession;
  select: (item: HostSession) => void;
}) {
  const { t } = useI18n();
  const c = usePalette();
  const [revision, reload] = useState(0);
  const [data, set] = useState<HostSnapshot>();
  const [failed, fail] = useState(false);
  const [visible, show] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => show(state === 'active'));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!visible) return;
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const next = await host.api.read(item, ctrl.signal, 30);
        if (ctrl.signal.aborted) return;
        if (next.issues.includes('history')) throw new Error('History unavailable');
        set(next);
        fail(false);
        if (next.active || !next.current.outcome || next.requests.length || next.forms.length)
          timer = setTimeout(read, 3000);
      } catch {
        if (!ctrl.signal.aborted) fail(true);
      }
    }
    void read();
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [item, host, revision, visible]);
  return (
    <Card>
      <Row label={item.title || item.id} detail={item.model?.id} link onPress={() => select(item)} />
      {failed && <Caption>{t('loadFailed')}</Caption>}
      {!failed && !data && <ActivityIndicator />}
      {data && (
        <View style={{ padding: 12, gap: 8 }}>
          {data.lines.slice(-5).map((line) => (
            <Text selectable key={line.id} style={{ color: line.kind === 'user' ? c.muted : c.ink }}>
              {line.text || line.tools?.join(' · ')}
            </Text>
          ))}
          {data.active && <Caption>{t('running')}</Caption>}
          {!!data.issues.length && <Caption>{t('loadFailed')}</Caption>}
        </View>
      )}
      <Row icon="reconnect" label={t('refresh')} onPress={() => reload((n) => n + 1)} />
    </Card>
  );
}

type Variant = { text: string; models: HostModel[] };
type Source = { session: HostSession; messageID: string };
type Result = { model: HostModel; messageID?: string; session?: HostSession; failed?: boolean };
type Comparison = {
  host: Connection;
  item: HostSession;
  line?: ChatLine;
  draft?: { text: string; attachments: PromptAttachment[] };
  close: () => void;
  select: (item: HostSession) => void;
};

function sameModel(a: HostModel, b: HostModel) {
  return a.id === b.id && a.providerID === b.providerID && a.variant === b.variant;
}

export function ModelComparison({ host, item, line, draft, close, select }: Comparison) {
  const { t } = useI18n();
  const [query, filter] = useState('');
  const [groups, setGroups] = useState<Variant[]>([{ text: line?.text ?? draft?.text ?? '', models: [] }]);
  const [active, show] = useState(0);
  const [results, update] = useState<Result[]>([]);
  const [judge, setJudge] = useState<HostModel>();
  const [trees, setTrees] = useState(false);
  const [automatic, setAutomatic] = useState(false);
  const [context, setContext] = useState(0);
  const [launching, setLaunching] = useState(false);
  const [fusing, setFusing] = useState(false);
  const [chooseJudge, pickJudge] = useState(false);
  const [omitted, omit] = useState<string[]>([]);
  const controller = useRef<AbortController | null>(null);
  const base = useRef<string | undefined>(undefined);
  const attached = useRef(true);
  const monitor = useRef<AbortController | null>(null);
  useEffect(() => {
    attached.current = true;
    return () => {
      attached.current = false;
      if (controller.current && !host.runs.has(controller.current)) controller.current.abort();
    };
  }, [host]);
  const current = groups[active];
  const change = (patch: Partial<Variant>) =>
    setGroups((rows) => rows.map((g, i) => (i === active ? { ...g, ...patch } : g)));
  const runs = groups.flatMap((group, gi) =>
    group.models.map((model, i) => ({
      model,
      text: group.text.trim(),
      runGroup: groups.length > 1 ? 'g' + (gi + 1) : undefined,
      index: group.models.slice(0, i + 1).filter((m) => m.id === model.id && m.providerID === model.providerID).length,
    }))
  );
  const stopAuto = () => {
    monitor.current?.abort();
    monitor.current = null;
    if (controller.current) host.runs.delete(controller.current);
    if (attached.current) setAutomatic(false);
  };
  const start = async () => {
    if (controller.current) return;
    const parts = line ? restoreParts(line, item.directory) : draft?.attachments;
    if (!parts) return Alert.alert(t('actionFailed'));
    const ctrl = new AbortController();
    controller.current = ctrl;
    const { signal } = ctrl;
    setLaunching(true);
    try {
      if (trees) base.current = await host.api.runBase(item.directory, signal);
    } catch {
      if (!signal.aborted) {
        controller.current = null;
        setLaunching(false);
        Alert.alert(t('actionFailed'));
      }
      return;
    }
    if (signal.aborted) return;
    setLaunching(false);
    const group = { kind: 'id' as const, id: uuid.v4() };
    const title = groups[0].text.trim().slice(0, 100) || t('parallelTitle');
    const groupSlug = 'run-' + group.id.slice(0, 8);
    const autoFusion =
      automatic && judge
        ? {
            providerID: judge.providerID,
            modelID: judge.id,
            variant: judge.variant,
            agent: item.agent,
            launcherId: uuid.v4(),
          }
        : undefined;
    const laneIds = new Set<string>();
    const gate = new FusionGate();
    if (autoFusion) {
      host.runs.add(ctrl);
      const observer = new AbortController();
      monitor.current = observer;
      signal.addEventListener('abort', () => observer.abort(), { once: true });
      void host.api
        .observeRuns(observer.signal, (id) => {
          if (laneIds.has(id)) gate.started(id);
        })
        .catch(() => {
          /* The live snapshot poll remains authoritative. */
        });
    }
    update(runs.map(({ model }) => ({ model })));
    const outcomes = await Promise.all(
      runs.map(async ({ model, text, runGroup, index }, position) => {
        let session: HostSession | undefined;
        const id = ascendingId('msg');
        let failed = false;
        try {
          const directory = base.current
            ? (
                await host.api.worktrees(item.directory, signal, {
                  branch: groupSlug + '/lane-' + (position + 1),
                  from: base.current,
                })
              )[0].directory
            : item.directory;
          if (line) {
            session = await host.api.fork(item, signal, line.id);
            if (directory !== item.directory) session = await host.api.move(session, directory, signal);
            await host.api.select(session, model, signal);
          } else {
            session = await host.api.create(directory, signal, { agent: item.agent, model });
          }
          if (signal.aborted) return;
          const label = [model.id + (index > 1 ? ' #' + index : ''), runGroup, title].filter(Boolean).join(' · ');
          await host.api.update(session, { title: label }, signal);
          session = await host.api.bindRun(
            session,
            {
              group,
              groupSlug,
              title,
              runGroup,
              index,
              providerID: model.providerID,
              modelID: model.id,
              role: 'run',
              autoFusion,
            },
            signal
          );
          if (signal.aborted || !session.model || !sameModel(session.model, model)) throw new Error('Model changed');
          laneIds.add(session.id);
          host.drafts.write(session.id, text, parts);
          if (!host.drafts.submit(session.id, () => id)) throw new Error('Missing prompt');
          await host.api.send(session, id, text, signal, parts);
          host.drafts.confirm(session.id, id);
        } catch {
          failed = true;
        }
        if (!signal.aborted)
          update((rows) => rows.map((r, i) => (i === position ? { model, session, failed, messageID: id } : r)));
        if (session && !failed) return { session, messageID: id };
      })
    );
    if (!autoFusion || signal.aborted || !monitor.current) return;
    const input = outcomes.filter((row): row is Source => !!row);
    if (input.length !== runs.length) {
      stopAuto();
      return;
    }
    const observe = monitor.current;
    let failures = 0;
    const poll = async () => {
      if (observe.signal.aborted) return;
      try {
        if (AppState.currentState === 'active' && (await host.api.runsReady(input, gate, observe.signal))) {
          if (observe.signal.aborted) return;
          observe.abort();
          await fuse(input, true);
          stopAuto();
          return;
        }
        failures = 0;
      } catch {
        if (observe.signal.aborted) return;
        if (++failures < 3) {
          setTimeout(poll, 2500);
          return;
        }
        stopAuto();
        Alert.alert(t('loadFailed'));
        return;
      }
      if (!observe.signal.aborted) setTimeout(poll, 2500);
    };
    void poll();
  };
  const sources = results.flatMap((r) =>
    r.session && r.messageID && !r.failed && !omitted.includes(r.session.id)
      ? [{ session: r.session, messageID: r.messageID }]
      : []
  );
  const [pending, setPending] = useState<{ session: HostSession; id: string; text: string; instructions: string }>();
  const sending = useRef(false);
  async function fuse(sources: Source[], auto = false) {
    const signal = controller.current?.signal;
    const marker = sources[0]?.session.run;
    if (!signal || signal.aborted || fusing || !judge || !marker || sources.length < 2) return;
    if (sending.current) return;
    sending.current = true;
    setFusing(true);
    try {
      let submission = pending;
      if (!submission) {
        const tree = base.current ? { root: item.directory, base: base.current, context } : undefined;
        const prompt = await host.api.fusionPrompt(sources, signal, tree, auto);
        const directory =
          tree && prompt.code
            ? (
                await host.api.worktrees(item.directory, signal, {
                  branch: marker.groupSlug + '/fusion-' + uuid.v4().slice(0, 8),
                  from: tree.base,
                })
              )[0].directory
            : item.directory;
        let child = await host.api.create(directory, signal, { agent: item.agent, model: judge });
        await host.api.update(child, { title: [marker.title, t('fuseResults'), judge.id].join(' · ') }, signal);
        child = await host.api.bindRun(
          child,
          {
            group: marker.group,
            groupSlug: marker.groupSlug,
            title: marker.title,
            role: 'fusion',
            providerID: judge.providerID,
            modelID: judge.id,
          },
          signal
        );
        if (signal.aborted || !child.model || !sameModel(child.model, judge)) throw new Error('Model changed');
        submission = { session: child, id: ascendingId('msg'), ...prompt };
        setPending(submission);
      } else {
        const { id } = submission;
        const snapshot = await host.api.read(submission.session, signal, 60, id);
        if (signal.aborted) return;
        if (
          snapshot.confirmedId === id ||
          snapshot.lines.some((line) => line.id === id && (line.kind === 'user' || line.kind === 'queued'))
        ) {
          close();
          select(submission.session);
          return;
        }
        if (snapshot.active !== false || snapshot.issues.includes('queue') || snapshot.issues.includes('history'))
          throw new Error('Delivery unknown');
      }
      await host.api.send(
        submission.session,
        submission.id,
        submission.text,
        signal,
        [],
        undefined,
        undefined,
        submission.instructions
      );
      if (!signal.aborted && attached.current) {
        close();
        select(submission.session);
      }
    } catch {
      if (!signal.aborted) {
        if (attached.current) pickJudge(true);
        Alert.alert(t('fusionFailed'));
      }
    } finally {
      sending.current = false;
      if (!signal.aborted) setFusing(false);
    }
  }
  const picker = (
    <>
      <Search placeholder={t('search')} value={query} onChange={filter} />
      <Load read={(signal) => host.api.models(item.directory, signal)}>
        {(all) =>
          all
            .filter(
              (m) =>
                !isAutoModel(m.providerID, m.id) &&
                (m.name + ' ' + m.id + ' ' + m.providerID).toLowerCase().includes(query.toLowerCase())
            )
            .map((m) => {
              const selected = chooseJudge
                ? judge && judge.id === m.id && judge.providerID === m.providerID
                : current.models.some((model) => model.id === m.id && model.providerID === m.providerID);
              function add(variant?: string) {
                const model = { id: m.id, providerID: m.providerID, variant };
                if (chooseJudge) {
                  setJudge(model);
                  setContext(m.limit?.context ?? 0);
                } else change({ models: current.models.concat(model) });
              }
              return (
                <View key={m.providerID + '/' + m.id}>
                  <Row
                    label={m.name}
                    detail={m.providerID}
                    checked={!!selected}
                    disabled={fusing}
                    onPress={() => add()}
                  />
                  {selected &&
                    m.variants.map((v) => (
                      <Row
                        key={v.id}
                        label={v.id}
                        disabled={fusing}
                        checked={
                          chooseJudge
                            ? judge?.variant === v.id
                            : current.models.some(
                                (model) =>
                                  model.id === m.id && model.providerID === m.providerID && model.variant === v.id
                              )
                        }
                        onPress={() => add(v.id)}
                      />
                    ))}
                </View>
              );
            })
        }
      </Load>
    </>
  );
  return (
    <Sheet
      title={chooseJudge ? t('fuseResults') : t('askModels')}
      close={chooseJudge && !pending && !fusing ? () => pickJudge(false) : close}
    >
      {launching ? (
        <ActivityIndicator />
      ) : chooseJudge ? (
        <>
          <Caption>{trees ? t('treeHint') : t('fusionAnswers')}</Caption>
          <Info label={t('fuseWith')} value={judge?.id ?? ''} />
          {!results.length ? (
            <ActionButton
              label={t('runDone')}
              icon="wand"
              disabled={!judge}
              onPress={() => {
                filter('');
                pickJudge(false);
              }}
            />
          ) : (
            <ActionButton
              label={t('fusionStart')}
              icon="send"
              disabled={!judge || fusing || sources.length < 2}
              onPress={() => void fuse(sources)}
            />
          )}
          {pending ? (
            <Row
              label={t('unconfirmed')}
              detail={pending.session.title}
              disabled={fusing}
              onPress={() => {
                close();
                select(pending.session);
              }}
            />
          ) : (
            picker
          )}
        </>
      ) : results.length ? (
        <>
          {automatic && (
            <Row
              label={t('autoFuseHint')}
              detail={judge?.id}
              disabled={fusing}
              onPress={stopAuto}
              value={t('cancel')}
            />
          )}
          {results.map(({ model, session, failed }, i) => (
            <View key={i} style={{ gap: 5 }}>
              <Row
                label={[runs[i].runGroup, model.id, model.variant, '#' + runs[i].index].filter(Boolean).join(' · ')}
                detail={model.providerID}
                disabled={automatic || fusing || failed || !session}
                checked={!!session && !failed && !omitted.includes(session.id)}
                onPress={() => {
                  if (session)
                    omit((ids) =>
                      ids.includes(session.id) ? ids.filter((id) => id !== session.id) : ids.concat(session.id)
                    );
                }}
              />
              {failed && <Caption>{t('actionFailed')}</Caption>}
              {session ? <Peek item={session} host={host} select={select} /> : !failed && <ActivityIndicator />}
            </View>
          ))}
          {!automatic && results.length > 1 && (
            <ActionButton
              icon="wand"
              label={t('fuseResults')}
              disabled={sources.length < 2 || fusing}
              onPress={() => {
                filter('');
                pickJudge(true);
              }}
            />
          )}
        </>
      ) : (
        <>
          {!host.workspace && !host.space && <Toggle label={t('treeLanes')} value={trees} onChange={setTrees} />}
          <Caption>{trees ? t('treeHint') : t('parallelShared')}</Caption>
          <Toggle label={t('runFusion') + ' · ' + t('autoFuse')} value={automatic} onChange={setAutomatic} />
          {automatic && (
            <Row
              label={t('judgeModel')}
              value={judge?.id}
              detail={t('autoFuseHint')}
              link
              onPress={() => {
                filter('');
                pickJudge(true);
              }}
            />
          )}
          {groups.length > 1 &&
            groups.map((_, i) => (
              <Row
                key={i}
                label={t('parallelVariants') + ' ' + (i + 1)}
                checked={active === i}
                onPress={() => show(i)}
              />
            ))}
          <Field
            label={t('message')}
            value={current.text}
            onChange={(text) => change({ text })}
            multiline
            maxLength={Math.max(1000000, current.text.length)}
          />
          <Row
            label={t('parallelAdd')}
            icon="plus"
            onPress={() => {
              setGroups(groups.concat(current));
              show(groups.length);
            }}
          />
          {groups.length > 1 && (
            <Row
              label={t('parallelRemove').replace('{variant}', String(active + 1))}
              onPress={() => {
                setGroups(groups.filter((_, i) => i !== active));
                show(Math.max(0, active - 1));
              }}
            />
          )}
          {current.models.map((model, i) => {
            if (current.models.findIndex((m) => sameModel(m, model)) !== i) return null;
            const count = current.models.filter((m) => sameModel(m, model)).length;
            return (
              <Card key={i}>
                <Row
                  label={t('incrementRun').replace('{model}', model.id)}
                  detail={[model.providerID, model.variant].filter(Boolean).join(' · ')}
                  value={'× ' + count}
                  icon="plus"
                  onPress={() => change({ models: current.models.concat(model) })}
                />
                <Row
                  label={t('decrementRun').replace('{model}', model.id)}
                  onPress={() => change({ models: current.models.filter((_, j) => i !== j) })}
                />
              </Card>
            );
          })}
          <ActionButton
            icon="send"
            label={t('parallelStart').replace('{count}', String(runs.length))}
            onPress={start}
            disabled={
              (automatic && (!judge || runs.length < 2)) ||
              groups.some(
                (g) => !g.models.length || (!g.text.trim() && !draft?.attachments.length && !line?.attachments?.length)
              )
            }
          />
          {picker}
        </>
      )}
    </Sheet>
  );
}
