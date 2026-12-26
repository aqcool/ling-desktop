import type { ReferenceSource, ReferenceRow } from '../../../ui/src/lib/opencode/native-references';
import { MAGIC_PROMPT_COMMANDS } from '../../../ui/src/components/chat/composer/submit/slashCommands';
import { GuestScope } from '@/lib/chatGuests';
import { guestCommandEntries } from '../../../ui/src/lib/guests/commands';
import type { ChatGuest } from '../../../ui/src/lib/opencode/native-guests';
import { useState, useEffect, useContext, useRef } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import type { NativeHost, PromptAttachment } from '../../../ui/src/lib/opencode/native-host';
import type { Connection } from '@/lib/hosts';
import { useI18n } from '@/lib/i18n';
import { Row, Caption, Sheet, Field, ActionButton } from './Controls';
import { Load } from './LivePanels';

type GuestReference = Awaited<ReturnType<NativeHost['guestReferences']>>[number];
type Suggestion = {
  label: string;
  detail?: string;
  text?: string;
  part?: PromptAttachment;
  reference?: GuestReference;
};
async function suggestions(
  host: Connection,
  directory: string,
  token: string,
  signal: AbortSignal,
  guests: ChatGuest[]
): Promise<Suggestion[]> {
  const q = token.slice(1);
  const matches = (name: string) => name.toLocaleLowerCase().includes(q.toLocaleLowerCase());
  const api: NativeHost = host.api;
  switch (token[0]) {
    case '/': {
      const entries = [
        ...['btw', 'compact', 'fork', 'undo', 'redo', 'timeline'].map((name) => ({ name, description: undefined })),
        ...MAGIC_PROMPT_COMMANDS.map(({ name }) => ({ name, description: undefined })),
        ...(await api.commands(directory, signal)).filter(
          (row) => !MAGIC_PROMPT_COMMANDS.some((c) => c.name === row.name)
        ),
      ];
      return [
        ...entries,
        ...guestCommandEntries(guests, new Set(entries.map((c) => c.name))).map(({ command, guestName }) => ({
          name: command.name,
          description: command.description ?? guestName,
        })),
      ]
        .filter((c) => matches(c.name))
        .map((c) => ({ label: '/' + c.name, detail: c.description, text: '/' + c.name + ' ' }));
    }
    case '$':
      return (await api.skills(directory, signal))
        .filter((s) => matches(s.name))
        .map((s) => ({ label: s.name, detail: s.description, part: { type: 'skill', name: s.name, id: s.id } }));
    case '#':
      return (await host.settings.snippets(directory, signal))
        .filter((s) => matches(s.name))
        .map((s) => ({ label: s.name, detail: s.description, text: s.content }));
    case '@': {
      const [files, agents, references] = await Promise.allSettled([
        api.findFiles(directory, q, signal),
        api.mentions(directory, signal),
        !host.space && guests.some((guest) => guest.mentions)
          ? api.guestReferences(directory, q, signal)
          : Promise.resolve<GuestReference[]>([]),
      ]);
      if (
        files.status === 'rejected' &&
        agents.status === 'rejected' &&
        (references.status === 'rejected' || !references.value.length)
      )
        throw files.reason;
      const rows: Suggestion[] = [];
      if (agents.status === 'fulfilled')
        for (const agent of agents.value)
          if (matches(agent.name))
            rows.push({
              label: '@' + agent.name,
              detail: agent.description,
              part: { type: 'agent', name: agent.name },
            });
      if (files.status === 'fulfilled')
        for (const path of files.value)
          rows.push({
            label: path,
            text: '@' + (path.includes(' ') ? JSON.stringify(path) : path) + ' ',
            part: { type: 'file', path },
          });
      if (references.status === 'fulfilled')
        for (const reference of references.value)
          rows.push({
            label: reference.title,
            detail: [reference.label, reference.subtitle].filter(Boolean).join(' · '),
            reference,
          });
      return rows;
    }
  }
  return [];
}
export function ChatSuggestions({
  draft,
  cursor,
  host,
  directory,
  edit,
  attach,
}: {
  draft: string;
  cursor: number;
  host: Connection;
  directory: string;
  edit: (text: string) => void;
  attach: (part: PromptAttachment) => void;
}) {
  const { t } = useI18n();
  const { guests } = useContext(GuestScope);
  const left = draft.slice(0, cursor);
  const token = left.match(/(?:^|\s)([@#$][^\s]*)$/)?.[1] ?? left.match(/^\/[^\s]*$/)?.[0];
  const [query, setQuery] = useState<string>();
  const resolving = useRef<AbortController | null>(null);
  const current = useRef({ host, directory, draft, cursor });
  current.current = { host, directory, draft, cursor };
  useEffect(() => {
    const timer = setTimeout(() => setQuery(token), 180);
    return () => clearTimeout(timer);
  }, [token]);
  useEffect(() => () => resolving.current?.abort(), [host, directory, draft, cursor]);
  if (!token || token !== query) return null;
  const prefix = left.slice(0, -token.length);
  return (
    <ScrollView style={{ maxHeight: 150 }} keyboardShouldPersistTaps="handled">
      <Load key={query + guests.length} read={(signal) => suggestions(host, directory, query, signal, guests)}>
        {(rows) =>
          rows.length ? (
            rows.map((s, i) => (
              <Row
                key={i}
                label={s.label}
                detail={s.detail}
                onPress={async () => {
                  resolving.current?.abort();
                  if (s.reference) {
                    const controller = new AbortController();
                    resolving.current = controller;
                    try {
                      const part = await host.api.resolveGuestReference(directory, s.reference, controller.signal);
                      const latest = current.current;
                      if (
                        controller.signal.aborted ||
                        latest.host !== host ||
                        latest.directory !== directory ||
                        latest.draft !== draft ||
                        latest.cursor !== cursor
                      )
                        return;
                      edit(prefix + draft.slice(cursor));
                      attach(part);
                    } catch {
                      if (!controller.signal.aborted) Alert.alert(t('actionFailed'));
                    } finally {
                      if (resolving.current === controller) resolving.current = null;
                    }
                    return;
                  }
                  edit(prefix + (s.text ?? '') + draft.slice(cursor));
                  if (s.part) attach(s.part);
                }}
              />
            ))
          ) : (
            <Caption>{t('noResults')}</Caption>
          )
        }
      </Load>
    </ScrollView>
  );
}

export function GuestReferences({
  host,
  directory,
  insert,
  close,
}: {
  host: Connection;
  directory: string;
  insert: (part: PromptAttachment) => void;
  close: () => void;
}) {
  const { t } = useI18n();
  const [value, edit] = useState('');
  const [query, search] = useState<string>();
  const [source, choose] = useState<ReferenceSource>();
  const [picked, pick] = useState<Awaited<ReturnType<NativeHost['guestReferences']>>[number]>();
  return (
    <Sheet
      title={source ? (source.kind === 'tracker' ? source.label : source.repo.label) : t('refAttach')}
      close={source ? () => choose(undefined) : picked ? () => pick(undefined) : close}
    >
      {source ? (
        <LinkedItems host={host} directory={directory} source={source} insert={insert} />
      ) : (
        <>
          {picked ? (
            <Load
              key={picked.guestId + '/' + picked.id}
              read={(signal) => host.api.resolveGuestReference(directory, picked, signal)}
            >
              {(part) => (
                <>
                  <Caption>{part.name}</Caption>
                  <Caption>{part.text}</Caption>
                  <ActionButton icon="plus" label={t('add')} onPress={() => insert(part)} />
                </>
              )}
            </Load>
          ) : (
            <>
              {!host.workspace && (
                <Load read={(signal) => host.api.references.repositories(directory, signal)}>
                  {(repos) =>
                    repos.map((repo) => (
                      <View key={JSON.stringify(repo.params) + repo.provider}>
                        <Caption>{repo.label + ' · ' + repo.params.instance}</Caption>
                        <Row label={t('refIssues')} link onPress={() => choose({ kind: 'issue', repo })} />
                        <Row
                          label={t(
                            repo.term === 'mergeRequest'
                              ? 'refMerge'
                              : repo.term === 'change'
                              ? 'refChanges'
                              : 'refPulls'
                          )}
                          link
                          onPress={() => choose({ kind: 'pull', repo })}
                        />
                        {repo.discussions && (
                          <Row label={t('refDiscuss')} link onPress={() => choose({ kind: 'discussion', repo })} />
                        )}
                      </View>
                    ))
                  }
                </Load>
              )}
              {!host.workspace && (
                <Load read={(signal) => host.settings.trackers(signal)}>
                  {(providers) =>
                    providers.map((p) => (
                      <Load key={p.id} read={(signal) => host.settings.trackerStatus(p.id, signal)}>
                        {(connected) =>
                          connected ? (
                            <Row
                              label={t('refTracker').replace('{provider}', p.name)}
                              link
                              onPress={() => choose({ kind: 'tracker', provider: p.id, label: p.name })}
                            />
                          ) : null
                        }
                      </Load>
                    ))
                  }
                </Load>
              )}
              <Caption>{t('plugins')}</Caption>
              <Field label={t('search')} value={value} onChange={edit} />
              <ActionButton icon="search" label={t('search')} onPress={() => search(value.trim())} />
              {query !== undefined && (
                <Load key={'query:' + query} read={(signal) => host.api.guestReferences(directory, query, signal)}>
                  {(rows) =>
                    rows.length ? (
                      rows.map((row) => (
                        <Row
                          key={row.guestId + '/' + row.id}
                          label={row.title}
                          detail={[row.label, row.subtitle].filter(Boolean).join(' · ')}
                          onPress={() => pick(row)}
                        />
                      ))
                    ) : (
                      <Caption>{t('noResults')}</Caption>
                    )
                  }
                </Load>
              )}
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
function LinkedItems({
  source,
  host,
  directory,
  insert,
}: {
  source: ReferenceSource;
  host: Connection;
  directory: string;
  insert: (part: PromptAttachment) => void;
}) {
  const { t } = useI18n();
  const [value, edit] = useState('');
  const [query, search] = useState('');
  const [cursors, move] = useState<string[]>([]);
  const [selection, select] = useState<ReferenceRow>();
  const api = host.api.references;
  const cursor = cursors.at(-1);
  if (selection)
    return (
      <>
        <Row icon="back" label={t('back')} onPress={() => select(undefined)} />
        <Load read={(signal) => api.resolve(directory, source, selection, signal)}>
          {(part) => (
            <>
              <Caption>{part.name}</Caption>
              <ActionButton icon="plus" label={t('refAttach')} onPress={() => insert(part)} />
              <Caption>{part.text}</Caption>
            </>
          )}
        </Load>
      </>
    );
  return (
    <>
      <Field label={t('search')} value={value} onChange={edit} />
      <ActionButton
        label={t('search')}
        icon="search"
        onPress={() => {
          search(value.trim());
          move([]);
        }}
      />
      {cursors.length > 0 && <Row icon="back" label={t('back')} onPress={() => move(cursors.slice(0, -1))} />}
      <Load key={JSON.stringify([query, cursor])} read={(signal) => api.list(directory, source, query, signal, cursor)}>
        {({ items, next }) => (
          <>
            {!items.length && <Caption>{t('noResults')}</Caption>}
            {items.map((row) => (
              <Row
                key={row.item.url}
                label={row.item.title}
                detail={
                  row.kind === 'tracker'
                    ? [row.item.identifier, row.item.instance].filter(Boolean).join(' · ')
                    : row.item.sourceRepo.owner + '/' + row.item.sourceRepo.repo + ' #' + row.item.number
                }
                onPress={() => select(row)}
              />
            ))}
            {next && !cursors.includes(next) && <Row label={t('more')} onPress={() => move(cursors.concat(next))} />}
          </>
        )}
      </Load>
    </>
  );
}
