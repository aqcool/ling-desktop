import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import type { Connection } from '@/lib/hosts';
import { ActivityIndicator, View } from 'react-native';
import { useI18n } from '@/lib/i18n';
import type { HostSession, HostSnapshot, NativeHost, PromptAttachment } from '../../../ui/src/lib/opencode/native-host';
import { Card, Caption, Info, Page, Pages, Row, Search, Sheet } from './Controls';
import { Landscape } from './Settings';
import { WorkspaceFileView } from './WorkspaceFileView';

type Folder = { api: NativeHost; directory: string };
export function Load<T>({
  read,
  children,
}: {
  read: (signal: AbortSignal) => Promise<T>;
  children: (data: T) => ReactNode;
}) {
  const { t } = useI18n();
  const [data, setData] = useState<T>();
  const [failed, setFailed] = useState(false);
  const [revision, retry] = useState(0);
  const load = useEffectEvent(read);
  // The owning panel keys this component by host, directory and requested resource.
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    void load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setData(data);
      },
      () => {
        if (!controller.signal.aborted) setFailed(true);
      }
    );
    return () => controller.abort();
  }, [revision]);
  if (failed)
    return <Row label={t('refresh')} detail={t('loadFailed')} icon="reconnect" onPress={() => retry((n) => n + 1)} />;
  return data === undefined ? <ActivityIndicator /> : <>{children(data)}</>;
}

export function SessionDetails({
  current,
  name,
  ready,
  data,
  children,
  close,
}: {
  current: HostSession;
  name: string;
  ready: boolean;
  data?: HostSnapshot;
  children?: ReactNode;
  close: () => void;
}) {
  const { t } = useI18n();
  const status = !ready
    ? t('offline')
    : data?.requests.length || data?.forms.length || data?.waiting.length
    ? t('pending')
    : data && data.active === undefined
    ? t('loadFailed')
    : data?.active
    ? t('running')
    : current.outcome
    ? t(current.outcome === 'failed' ? 'errors' : current.outcome === 'interrupted' ? 'stopped' : 'completed')
    : t('draft');
  return (
    <Pages back={close}>
      <Page title={t('status')} close={close}>
        <Landscape title={current.title || t('new')} subtitle={name} />
        <Card>
          <Info label={t('status')} value={status} />
          <Info label={t('host')} value={name} />
          <Info
            label={t('project')}
            value={current.directory.split(/[\\/]/).filter(Boolean).pop() ?? current.directory}
          />
          <Info label={t('agent')} value={current.agent ?? t('auto')} />
          <Info label={t('model')} value={current.model?.id ?? t('defaultModel')} />
          {current.model?.variant && <Info label={t('effort')} value={current.model.variant} />}
        </Card>
        {current.tokens && (
          <>
            <Caption>{t('usage')}</Caption>
            <Card>
              <Info label="Tokens ↓" value={String(current.tokens.input)} />
              <Info label="Tokens ↑" value={String(current.tokens.output)} />
              {current.cost !== undefined && <Info label="USD" value={String(current.cost)} />}
            </Card>
          </>
        )}
        {children}
      </Page>
    </Pages>
  );
}

export function WorkspaceFiles({
  api,
  directory,
  session,
  close,
  insert,
  project,
}: Folder & {
  session: HostSession;
  close: () => void;
  insert?: (file: PromptAttachment) => void;
  project?: (section: 'notes' | 'todo') => void;
}) {
  const { t } = useI18n();
  const [path, setPath] = useState('');
  const [preview, setPreview] = useState<string>();
  const [query, setQuery] = useState('');
  const parent = () => {
    setQuery('');
    if (preview) setPreview(undefined);
    else if (path) setPath(path.split('/').slice(0, -1).join('/'));
    else close();
  };
  if (preview) return <WorkspaceFileView api={api} session={session} path={preview} back={parent} close={close} readOnly={!!session.readOnly}/>;
  return (
    <Pages back={parent}>
      <Page
        key={path}
        title={t(insert ? 'files' : 'workspace')}
        subtitle={path || undefined}
        back={path ? parent : undefined}
        close={close}
      >
        {(
          <>
            {!path && project && (
              <Card>
                <Row label={t('notes')} icon="notebook" link onPress={() => project('notes')} />
                <Row label={t('todo')} icon="check" link onPress={() => project('todo')} />
              </Card>
            )}
            <Search value={query} onChange={setQuery} placeholder={t('find')} />
            <Load key={path} read={(signal) => api.files(directory, path, signal)}>
              {(rows) => {
                const visible = rows.filter((item) =>
                  item.path.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
                );
                return visible.length ? (
                  <Card>
                    {visible.map((item) => (
                      <Row
                        key={item.path}
                        label={item.path.split('/').pop() ?? item.path}
                        link={!insert || item.folder}
                        icon={item.folder ? 'folder' : 'file'}
                        onPress={() => {
                          if (item.folder) {
                            setPath(item.path);
                            setQuery('');
                          } else if (insert) insert({ type: 'file', path: item.path });
                          else setPreview(item.path);
                        }}
                      />
                    ))}
                  </Card>
                ) : (
                  <Caption>{t(query ? 'noResults' : 'empty')}</Caption>
                );
              }}
            </Load>
          </>
        )}
      </Page>
    </Pages>
  );
}

type Picker = 'model' | 'agent' | 'effort' | 'skills';
export function CatalogPicker({
  api,
  host,
  current,
  panel,
  open,
  close,
  change,
  insert,
  disabled,
}: {
  api: NativeHost;
  current: HostSession;
  host: Connection;
  panel: Picker;
  open: (next: Picker) => void;
  close: () => void;
  change: (patch: Pick<HostSession, 'model' | 'agent'>) => void;
  insert: (file: PromptAttachment) => void;
  disabled: boolean;
}) {
  const { t } = useI18n();
  const { directory, model } = current;
  const [, refresh] = useState(0);
  const [query, setQuery] = useState('');
  const filter = (text: string) => text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  const go = (next: Picker) => {
    setQuery('');
    open(next);
  };
  return (
    <Sheet title={t(panel)} close={panel === 'agent' || panel === 'effort' ? () => go('model') : close}>
      {panel === 'model' && (
        <Row label={t('agent')} value={current.agent ?? t('auto')} link icon="bot" onPress={() => go('agent')} />
      )}
      {panel !== 'effort' && <Search value={query} onChange={setQuery} placeholder={t('search')} />}
      {panel === 'skills' ? (
        <Load key="skills" read={(signal) => api.skills(directory, signal)}>
          {(items) => {
            const rows = items.filter((item) => filter(item.name));
            return rows.length ? (
              rows.map((item) => (
                <Row
                  key={item.id}
                  label={item.name}
                  icon="wand"
                  detail={item.description}
                  onPress={() => insert({ type: 'skill', name: item.name, id: item.id })}
                />
              ))
            ) : (
              <Caption>{t('noResults')}</Caption>
            );
          }}
        </Load>
      ) : panel === 'agent' ? (
        <Load key="agent" read={(signal) => api.agents(directory, signal)}>
          {(items) => {
            const rows = items.filter((item) => filter(item.name));
            return rows.length ? (
              rows.map((item) => (
                <Row
                  key={item.id}
                  label={item.name}
                  detail={item.description}
                  checked={item.id === current.agent}
                  disabled={disabled}
                  onPress={() => change({ agent: item.id })}
                />
              ))
            ) : (
              <Caption>{t('noResults')}</Caption>
            );
          }}
        </Load>
      ) : (
        <Load key="models" read={(signal) => api.models(directory, signal)}>
          {(items) => {
            const matches = (item: (typeof items)[number]) =>
              item.id === model?.id && item.providerID === model?.providerID;
            const variants = items.find(matches)?.variants ?? [];
            if (panel === 'effort' && model)
              return (
                <>
                  <Row
                    label={t('auto')}
                    checked={!model.variant}
                    disabled={disabled}
                    onPress={() => change({ model: { ...model, variant: undefined } })}
                  />
                  {variants.map(({ id }) => (
                    <Row
                      label={id}
                      key={id}
                      checked={id === model.variant}
                      disabled={disabled}
                      onPress={() => change({ model: { ...model, variant: id } })}
                    />
                  ))}
                </>
              );
            const keyOf = (row: (typeof items)[number]) => row.providerID + '/' + row.id;
            const rows = items
              .filter((item) => filter(item.name + ' ' + item.id + ' ' + item.providerID))
              .sort(
                (a, b) =>
                  Number(host.favoriteModels.has(keyOf(b))) - Number(host.favoriteModels.has(keyOf(a))) ||
                  (host.recentModels.get(keyOf(b)) ?? 0) - (host.recentModels.get(keyOf(a)) ?? 0)
              );
            return (
              <>
                {!!variants.length && (
                  <Row label={t('effort')} value={model?.variant ?? t('auto')} link onPress={() => go('effort')} />
                )}
                {rows.length ? (
                  rows.map((item) => (
                    <View key={keyOf(item)} style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <View style={{ flex: 1 }}>
                        <Row
                          label={item.name}
                          detail={[item.providerID, item.id, item.capabilities?.input.join(' / ')]
                            .filter(Boolean)
                            .join(' · ')}
                          checked={matches(item)}
                          disabled={disabled}
                          onPress={() =>
                            matches(item) ? close() : change({ model: { id: item.id, providerID: item.providerID } })
                          }
                        />
                      </View>
                      <View style={{ width: 95 }}>
                        <Row
                          label={t(host.favoriteModels.has(keyOf(item)) ? 'unfavorite' : 'favorite')}
                          icon={host.favoriteModels.has(keyOf(item)) ? 'unpin' : 'pin'}
                          onPress={() => {
                            if (!host.favoriteModels.delete(keyOf(item))) host.favoriteModels.add(keyOf(item));
                            host.saveLibrary();
                            refresh((n) => n + 1);
                          }}
                        />
                      </View>
                    </View>
                  ))
                ) : (
                  <Caption>{t('noResults')}</Caption>
                )}
              </>
            );
          }}
        </Load>
      )}
    </Sheet>
  );
}
