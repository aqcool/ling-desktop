import { useState } from 'react';
import { Alert, Text } from 'react-native';
import type { ContextChange, HostSession, NativeHost } from '../../../ui/src/lib/opencode/native-host';
import { useI18n } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';
import { useChange } from './useChange';
import { ActionButton, Card, Caption, Field, Page, Pages, Row, Search } from './Controls';
import { Load } from './LivePanels';

type RecordDraft = { id?: string; previous?: string; text: string; conflict?: boolean };
export function ProjectRecords({
  api,
  directory,
  section,
  close,
  back,
  addText,
  source,
}: {
  api: NativeHost;
  directory: string;
  section: 'notes' | 'todo';
  close: () => void;
  back: () => void;
  addText: (text: string) => void;
  source: (session: HostSession, message: string) => void;
}) {
  const { t } = useI18n();
  const c = usePalette();
  const { run, busy, error } = useChange();
  const [query, search] = useState('');
  const [revision, reload] = useState(0);
  const [draft, edit] = useState<RecordDraft>();
  const [expanded, expand] = useState<string>();
  const notes = section === 'notes';
  const resource = notes ? 'notes' : 'todos';
  const parent = () => {
    if (busy) return;
    if (draft) edit(undefined);
    else back();
  };
  const save = (op: ContextChange) =>
    void run(
      async (signal) => {
        try {
          await api.changeContext(directory, signal, op);
        } catch (failure) {
          if (
            op.method === 'PATCH' &&
            draft &&
            failure instanceof Error &&
            'status' in failure &&
            failure.status === 409
          ) {
            const latest = await api.projectContext(directory, signal);
            const previous = notes
              ? latest.notes.find((row) => row.id === op.name)?.body
              : latest.todos.find((row) => row.id === op.name)?.text;
            if (!signal.aborted && previous !== undefined) {
              edit((current) => current && { ...current, previous, conflict: true });
              reload((n) => n + 1);
            }
          }
          throw failure;
        }
      },
      () => {
        edit(undefined);
        expand(undefined);
        reload((n) => n + 1);
      }
    );
  const matches = (text: string) => text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  function actions(id: string, text: string) {
    return (
      <>
        <Text selectable style={{ color: c.ink, padding: 12 }}>
          {text}
        </Text>
        <Row label={t('recordCopy')} icon="plus" disabled={busy} onPress={() => addText(text)} />
        <Row label={t('edit')} disabled={busy} onPress={() => edit({ id, text, previous: text })} />
        <Row
          label={t('delete')}
          disabled={busy}
          onPress={() =>
            Alert.alert(t('delete'), text.slice(0, 120), [
              { text: t('cancel'), style: 'cancel' },
              {
                text: t('delete'),
                style: 'destructive',
                onPress: () => save({ resource, method: 'DELETE', name: id }),
              },
            ])
          }
        />
      </>
    );
  }
  return (
    <Pages back={parent}>
      <Page title={t(section)} close={close} back={parent}>
        {error}
        {draft ? (
          <>
            {draft.conflict && (
              <Card>
                <Caption>{t('recordConflict')}</Caption>
                <Text selectable style={{ color: c.ink, padding: 12 }}>
                  {draft.previous}
                </Text>
              </Card>
            )}
            <Field
              multiline
              label={t(section)}
              maxLength={notes ? 3000 : 1000}
              value={draft.text}
              onChange={(text) => edit({ ...draft, text })}
            />
            <ActionButton
              icon="check"
              label={t('save')}
              disabled={busy || !draft.text.trim() || draft.previous === draft.text.trim()}
              onPress={() => {
                const value = notes
                  ? { body: draft.text.trim(), expectedBody: draft.previous }
                  : { text: draft.text.trim(), expectedText: draft.previous };
                save(
                  draft.id ? { resource, method: 'PATCH', name: draft.id, value } : { resource, method: 'POST', value }
                );
              }}
            />
          </>
        ) : (
          <>
            <Search value={query} onChange={search} placeholder={t('find')} />
            <Row label={t('add')} icon="plus" disabled={busy} onPress={() => edit({ text: '' })} />
            <Load key={revision} read={(signal) => api.projectContext(directory, signal)}>
              {(data) => {
                if (notes) {
                  const list = data.notes
                    .filter((row) => matches(row.body))
                    .sort((a, b) => Number(b.pinned) - Number(a.pinned));
                  return list.length ? (
                    list.map(({ id, body, origin, pinned }) => (
                      <Card key={id}>
                        <Row
                          label={body}
                          icon={pinned ? 'pin' : 'notebook'}
                          disabled={busy}
                          onPress={() => expand(expanded === id ? undefined : id)}
                        />
                        {expanded === id && (
                          <>
                            {origin && (
                              <Row
                                label={t('recordSource')}
                                link
                                disabled={busy}
                                onPress={() =>
                                  void run(
                                    async (signal) => {
                                      const target = await api.lookup(origin.sessionId, signal);
                                      if (!signal.aborted) source(target, origin.messageId);
                                    },
                                    () => {}
                                  )
                                }
                              />
                            )}
                            <Row
                              label={t(pinned ? 'unpin' : 'pin')}
                              disabled={busy}
                              onPress={() =>
                                save({ resource: 'notes', method: 'PATCH', name: id, value: { pinned: !pinned } })
                              }
                            />
                            {actions(id, body)}
                          </>
                        )}
                      </Card>
                    ))
                  ) : (
                    <Caption>{t('noResults')}</Caption>
                  );
                }
                const list = data.todos.filter((row) => matches(row.text));
                return list.length ? (
                  list.map(({ id, text, completed }) => (
                    <Card key={id}>
                      <Row
                        label={text}
                        value={t(completed ? 'completed' : 'pending')}
                        disabled={busy}
                        onPress={() => expand(expanded === id ? undefined : id)}
                      />
                      {expanded === id && (
                        <>
                          <Row
                            label={t(completed ? 'pending' : 'completed')}
                            icon="check"
                            disabled={busy}
                            onPress={() =>
                              save({ resource: 'todos', method: 'PATCH', name: id, value: { completed: !completed } })
                            }
                          />
                          {actions(id, text)}
                        </>
                      )}
                    </Card>
                  ))
                ) : (
                  <Caption>{t('noResults')}</Caption>
                );
              }}
            </Load>
          </>
        )}
      </Page>
    </Pages>
  );
}
