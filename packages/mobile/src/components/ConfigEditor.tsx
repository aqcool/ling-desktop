import { useEffect, useRef, useState } from 'react';
import { useI18n, type Label } from '@/lib/i18n';
import type { Connection } from '@/lib/hosts';
import { ReloadPending, type NativeEntity, type NativeFields } from '../../../ui/src/lib/opencode/native-settings';
import { ActionButton, Caption, Card, Field, Info, Row, Search, Segments, Sheet, Toggle } from './Controls';
import { Load } from './LivePanels';

export type Target = { host: Connection; directory: string };
type Resource = Target & { resource: NativeEntity };
type Entity = Awaited<ReturnType<Connection['settings']['entity']>>;

export function useChange() {
  const { t } = useI18n();
  const after = useRef<(() => void) | null>(null);
  const pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState<ReloadPending>();
  const [failed, setFailed] = useState(false);
  useEffect(() => () => pending.current?.abort(), []);
  async function run(write: (signal: AbortSignal) => Promise<unknown>, done: () => void) {
    if (pending.current) return;
    const control = new AbortController();
    pending.current = control;
    setBusy(true);
    setFailed(false);
    try {
      await write(control.signal);
      if (!control.signal.aborted) done();
    } catch (cause) {
      if (!control.signal.aborted) {
        if (cause instanceof ReloadPending) {
          after.current = done;
          setReload(cause);
        } else setFailed(true);
      }
    } finally {
      pending.current = null;
      if (!control.signal.aborted) setBusy(false);
    }
  }
  return {
    busy: busy || !!reload,
    run,
    error: reload ? (
      <Row
        label={t('saved') + ' · ' + t('reconnect')}
        icon="reconnect"
        disabled={busy}
        onPress={() =>
          void run(reload.retry, () => {
            setReload(undefined);
            setFailed(false);
            after.current?.();
          })
        }
      />
    ) : failed ? (
      <Caption>{t('actionFailed')}</Caption>
    ) : null,
  };
}

export function ConfigList(props: Resource) {
  const { host, directory, resource } = props;
  const { t } = useI18n();
  const [query, search] = useState('');
  const [revision, reload] = useState(0);
  const [selected, select] = useState<string>();
  const change = useChange();
  const refresh = () => {
    select(undefined);
    reload((n) => n + 1);
  };
  return (
    <>
      <Search value={query} onChange={search} placeholder={t('search')} />
      <Card>
        <Row icon="plus" label={t('add')} onPress={() => select('')} />
      </Card>
      {change.error}
      {resource === 'mcp' && <Caption>{t('runtime')}</Caption>}
      <Load key={revision} read={(signal) => host.settings.entries(directory, resource, signal)}>
        {(items) => {
          const matches = items.filter((item) =>
            (item.name + ' ' + (item.detail ?? '')).toLowerCase().includes(query.trim().toLowerCase())
          );
          if (!matches.length) return <Caption>{t('noResults')}</Caption>;
          return (
            <Card>
              {matches.map(({ name, detail }) =>
                resource === 'mcp' ? (
                  <Toggle
                    key={name}
                    label={name + ' · ' + detail}
                    disabled={change.busy}
                    value={detail === 'connected'}
                    onChange={(enable) =>
                      void change.run((signal) => host.settings.mcp(directory, name, enable, signal), refresh)
                    }
                  />
                ) : (
                  <Row key={name} label={name} detail={detail} link onPress={() => select(name)} />
                )
              )}
            </Card>
          );
        }}
      </Load>
      {resource === 'mcp' && (
        <>
          <Caption>{t('settings')}</Caption>
          <Load key={'servers' + revision} read={(signal) => host.settings.servers(directory, signal)}>
            {(servers) => (
              <Card>
                {servers
                  .filter((s) => s.name.toLowerCase().includes(query.trim().toLowerCase()))
                  .map((server) => (
                    <Row
                      key={server.name}
                      label={server.name}
                      detail={server.type}
                      value={t(server.disabled ? 'disabled' : 'enabled')}
                      link
                      onPress={() => select(server.name)}
                    />
                  ))}
              </Card>
            )}
          </Load>
        </>
      )}
      {resource === 'agents' && (
        <Load key={'disabled' + revision} read={(signal) => host.settings.disabledAgents(directory, signal)}>
          {(agents) =>
            agents.length ? (
              <Card>
                {agents
                  .filter((a) => a.name.toLowerCase().includes(query.trim().toLowerCase()))
                  .map((a) => (
                    <Row key={a.name} label={a.name} value={t('disabled')} link onPress={() => select(a.name)} />
                  ))}
              </Card>
            ) : null
          }
        </Load>
      )}
      {selected !== undefined && (
        <Sheet title={selected || t(resource)} close={() => select(undefined)}>
          {selected ? (
            <Load read={(signal) => host.settings.entity(directory, resource, selected, signal)}>
              {(entity) => <Editor {...props} initial={selected} original={entity} done={refresh} />}
            </Load>
          ) : (
            <Editor {...props} initial="" done={refresh} />
          )}
        </Sheet>
      )}
    </>
  );
}

function Editor({
  host,
  directory,
  resource,
  initial,
  original,
  done,
}: Resource & { initial: string; original?: Entity; done: () => void }) {
  const { t } = useI18n();
  const [name, setName] = useState(initial);
  const [scope, setScope] = useState<'all' | 'project'>('all');
  const [values, set] = useState<NativeFields>(original?.fields ?? {});
  const [steps, step] = useState(values.steps?.toString() ?? '');
  const [url, address] = useState('');
  const [confirm, ask] = useState(false);
  const { run, busy, error } = useChange();
  const rules = values.permissions ?? [];
  const editRule = (i: number, patch: Partial<(typeof rules)[number]>) =>
    set({ ...values, permissions: rules.map((rule, index) => (index === i ? { ...rule, ...patch } : rule)) });
  const field = (
    key: 'system' | 'description' | 'content' | 'template' | 'instructions' | 'agent' | 'model' | 'color',
    label: Label,
    multiline = false
  ) => (
    <Field
      label={t(label)}
      value={values[key] ?? ''}
      multiline={multiline}
      maxLength={multiline ? 131072 : 1024}
      onChange={(v) => set({ ...values, [key]: v })}
    />
  );
  const override = resource === 'agents' && original?.source === 'none';
  const writable = !original || override || ['user', 'global', 'project'].includes(original.scope ?? '');
  const patch: Record<string, unknown> = Object.fromEntries(
    Object.entries(values).filter(
      ([key, v]) => JSON.stringify(v) !== JSON.stringify(Reflect.get(original?.fields ?? {}, key))
    )
  );
  if (resource === 'agents') {
    for (const key of ['model', 'system', 'color', 'description']) if (patch[key] === '') patch[key] = null;
  }
  if (resource === 'agents' && steps !== (original?.fields.steps?.toString() ?? ''))
    patch.steps = steps ? Number(steps) : null;
  const invalid =
    !name.trim() ||
    !writable ||
    (original && !Object.keys(patch).length) ||
    (!!steps && !/^[1-9]\d{0,5}$/.test(steps)) ||
    rules.some((r) => !r.action.trim() || !r.resource.trim()) ||
    (resource === 'commands' && !values.template?.trim()) ||
    (resource === 'snippets' && !values.content?.trim()) ||
    (resource === 'skills' && (!values.description?.trim() || !values.instructions?.trim())) ||
    (resource === 'mcp' && !original && !/^https:\/\/[^\s@?#]+$/i.test(url.trim()));
  function submit(remove = false) {
    void run(async (signal) => {
      if (original) {
        const latest = await host.settings.entity(directory, resource, initial, signal);
        if (JSON.stringify(latest) !== JSON.stringify(original)) throw new Error('Configuration changed');
      }
      if (resource === 'skills' && original?.targetPath && !host.workspace) patch.targetPath = original.targetPath;
      if (!original) patch.scope = scope === 'project' ? 'project' : resource === 'snippets' ? 'global' : 'user';
      if (resource === 'snippets' && values.aliases)
        patch.aliases = values.aliases.map((s) => s.trim()).filter(Boolean);
      if (resource === 'mcp' && !original) {
        patch.type = 'remote';
        patch.url = url.trim();
      }
      await host.settings.save(
        directory,
        resource,
        name.trim(),
        remove ? 'DELETE' : original ? 'PATCH' : 'POST',
        remove ? { scope: original?.scope, source: original?.source, installationId: original?.installationId } : patch,
        signal
      );
    }, done);
  }
  if (!writable)
    return (
      <>
        <Caption>{t('readOnly')}</Caption>
        {Object.entries(values).map(([key, value]) => (
          <Info key={key} label={key} value={typeof value === 'string' ? value : JSON.stringify(value)} />
        ))}
      </>
    );
  return (
    <>
      {original ? (
        <Caption>
          {t(original.scope === 'project' ? 'project' : 'global')} · {directory}
        </Caption>
      ) : (
        <>
          <Field label={t('name')} value={name} onChange={setName} maxLength={128} />
          {!host.workspace && (
            <Segments
              items={['all', 'project'] as const}
              value={scope}
              label={(k) => t(k === 'all' ? 'global' : 'project')}
              onChange={setScope}
            />
          )}
        </>
      )}
      {resource === 'mcp' ? (
        original ? (
          <Toggle
            label={t('enabled')}
            value={!values.disabled}
            onChange={(enabled) => set({ ...values, disabled: !enabled })}
          />
        ) : (
          <Field label="HTTPS URL" value={url} onChange={address} maxLength={2048} />
        )
      ) : (
        field('description', 'description')
      )}
      {resource === 'agents' && (
        <>
          <Toggle
            label={t('enabled')}
            value={!values.disabled}
            onChange={(enabled) => set({ ...values, disabled: !enabled })}
          />
          <Segments
            items={['primary', 'subagent', 'all'] as const}
            label={(k) => t(k === 'subagent' ? 'secondaryAgent' : k)}
            value={values.mode ?? original?.builtInMode ?? 'all'}
            onChange={(mode) => set({ ...values, mode })}
          />
          {field('system', 'systemPrompt', true)}
          {field('color', 'color')}
          <Field label={t('maxSteps')} value={steps} onChange={step} />
          {!host.workspace && (
            <>
              <Caption>{t('toolPermissions')}</Caption>
              {rules.map((r, i) => (
                <Card key={i}>
                  <Field label={t('tools')} value={r.action} onChange={(action) => editRule(i, { action })} />
                  <Field label={t('target')} value={r.resource} onChange={(resource) => editRule(i, { resource })} />
                  <Segments
                    items={['ask', 'allow', 'deny'] as const}
                    value={r.effect}
                    label={t}
                    onChange={(effect) => editRule(i, { effect })}
                  />
                  <Row
                    label={t('remove')}
                    icon="trash"
                    onPress={() => set({ ...values, permissions: rules.filter((_, j) => i !== j) })}
                  />
                </Card>
              ))}
              <Row
                label={t('add')}
                icon="plus"
                onPress={() =>
                  set({ ...values, permissions: [...rules, { action: '', resource: '*', effect: 'ask' }] })
                }
              />
            </>
          )}
        </>
      )}
      {resource === 'commands' && (
        <>
          {field('template', 'template', true)}
          {field('agent', 'agent')}
          <Toggle
            label={t('subagent')}
            value={values.subagent ?? false}
            onChange={(subagent) => set({ ...values, subagent })}
          />
        </>
      )}
      {(resource === 'agents' || resource === 'commands') && field('model', 'model')}
      {resource === 'skills' && field('instructions', 'instructions', true)}
      {resource === 'snippets' && (
        <>
          <Field
            label={t('aliases')}
            value={values.aliases?.join(',') ?? ''}
            onChange={(s) => set({ ...values, aliases: s.split(',') })}
            maxLength={1024}
          />
          {field('content', 'content', true)}
        </>
      )}
      {error}
      <ActionButton icon="check" label={t('save')} disabled={busy || !!invalid} onPress={() => submit()} />
      {original?.scopedDelete && !override && (
        <Row
          icon="trash"
          label={confirm ? t('confirm') + ' · ' + t('delete') + ' ' + name : t('delete')}
          disabled={busy}
          onPress={() => (confirm ? submit(true) : ask(true))}
        />
      )}
      {confirm && <Row label={t('cancel')} onPress={() => ask(false)} />}
    </>
  );
}
