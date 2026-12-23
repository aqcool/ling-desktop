import { shareRows, selectedRows } from '@/lib/chatSelection';
import { setImageAsync, setStringAsync } from 'expo-clipboard';
import { quoteAt, type ChatQuoteAnchor } from '../../../ui/src/lib/chatQuoteText';
import { searchText, findMatches } from '@/lib/chatSearch';
import { GuestActions } from './ChatGuests';
import ChatImage from './ChatImage';
import { useState, useEffect, useRef } from 'react';
import { Alert, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import type { ChatLine, HostSession, NativeHost, PromptAttachment } from '../../../ui/src/lib/opencode/native-host';
import type { Connection } from '@/lib/hosts';
import { chatFilePath } from '@/lib/chatLinks';
import { restoreParts, fileUri } from '@/lib/chatFiles';
import { usePalette } from '@/lib/theme';
import { useI18n } from '@/lib/i18n';
import { ActionButton, Caption, Card, Field, Row, Sheet, Search } from './Controls';
import { Load } from './LivePanels';
import { useCopy } from './ChatContent';
import type { Run } from './ChatRequests';

export function linkFor(item: HostSession, line?: ChatLine) {
  return 'ling://session/' + encodeURIComponent(item.id) + (line ? '?message=' + encodeURIComponent(line.id) : '');
}
export function useExport() {
  const { t } = useI18n();
  return async (item: HostSession, lines: ChatLine[]) => {
    const parts = lines.map((line) => {
      const heading =
        line.kind === 'user'
          ? t('message')
          : line.kind === 'assistant'
          ? 'Ling'
          : line.kind === 'error'
          ? t('errors')
          : line.event ?? t('queue');
      const body =
        line.parts
          ?.flatMap((p) =>
            p.type === 'text'
              ? [p.text]
              : p.type === 'tool'
              ? [p.name, ...(p.state.content?.map((o) => (o.type === 'text' ? o.text : o.name || o.mime)) ?? [])]
              : []
          )
          .join('\n\n') ?? line.text;
      return ['## ' + heading, body, ...(line.attachments?.map((f) => f.name ?? f.mime) ?? [])].join('\n\n');
    });
    try {
      await Share.share({ message: ['# ' + (item.title || item.id), ...parts].join('\n\n') });
    } catch {
      Alert.alert(t('actionFailed'));
    }
  };
}
export function Diff({ api, item, from, to }: { api: NativeHost; item: HostSession; from?: string; to?: string }) {
  const { t } = useI18n();
  const c = usePalette();
  const [filePath, show] = useState<string>();
  return (
    <Load read={(signal) => api.diff(item, signal, from, to)}>
      {(files) =>
        files.length ? (
          files.map((file) => (
            <Card key={file.file}>
              <Caption>
                {file.file} · +{file.additions} −{file.deletions}
              </Caption>
              <ScrollView horizontal>
                <Text selectable style={{ color: c.ink, fontFamily: 'monospace', fontSize: 12, padding: 10 }}>
                  {file.patch}
                </Text>
              </ScrollView>
              {file.more && <Caption>…</Caption>}
              {chatFilePath(item.directory, file.file) && (
                <Row
                  label={t(filePath === file.file ? 'hide' : 'preview')}
                  icon="file"
                  onPress={() => show(filePath === file.file ? undefined : file.file)}
                />
              )}
              {filePath === file.file && (
                <Load
                  read={(signal) => api.preview(item.directory, chatFilePath(item.directory, file.file) ?? '', signal)}
                >
                  {(text) => (
                    <Text selectable style={{ fontFamily: 'monospace', color: c.ink }}>
                      {text}
                    </Text>
                  )}
                </Load>
              )}
            </Card>
          ))
        ) : (
          <Caption>{t('noChanges')}</Caption>
        )
      }
    </Load>
  );
}

type ExportMode = 'share' | 'copy' | 'image';
function ShareSelection({
  api,
  current,
  rows: initialRows,
  initial,
  close,
}: {
  api: NativeHost;
  current: HostSession;
  rows: ReturnType<typeof shareRows>;
  initial: string;
  close: () => void;
}) {
  const { t } = useI18n();
  const [rows, updateRows] = useState(initialRows);
  const [keys, choose] = useState(() => rows.filter((r) => r.ids.includes(initial)).map((r) => r.unit.key));
  const [pending, start] = useState<ExportMode>();
  const [selected, prepare] = useState<typeof rows>();
  const controller = useRef<AbortController | null>(null);
  const [limit, more] = useState(() => Math.max(60, rows.length - rows.findIndex((r) => r.ids.includes(initial))));
  useEffect(() => () => controller.current?.abort(), []);
  function finish() {
    controller.current = null;
    start(undefined);
    prepare(undefined);
  }
  async function begin(mode: ExportMode) {
    if (controller.current || !keys.length) return;
    const handle = new AbortController();
    controller.current = handle;
    start(mode);
    try {
      const fresh = await api.history(current, handle.signal);
      if (handle.signal.aborted) return;
      const next = shareRows(fresh);
      const valid = selectedRows(rows, keys, next);
      if (valid.length !== keys.length) {
        updateRows(next);
        choose(valid.map((r) => r.unit.key));
        finish();
        Alert.alert(t('selectionMissing'));
        return;
      }
      prepare(valid);
    } catch {
      if (!handle.signal.aborted) {
        finish();
        Alert.alert(t('actionFailed'));
      }
    }
  }
  const locked = !!pending || !keys.length;
  return (
    <>
      <ActionButton
        icon="send"
        label={t('exportMarkdown') + ' · ' + keys.length}
        disabled={locked}
        onPress={() => void begin('share')}
      />
      <Row icon="copy" label={t('copyMarkdown')} disabled={locked} onPress={() => void begin('copy')} />
      <Row icon="copy" label={t('copyImage')} disabled={locked} onPress={() => void begin('image')} />
      {selected && pending && (
        <ChatImage
          turns={
            pending === 'image'
              ? selected.map(({ unit, files }) => ({
                  prompt: unit.kind === 'prompt',
                  author: unit.kind === 'prompt' ? t('message') : unit.modelID || 'Ling',
                  text: unit.kind === 'prompt' ? unit.text : unit.segments.join('\n\n'),
                  images: files.flatMap((file) => {
                    const uri = fileUri(file);
                    return uri && /^data:image\/(png|jpeg|webp|gif|avif);base64,/i.test(uri) ? [uri] : [];
                  }),
                }))
              : []
          }
          markdown={pending !== 'image' ? selected.map((r) => r.unit) : undefined}
          dom={{ useExpoDOMWebView: false, style: { height: 1, flex: 0 }, allowFileAccess: false }}
          copy={async (value) => {
            if (!controller.current || controller.current.signal.aborted) return;
            try {
              if (!value) throw new Error();
              if (pending === 'image') await setImageAsync(value);
              else if (pending === 'copy') {
                if (!(await setStringAsync(value))) throw new Error();
              } else if ((await Share.share({ message: value })).action === Share.dismissedAction) return;
              if (!controller.current.signal.aborted) close();
            } catch {
              if (!controller.current?.signal.aborted)
                Alert.alert(t(pending === 'image' ? 'copyImageFailed' : 'actionFailed'));
            } finally {
              finish();
            }
          }}
        />
      )}
      {rows.length > limit && <Row label={t('more')} onPress={() => more(limit + 60)} />}
      {rows.slice(-limit).map(({ unit }) => (
        <Row
          key={unit.key}
          label={unit.kind === 'prompt' ? unit.text : unit.segments.join('\n\n')}
          detail={unit.kind === 'prompt' ? t('message') : unit.modelID || 'Ling'}
          disabled={!!pending}
          checked={keys.includes(unit.key)}
          onPress={() => choose(keys.includes(unit.key) ? keys.filter((k) => k !== unit.key) : [...keys, unit.key])}
        />
      ))}
      {!rows.length && <Caption>{t('noResults')}</Caption>}
    </>
  );
}

export function MessageMenu({
  host,
  current,
  lines,
  line,
  disabled,
  close,
  run,
  select,
  replace,
  attach,
  compare,
}: {
  host: Connection;
  current: HostSession;
  lines: ChatLine[];
  line: ChatLine;
  disabled: boolean;
  close: () => void;
  run: Run;
  select: (item: HostSession) => void;
  replace: (text: string, parts: PromptAttachment[]) => void;
  attach: (part: PromptAttachment) => void;
  compare: () => void;
}) {
  const { t } = useI18n();
  const copy = useCopy();
  const [page, show] = useState<'diff' | 'select' | 'quote'>();
  const c = usePalette();
  const [comment, setComment] = useState('');
  const [selection, selectRange] = useState({ start: 0, end: 0 });
  const index = lines.findIndex((l) => l.id === line.id);
  const turn = lines
    .slice(0, index + 1)
    .reverse()
    .find((l) => l.kind === 'user');
  const next = lines.slice(index + 1).find((l) => l.kind !== 'error' && l.kind !== 'queued');
  const pinned = current.pinned?.includes(line.id);
  const { api } = host;
  const user = line.kind === 'user';
  const canEdit =
    !host.drafts.pending(current.id) && !host.drafts.read(current.id) && !host.drafts.attachments(current.id).length;
  const selected = selection.end > selection.start ? line.text.slice(selection.start, selection.end) : line.text;
  const quote = selected.trim();
  const start = (selection.end > selection.start ? selection.start : 0) + selected.indexOf(quote);
  const anchor = quoteAt(line.text, start, start + quote.length);
  const reference: PromptAttachment = {
    type: 'reference',
    name: quote.slice(0, 100),
    payload: { kind: 'chat-quote', messageId: line.id, quote, anchor, text: comment.trim() },
    text: ['Quoted from message ' + line.id + ':', quote, comment.trim()].filter(Boolean).join('\n'),
  };
  const keepForEdit = (item: HostSession) => {
    if (host.drafts.read(item.id) || host.drafts.attachments(item.id).length) throw new Error('Draft changed');
    const parts = restoreParts(line, item.directory);
    if (!parts) throw new Error('Attachment unavailable');
    // Save first. The server can accept a cancellation after the user switches sessions.
    replace(line.text, parts);
  };
  const changes = (files: boolean, edit = false) => {
    if (!user || current.revert || disabled) return;
    Alert.alert(
      t(edit ? 'editResend' : files ? 'rewindFiles' : 'rewindChat'),
      edit ? t('editHint') : line.text.slice(0, 140),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('confirm'),
          style: 'destructive',
          onPress: () => {
            close();
            void run(async (item, signal) => {
              if (edit) keepForEdit(item);
              await api.rewind(item, line.id, files, signal);
            });
          },
        },
      ]
    );
  };
  const dequeue = (edit: boolean) => {
    close();
    void run(async (item, signal) => {
      if (edit) keepForEdit(item);
      if (line.queued) await api.changeQueue(item, line.queued, edit ? 'edit' : 'cancel', signal);
      else await api.queue(item, line.id, 'cancel', signal);
    });
  };
  return (
    <Sheet
      title={page === 'select' ? t('selectMessages') : page === 'diff' ? t('changes') : t('message')}
      close={close}
    >
      {page === 'quote' ? (
        <>
          <TextInput
            multiline
            readOnly
            selectTextOnFocus
            value={line.text}
            style={{ color: c.ink, fontSize: 16, maxHeight: 340 }}
            onSelectionChange={(e) => selectRange(e.nativeEvent.selection)}
          />
          <GuestActions session={current} line={line} selection={quote} close={close} />
          <Field label={t('commentOn')} value={comment} onChange={setComment} multiline />
          <ActionButton
            icon="chat"
            label={t('quoteMessage')}
            disabled={!quote}
            onPress={() => {
              attach(reference);
              close();
            }}
          />
          {current.links?.kind !== 'btw' && !current.revert && canEdit && (
            <Row
              label={t('askAside')}
              disabled={!quote || !!current.readOnly}
              onPress={() => {
                replace('/btw ' + comment.trim(), [
                  {
                    ...reference,
                    text: 'Quoted from message ' + line.id + ':\n' + quote,
                    payload: { kind: 'chat-quote', messageId: line.id, quote, anchor, text: '' },
                  },
                ]);
                close();
              }}
            />
          )}
          {!host.space && (
            <Row
              label={t('noteSelection')}
              disabled={!quote || quote.length > 3000}
              value={quote.length > 3000 ? quote.length + '/3000' : undefined}
              onPress={() => {
                close();
                void run(async (item, signal) => {
                  await api.saveSelection(item, line.id, quote, signal);
                  if (!signal.aborted) Alert.alert(t('noteAdded'));
                });
              }}
            />
          )}
        </>
      ) : page === 'diff' ? (
        <Diff api={api} item={current} from={turn?.id} />
      ) : page === 'select' ? (
        <Load read={async (signal) => shareRows(await api.history(current, signal))}>
          {(rows) => <ShareSelection api={api} current={current} rows={rows} initial={line.id} close={close} />}
        </Load>
      ) : (
        <>
          {line.time && (
            <Caption>
              {new Date(line.time.created).toLocaleString()}{' '}
              {line.time.completed && ' · ' + ((line.time.completed - line.time.created) / 1000).toFixed(1) + 's'}
            </Caption>
          )}
          {line.model && (
            <Caption>
              {[line.agent, line.model.providerID, line.model.id, line.model.variant].filter(Boolean).join(' · ')}
            </Caption>
          )}
          {line.tokens && (
            <Caption>
              ↓ {line.tokens.input} ↑ {line.tokens.output} · {t('reasoning')} {line.tokens.reasoning} ·{' '}
              {line.cost !== undefined ? '$' + line.cost.toFixed(5) : ''}
            </Caption>
          )}
          {line.kind === 'queued' ? (
            <>
              {line.queued ? (
                (['up', 'down'] as const).map((direction) => {
                  const entry = line.queued;
                  if (!entry?.[direction]) return null;
                  return (
                    <Row
                      key={direction}
                      disabled={disabled}
                      label={t(direction === 'up' ? 'starterUp' : 'starterDown').replace('{label}', t('message'))}
                      onPress={() => {
                        close();
                        void run((item, signal) => api.changeQueue(item, entry, direction, signal));
                      }}
                    />
                  );
                })
              ) : (
                <Row
                  label={t(line.delivery === 'steer' ? 'afterReply' : 'send')}
                  disabled={disabled}
                  onPress={() => {
                    close();
                    void run((item, signal) =>
                      api.queue(item, line.id, line.delivery === 'steer' ? 'queue' : 'steer', signal)
                    );
                  }}
                />
              )}
              {(!line.queued || line.queued.editable) && (
                <Row label={t('edit')} disabled={disabled || !canEdit} onPress={() => dequeue(true)} />
              )}
              <Row label={t('withdraw')} disabled={disabled} onPress={() => dequeue(false)} />
            </>
          ) : (
            <>
              {!!line.text && (
                <Row
                  label={t('copy')}
                  icon="copy"
                  onPress={() => {
                    void copy(line.text);
                    close();
                  }}
                />
              )}
              <Row
                label={t('copyLink')}
                onPress={() => {
                  void copy(linkFor(current, line));
                  close();
                }}
              />
              <GuestActions session={current} line={line} close={close} />
              {!!line.text && <Row label={t('quoteMessage')} icon="chat" onPress={() => show('quote')} />}
              {line.time && (user || line.kind === 'assistant') && (
                <Row
                  label={t(pinned ? 'unpinContext' : 'pinContext')}
                  icon={pinned ? 'unpin' : 'pin'}
                  disabled={disabled || !!current.revert}
                  onPress={() => {
                    close();
                    void run((item, signal) => api.pin(item, line, !pinned, signal));
                  }}
                />
              )}
              {user && (
                <Row
                  label={t('editResend')}
                  disabled={disabled || !canEdit || !!current.revert}
                  onPress={() => changes(false, true)}
                />
              )}
              {user && <Row label={t('askModels')} disabled={disabled} onPress={compare} />}
              {(user || line.kind === 'assistant') && (
                <Row
                  label={t('forkHere')}
                  icon="move"
                  disabled={disabled}
                  onPress={() => {
                    close();
                    void run(async (item, signal) => {
                      const child = await api.fork(item, signal, user ? line.id : next?.id);
                      if (!signal.aborted) select(child);
                    });
                  }}
                />
              )}
              {user && !current.revert && (
                <>
                  <Row label={t('rewindChat')} disabled={disabled} onPress={() => changes(false)} />
                  <Row label={t('rewindFiles')} disabled={disabled} onPress={() => changes(true)} />
                </>
              )}
              {!!turn && <Row label={t('changes')} icon="file" link onPress={() => show('diff')} />}
              <Row label={t('selectMessages')} icon="list" link onPress={() => show('select')} />
            </>
          )}
        </>
      )}
    </Sheet>
  );
}

export type SearchHits = {
  matches: { id: string; offset: number }[];
  index: number;
  query: string;
  anchor?: ChatQuoteAnchor;
};
export function HistorySearch({
  host,
  current,
  prompts,
  jump,
  close,
}: {
  host: Connection;
  current: HostSession;
  prompts: boolean;
  jump: (line: ChatLine, count: number, results?: SearchHits) => void;
  close: () => void;
}) {
  const { t } = useI18n();
  const c = usePalette();
  const [query, filter] = useState('');
  const [limit, more] = useState(60);
  return (
    <Sheet title={t(prompts ? 'promptNavigator' : 'search')} close={close}>
      <Search placeholder={t('search')} value={query} onChange={filter} />
      <Load read={(signal) => host.api.history(current, signal)}>
        {(all) => {
          const term = query.trim();
          const matches = findMatches(all, term, prompts);
          return (
            <View>
              {matches.slice(0, limit).map(({ line, offset: i }, index) => {
                const text = searchText(line) || t('files');
                const left = Math.max(0, i - 35);
                return (
                  <Pressable
                    key={line.id + '-' + i}
                    accessibilityRole="button"
                    onPress={() =>
                      jump(
                        line,
                        all.length,
                        term && !prompts
                          ? {
                              matches: matches.map(({ line, offset }) => ({ id: line.id, offset })),
                              index,
                              query: term,
                            }
                          : undefined
                      )
                    }
                    style={{ paddingVertical: 12, borderBottomWidth: 1, borderColor: c.secondary }}
                  >
                    {current.pinned?.includes(line.id) && <Caption>{t('pin')}</Caption>}
                    <Text numberOfLines={3} style={{ fontSize: 16, color: c.ink }}>
                      {left ? '…' : ''}
                      {text.slice(left, i)}
                      <Text style={{ fontWeight: '700', color: c.bg, backgroundColor: c.ink }}>
                        {text.slice(i, i + term.length)}
                      </Text>
                      {text.slice(i + term.length)}
                    </Text>
                  </Pressable>
                );
              })}
              {!matches.length && <Caption>{t('noResults')}</Caption>}
              {matches.length > limit && <Row label={t('more')} onPress={() => more(limit + 60)} />}
            </View>
          );
        }}
      </Load>
    </Sheet>
  );
}
