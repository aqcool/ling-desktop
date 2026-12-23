import { GuestScope } from './ChatGuests';
import {
  matchGuestToolRule,
  rulesForCatalog,
  renderGuestToolHeader,
  templateOutputValue,
  resolveGuestToolCard,
} from '../../../ui/src/lib/guests/tool-cards';
import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Image, ScrollView, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { setStringAsync } from 'expo-clipboard';
import ChatMarkup from './ChatMarkup';
import ChatCode from './ChatCode';
import { toolDetails } from '../../../ui/src/lib/opencode/native-tools';
import { chatFilePath } from '@/lib/chatLinks';
import { WorkspaceFileView } from './WorkspaceFileView';
import {
  diagramImage,
  diagram,
  formula,
  markdown,
  pipeTable,
  type MarkdownNode,
} from '../../../ui/src/lib/opencode/native-content';
import { SecretCard, SharedPage } from './ChatHostTools';
import Constants from 'expo-constants';
import ChatPageFrame from './ChatPageFrame';
import ChatAppFrame from './ChatAppFrame';
import { Load } from './LivePanels';
import {
  toolViews,
  toolSecret,
  toolPage,
  type ChatLine,
  type ChatPart,
  type HostFile,
  type PromptAttachment,
} from '../../../ui/src/lib/opencode/native-host';
import { fileUri } from '@/lib/chatFiles';
import { usePalette } from '@/lib/theme';
import { useI18n } from '@/lib/i18n';
import { Caption, Card, Row, Sheet, Field, ActionButton, Info } from './Controls';
import { ReplyCard, type ReplyContext } from './ReplyCard';
import { useOpenLink } from './ChatRequests';

export function useCopy() {
  const { t } = useI18n();
  return async (text: string) => {
    try {
      if (!(await setStringAsync(text))) throw new Error();
    } catch {
      Alert.alert(t('actionFailed'));
    }
  };
}

type AddImage = (image: PromptAttachment) => void;
export function Attachment({
  file,
  annotate,
  attach,
}: {
  file: HostFile;
  annotate?: (note: string) => void;
  attach?: AddImage;
}) {
  const [drawing, draw] = useState(false);
  const c = usePalette();
  const { t } = useI18n();
  const [show, open] = useState(false);
  const [note, edit] = useState('');
  const uri = fileUri(file);
  const title = file.name || file.mime;
  const image = uri !== undefined && /^data:image\/(png|jpeg|webp|gif|heic|avif);base64,/i.test(uri);
  const link = useOpenLink();
  const url = file.uri ?? file.source?.uri;
  function preview() {
    const encoded = file.data ?? (uri?.startsWith('data:') ? uri.split(',', 2)[1] : undefined);
    if (!encoded || !file.mime.startsWith('text/')) return url?.startsWith('data:') ? title : url ?? title;
    try {
      return new TextDecoder().decode(Uint8Array.from(atob(encoded.slice(0, 524288)), (v) => v.charCodeAt(0)));
    } catch {
      return title;
    }
  }
  return (
    <>
      {image && (
        <Image
          accessibilityLabel={title}
          source={{ uri }}
          resizeMode="contain"
          style={{ height: 178, width: '100%' }}
        />
      )}
      <Row label={title} icon="file" link onPress={() => open(true)} />
      {show && (
        <Sheet
          title={title}
          close={() => {
            open(false);
            draw(false);
          }}
        >
          {image && attach && (
            <Row label={t(drawing ? 'preview' : 'drawImage')} icon="rename" onPress={() => draw(!drawing)} />
          )}
          {image && drawing && attach ? (
            <ChatMarkup
              key={title}
              uri={uri}
              dark={c.bg === '#000000'}
              dom={{
                useExpoDOMWebView: false,
                matchContents: true,
                scrollEnabled: false,
                allowFileAccess: false,
                style: { flex: 0 },
              }}
              labels={{
                draw: t('drawImage'),
                region: t('regionImage'),
                undo: t('undoStroke'),
                add: t('add'),
                error: t('actionFailed'),
              }}
              accept={async (value) => {
                if (!/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value) || value.length > 28_000_000)
                  throw new Error();
                attach({ type: 'upload', name: title.replace(/\.[^.]+$/, '') + '-marked.png', uri: value });
                if (annotate && note.trim()) annotate('[' + title + '] ' + note.trim());
                edit('');
                open(false);
                draw(false);
              }}
            />
          ) : image ? (
            <ScrollView maximumZoomScale={5}>
              <Image
                accessibilityLabel={title}
                resizeMode="contain"
                source={{ uri }}
                style={{ width: '100%', height: 400 }}
              />
            </ScrollView>
          ) : (
            <Text selectable style={{ color: c.ink }}>
              {preview()}
            </Text>
          )}
          {url && /^https?:\/\//i.test(url) && <Row label={url} link onPress={() => link(url)} />}
          {annotate && (
            <>
              <Field label={t('notes')} value={note} onChange={edit} multiline />
              <ActionButton
                icon="plus"
                label={t('add')}
                disabled={!note.trim()}
                onPress={() => {
                  annotate('[' + title + '] ' + note);
                  open(false);
                  edit('');
                }}
              />
            </>
          )}
        </Sheet>
      )}
    </>
  );
}

function Code({ lang, value }: { lang?: string | null; value: string }) {
  const { t } = useI18n();
  const c = usePalette();
  const copy = useCopy();
  const [raw, toggle] = useState(false);
  const [preview, show] = useState(false);
  const math = useMemo(
    () => (!raw && (lang === 'math' || lang === 'latex') ? formula(value) : null),
    [lang, value, raw]
  );
  const vector = useMemo(
    () => (!raw && lang === 'mermaid' ? diagramImage(value, c.tile, c.ink) : undefined),
    [raw, lang, value, c.tile, c.ink]
  );
  const text = useMemo(
    () => (!raw && !vector && lang === 'mermaid' ? diagram(value) : value),
    [value, lang, raw, vector]
  );
  return (
    <Card>
      <Row label={lang || t('code')} icon="copy" value={t('copy')} onPress={() => void copy(value)} />
      {math || vector ? (
        <WebView
          style={{ height: vector ? 300 : 85, backgroundColor: c.tile }}
          originWhitelist={['about:blank']}
          javaScriptEnabled={false}
          allowFileAccess={false}
          source={{
            html: `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><meta name="viewport" content="width=device-width"><body style="color:${
              c.ink
            };background:${c.tile}">${vector ? '<img style="width:100%" src="' + vector + '">' : math}`,
          }}
        />
      ) : (
        <ScrollView horizontal>
          <Text selectable style={{ padding: 12, fontFamily: 'monospace', fontSize: 13, color: c.ink }}>
            {text}
          </Text>
        </ScrollView>
      )}
      {!!lang && !['math', 'latex', 'mermaid'].includes(lang) && (
        <>
          <Row label={t('preview')} link onPress={() => show(true)} />
          {preview && (
            <Sheet title={lang} close={() => show(false)}>
              <ChatCode
                source={value}
                lang={lang}
                dark={c.bg === '#000000'}
                dom={{
                  useExpoDOMWebView: false,
                  matchContents: true,
                  scrollEnabled: false,
                  style: { flex: 0 },
                  allowFileAccess: false,
                }}
              />
            </Sheet>
          )}
        </>
      )}
      {(lang === 'mermaid' || lang === 'math' || lang === 'latex') && (
        <Row label={t(raw ? 'preview' : 'code')} onPress={() => toggle(!raw)} />
      )}
    </Card>
  );
}

export type TextFocus = { offset: number; length: number; reveal: (y: number) => void };
export function FocusedText({
  text,
  focus,
  body,
}: {
  text: string;
  focus: TextFocus;
  body: { fontSize: number; lineHeight: number };
}) {
  const c = usePalette();
  const layout = useRef<{ top?: number; line?: number; shown?: boolean }>({});
  function reveal() {
    const { top, line, shown } = layout.current;
    if (top === undefined || line === undefined || shown) return;
    layout.current.shown = true;
    focus.reveal(top + line);
  }
  return (
    <Text
      selectable
      style={{ ...body, color: c.ink }}
      onLayout={(e) => {
        layout.current.top = e.nativeEvent.layout.y;
        reveal();
      }}
      onTextLayout={(event) => {
        let cursor = 0;
        for (const line of event.nativeEvent.lines) {
          const start = text.indexOf(line.text, cursor);
          cursor = (start < 0 ? cursor : start) + line.text.length;
          if (cursor > focus.offset) {
            layout.current.line = line.y;
            reveal();
            break;
          }
        }
      }}
    >
      {text.slice(0, focus.offset)}
      <Text style={{ color: c.bg, backgroundColor: c.ink }}>
        {text.slice(focus.offset, focus.offset + focus.length)}
      </Text>
      {text.slice(focus.offset + focus.length)}
    </Text>
  );
}
export function Markdown({
  source,
  body,
  ctx,
}: {
  source: string;
  body: { fontSize: number; lineHeight: number };
  ctx: ReplyContext;
}) {
  const { nodes, source: parsed } = useMemo(() => markdown(source), [source]);
  const c = usePalette();
  const open = useOpenLink();
  const [path, preview] = useState<string>();
  const copy = useCopy();
  const { t } = useI18n();
  function draw(node: MarkdownNode, i: number): ReactNode {
    const children = 'children' in node ? node.children.map(draw) : undefined;
    const style = { ...body, color: c.ink, writingDirection: 'auto' as const };
    switch (node.type) {
      case 'heading':
        return (
          <Text
            key={i}
            selectable
            accessibilityRole="header"
            style={[style, { fontWeight: '700', fontSize: body.fontSize + Math.max(1, 7 - node.depth) }]}
          >
            {children}
          </Text>
        );
      case 'paragraph': {
        const first = node.children[0];
        if (node.position && node.position.start.line !== node.position.end.line) {
          const raw = parsed.slice(node.position.start.offset, node.position.end.offset);
          const rows = pipeTable(raw);
          if (rows)
            return (
              <Card key={i}>
                <ScrollView horizontal>
                  <View>
                    {rows.map((row, n) => (
                      <View key={n} style={{ flexDirection: 'row', backgroundColor: n % 2 ? c.secondary : c.tile }}>
                        {row.map((cell, j) => (
                          <Text
                            selectable
                            key={j}
                            style={[style, { width: 145, padding: 8, fontWeight: n ? '400' : '600' }]}
                          >
                            {(() => {
                              if (!/[*_~\x60\[\\]/.test(cell)) return cell;
                              const [block] = markdown(cell).nodes;
                              return block?.type === 'paragraph' ? block.children.map(draw) : cell;
                            })()}
                          </Text>
                        ))}
                      </View>
                    ))}
                  </View>
                </ScrollView>
                <Row icon="copy" label={t('copy')} onPress={() => void copy(raw)} />
              </Card>
            );
        }
        const math = first?.type === 'text' && node.children.length === 1 && /^\$\$([\s\S]+)\$\$$/.exec(first.value);
        if (math) return <Code key={i} lang="math" value={math[1]} />;
        if (first?.type === 'text' && node.children.length === 1 && /\$[^$\n]+\$/.test(first.value)) {
          const chunks = first.value.split(/(\$[^\s$](?:[^$\n]*?[^\s$])?\$)/);
          if (chunks.length > 1 && chunks.length <= 65) {
            const html = chunks
              .map((chunk, n) => {
                if (n % 2) {
                  const math = formula(chunk.slice(1, -1));
                  if (math) return math;
                }
                return chunk.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
              })
              .join('');
            return (
              <WebView
                key={i}
                style={{
                  height: Math.min(280, 64 + Math.ceil(first.value.length / 35) * body.lineHeight),
                  backgroundColor: c.bg,
                }}
                javaScriptEnabled={false}
                allowFileAccess={false}
                originWhitelist={['about:blank']}
                source={{
                  html: `<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'"><meta name="viewport" content="width=device-width"><body style="margin:0;background:${c.bg};color:${c.ink};font:${body.fontSize}px/${body.lineHeight}px system-ui">${html}`,
                }}
              />
            );
          }
        }
        return (
          <Text selectable key={i} style={style}>
            {children}
          </Text>
        );
      }
      case 'strong':
        return (
          <Text key={i} style={{ fontWeight: '700' }}>
            {children}
          </Text>
        );
      case 'emphasis':
        return (
          <Text key={i} style={{ fontStyle: 'italic' }}>
            {children}
          </Text>
        );
      case 'link':
      case 'image':
        return (
          <Text
            key={i}
            accessibilityRole="link"
            style={{ textDecorationLine: 'underline' }}
            onPress={() => {
              const local = chatFilePath(ctx.item.directory, node.url);
              if (local) preview(local);
              else open(node.url);
            }}
          >
            {node.type === 'image' ? node.alt || node.url : children}
          </Text>
        );
      case 'text':
        return node.value.split(/(~~[^~\n]+~~)/).map((piece, j) =>
          j % 2 ? (
            <Text key={i + '-' + j} style={{ textDecorationLine: 'line-through' }}>
              {piece.slice(2, -2)}
            </Text>
          ) : (
            piece
          )
        );
      case 'html':
        return (
          <Text key={i} selectable style={style}>
            {node.value}
          </Text>
        );
      case 'inlineCode':
        return (
          <Text key={i} style={{ fontFamily: 'monospace', backgroundColor: c.secondary }}>
            {node.value}
          </Text>
        );
      case 'code':
        return node.lang === 'openui-lang' ? (
          <ReplyCard {...ctx} key={i} source={node.value} meta={node.meta} />
        ) : (
          <Code key={i} lang={node.lang} value={node.value} />
        );
      case 'blockquote':
        return (
          <View key={i} style={{ borderStartWidth: 3, borderColor: c.muted, paddingStart: 12 }}>
            {children}
          </View>
        );
      case 'list':
        return (
          <View key={i} style={{ gap: 7 }}>
            {children?.map((child, n) => (
              <View key={n} style={{ flexDirection: 'row', gap: 8 }}>
                <Text style={style}>{node.ordered ? String((node.start ?? 1) + n) + '.' : '•'}</Text>
                <View style={{ flex: 1 }}>{child}</View>
              </View>
            ))}
          </View>
        );
      case 'listItem':
        return <View key={i}>{children}</View>;
      case 'break':
        return '\n';
      case 'thematicBreak':
        return <View key={i} style={{ height: 1, backgroundColor: c.secondary }} />;
      default:
        return 'value' in node ? node.value : children;
    }
  }
  return (
    <View style={{ gap: 9 }}>
      {path && (
        <WorkspaceFileView api={ctx.api} session={ctx.item} path={path} close={() => preview(undefined)} readOnly={!!ctx.item.readOnly}/>
      )}
      {nodes.map((node, i) =>
        node.type === 'text' ? (
          <Text style={{ ...body, color: c.ink }} key={i}>
            {node.value}
          </Text>
        ) : (
          draw(node, i)
        )
      )}
    </View>
  );
}

function McpView({
  ctx,
  view,
  append,
}: {
  ctx: ReplyContext;
  view: ReturnType<typeof toolViews>[number];
  append: (text: string) => void;
}) {
  const c = usePalette();
  const { t, code } = useI18n();
  const openLink = useOpenLink();
  const [failed, fail] = useState(false);
  const [controller, setController] = useState<AbortController>();
  useEffect(() => {
    const next = new AbortController();
    setController(next);
    return () => next.abort();
  }, []);
  if (!controller) return null;
  const { api, item } = ctx;
  const { signal } = controller;
  if (failed) return <Caption>{t('loadFailed')}</Caption>;
  return (
    <Load read={(signal) => api.mcpRead(item, view.server, view.resourceUri, signal)}>
      {(resource) =>
        resource && (
          <ChatAppFrame
            resource={resource}
            view={view}
            version={Constants.expoConfig?.version ?? ''}
            dark={c.bg === '#000000'}
            locale={code}
            dom={{
              useExpoDOMWebView: false,
              matchContents: true,
              scrollEnabled: false,
              allowFileAccess: false,
              sharedCookiesEnabled: false,
              style: { flex: 0 },
            }}
            fail={async () => fail(true)}
            call={async (name, args) => {
              if (signal.aborted || ctx.disabled) throw new Error('Unavailable');
              return api.mcpCall(item, view.server, name, args, signal);
            }}
            read={async (uri) => {
              const resource = await api.mcpRead(item, view.server, uri, signal);
              if (!resource) throw new Error('Unavailable');
              return resource;
            }}
            message={async (text) => {
              if (!signal.aborted && typeof text === 'string') append(text);
            }}
            link={async (url) => {
              if (!signal.aborted && typeof url === 'string') openLink(url);
            }}
          />
        )
      }
    </Load>
  );
}

type ToolContext = ReplyContext & { openChild: (id: string) => void };
function Tool({
  part,
  ctx,
  tools,
  annotate,
  attach,
}: {
  part: Extract<ChatPart, { type: 'tool' }>;
  ctx: ToolContext;
  tools: boolean;
  annotate: (note: string) => void;
  attach?: AddImage;
}) {
  const { t } = useI18n();
  const c = usePalette();
  const [expanded, toggle] = useState(false);
  const [note, edit] = useState('');
  const { state, id } = part;
  const details = useMemo(
    () => (tools ? toolDetails(part, ctx.item.directory) : undefined),
    [part, tools, ctx.item.directory]
  );
  const command = details?.command;
  const [showFile, previewFile] = useState<string>();
  const { guests, open } = useContext(GuestScope);
  const rule = matchGuestToolRule(rulesForCatalog(guests), part.name);
  const guest = rule && guests.find((g) => g.id === rule.guestId);
  const output = rule ? state.content?.flatMap((v) => (v.type === 'text' ? [v.text] : [])).join('\n') : undefined;
  const header =
    rule &&
    renderGuestToolHeader(rule, {
      input: typeof state.input === 'string' ? undefined : state.input,
      metadata: state.metadata,
      output,
    });
  const result = rule && state.status === 'completed' ? resolveGuestToolCard(rule, templateOutputValue(output)) : null;
  const page = toolPage(part);
  const secret = toolSecret(part);
  const later = page?.ask.kind === 'later' && id ? ctx.laterPages?.get(id) : undefined;
  const waiting =
    later?.status === 'open' ||
    (page?.ask.kind === 'waiting' && (ctx.paired || (!!id && ctx.pendingPages?.includes(id) === true)));
  const status = state.status === 'completed' ? 'completed' : state.status === 'error' ? 'errors' : 'running';
  const callId = id;
  const link = useOpenLink();
  const drawing = page?.ask.kind === 'drawing';
  const [loaded, didLoad] = useState(false);
  useEffect(() => {
    if (!loaded || !drawing || !callId || ctx.disabled) return;
    const controller = new AbortController();
    void ctx.api.answerPage(ctx.item, callId, { drawn: true }, controller.signal).catch(() => {
      if (!controller.signal.aborted) Alert.alert(t('actionFailed'));
    });
    return () => controller.abort();
  }, [ctx.api, ctx.item.id, ctx.disabled, callId, drawing, loaded]);
  const answer = (declined: boolean) => {
    if (!callId) return;
    void ctx.run((item, signal) =>
      ctx.api.answerPage(
        item,
        callId,
        declined ? { declined: true } : { summary: note.slice(0, 500), data: { note } },
        signal
      )
    );
  };
  return (
    <>
      {toolViews(part, ctx.item.id, ctx.messageId).map((view) => (
        <McpView
          key={JSON.stringify([ctx.item.id, ctx.messageId, view.server, view.resourceUri, view.key])}
          view={view}
          ctx={ctx}
          append={annotate}
        />
      ))}
      {secret && ctx.paired && <SecretCard ctx={ctx} secret={secret} />}
      {page?.share && callId && ctx.paired && <SharedPage ctx={ctx} callId={callId} />}
      {page && callId && (
        <>
          {page.title && <Caption>{page.title}</Caption>}
          {page.ui ? (
            <ReplyCard {...ctx} source={page.ui} page={{ callId, waiting, drawn: () => didLoad(true) }} />
          ) : (
            !!page.html && (
              <>
                <ChatPageFrame
                  html={page.html}
                  title={page.title || part.name}
                  dark={c.bg === '#000000'}
                  dom={{
                    useExpoDOMWebView: false,
                    matchContents: true,
                    scrollEnabled: false,
                    allowFileAccess: false,
                    sharedCookiesEnabled: false,
                    style: { flex: 0 },
                  }}
                  state={{
                    waiting: waiting && !ctx.disabled,
                    answer: page.ask.kind === 'answered' ? page.ask.data : later?.data ?? null,
                  }}
                  note={note}
                  noteLabel={t('notes')}
                  failure={t('actionFailed')}
                  decline={t('deny')}
                  drawn={async () => didLoad(true)}
                  link={async (url) => link(url)}
                  submit={async (proposal) => {
                    if (!waiting || ctx.disabled) return false;
                    const confirmed = await new Promise<boolean>((resolve) =>
                      Alert.alert(
                        t(proposal ? 'submitAnswer' : 'deny'),
                        proposal?.summary,
                        [
                          { text: t('cancel'), style: 'cancel', onPress: () => resolve(false) },
                          { text: t('confirm'), onPress: () => resolve(true) },
                        ],
                        { cancelable: true, onDismiss: () => resolve(false) }
                      )
                    );
                    if (!confirmed) return false;
                    let accepted = false;
                    await ctx.run(async (item, signal) => {
                      await ctx.api.answerPage(item, callId, proposal ?? { declined: true }, signal);
                      accepted = !signal.aborted;
                    });
                    return accepted;
                  }}
                />
                {waiting && (
                  <>
                    <Field label={t('notes')} value={note} onChange={edit} multiline />
                    <ActionButton
                      label={t('submitAnswer')}
                      icon="send"
                      disabled={ctx.disabled || !note.trim()}
                      onPress={() => answer(false)}
                    />
                  </>
                )}
              </>
            )
          )}
          {waiting && <Row label={t('deny')} disabled={ctx.disabled} onPress={() => answer(true)} />}
          {page.ask.kind === 'answered' && <Caption>{page.ask.summary}</Caption>}
          {later?.status === 'answered' && <Caption>{later.summary}</Caption>}
          {(later?.status === 'declined' || page.ask.kind === 'declined') && <Caption>{t('pageDeclined')}</Caption>}
          {(later?.status === 'ui-not-drawn' || page.ask.kind === 'not-drawn') && (
            <Caption>{t('pageNotDrawn')}</Caption>
          )}
          {later?.undelivered && <Caption>{t('pageUndelivered')}</Caption>}
        </>
      )}
      {result &&
        (result.kind === 'card' ? [result.card] : result.rows).map((card, index) => (
          <Card key={index}>
            <View style={{ gap: 6, padding: 12 }}>
              <Caption>{[card.label, card.title, card.status?.text].filter(Boolean).join(' · ')}</Caption>
              {card.fields.map((f, i) => (
                <Text key={i} selectable style={{ color: c.ink }}>
                  {f.label} · {f.value}
                </Text>
              ))}
              {card.link && (
                <Row
                  label={card.link.label}
                  link
                  onPress={() => {
                    if (card.link) link(card.link.url);
                  }}
                />
              )}
              {card.open && guest && guest.entry && (guest.entryMobile || guest.attach === 'dialog') && (
                <Row
                  label={card.open.label}
                  link
                  onPress={() => {
                    if (guest.entry && card.open)
                      open({
                        guest,
                        entry: guest.entry,
                        item: { kind: 'tool', tool: part.name, value: card.open.value },
                      });
                  }}
                />
              )}
            </View>
          </Card>
        ))}
      {tools && details && (
        <Row
          label={header?.title || part.name}
          value={t(status)}
          detail={state.error?.message ?? header?.subtitle ?? details?.detail}
          icon={expanded ? 'down' : 'next'}
          onPress={() => toggle(!expanded)}
        />
      )}
      {tools && expanded && details && (
        <>
          {details.child && (
            <Row
              label={t('subagent')}
              detail={details.child}
              link
              disabled={ctx.disabled}
              onPress={() => details.child && ctx.openChild(details.child)}
            />
          )}
          {details.tasks?.map((item, i) => (
            <Info key={i} label={item.content} value={item.status} />
          ))}
          {details.calls.map((call, i) => (
            <Info key={i} label={[call.tool, call.action].filter(Boolean).join(' · ')} value={call.status ?? ''} />
          ))}
          {details.files.map(({ file, path, change }) => (
            <View key={file}>
              <Row
                label={file}
                icon="file"
                link={!!path}
                disabled={!path || change?.status === 'deleted'}
                value={
                  change
                    ? [
                        change.additions !== undefined ? '+' + change.additions : '',
                        change.deletions !== undefined ? '−' + change.deletions : '',
                      ]
                        .filter(Boolean)
                        .join(' ')
                    : undefined
                }
                onPress={() => previewFile(path)}
              />
              {!!change?.patch && <Code lang="diff" value={change.patch} />}
            </View>
          ))}
          {showFile && (
            <WorkspaceFileView api={ctx.api} session={ctx.item} path={showFile} close={() => previewFile(undefined)} readOnly={!!ctx.item.readOnly}/>
          )}
          {command && <Code lang="bash" value={command} />}
          {state.input !== undefined && !command && !details.tasks?.length && (
            <Code value={typeof state.input === 'string' ? state.input : JSON.stringify(state.input, null, 2)} />
          )}
          {state.content?.map(
            (v, i) =>
              v.type === 'text' &&
              (command || details.patch ? (
                <Code key={i} lang={command ? 'text' : 'diff'} value={v.text} />
              ) : (
                <Text selectable key={i} style={{ color: c.ink }}>
                  {v.text}
                </Text>
              ))
          )}
          {state.metadata &&
            typeof state.metadata.diff === 'string' &&
            !details.files.some((entry) => entry.change?.patch === state.metadata?.diff) && (
              <Code lang="diff" value={state.metadata.diff} />
            )}
          {state.data !== undefined && <Code value={JSON.stringify(state.data, null, 2)} />}
        </>
      )}
      {state.content?.map(
        (v, i) => v.type === 'file' && <Attachment key={i} file={v} annotate={annotate} attach={attach} />
      )}
    </>
  );
}
export function ChatContent({
  line,
  focus,
  ctx,
  tools,
  body,
  annotate,
  attach,
}: {
  line: ChatLine;
  focus?: TextFocus;
  ctx: ToolContext;
  tools: boolean;
  body: { fontSize: number; lineHeight: number };
  annotate: (note: string) => void;
  attach?: AddImage;
}) {
  const { t } = useI18n();
  const c = usePalette();
  const [expanded, show] = useState<number>();
  let position = 0;
  return (
    <>
      {line.parts?.map((part, i) => {
        if (part.type === 'tool')
          return <Tool key={part.id ?? i} part={part} ctx={ctx} tools={tools} annotate={annotate} attach={attach} />;
        if (part.type === 'reasoning')
          return (
            <View key={i}>
              <Row
                label={t('reasoning')}
                icon={expanded === i ? 'down' : 'next'}
                onPress={() => show(expanded === i ? undefined : i)}
              />
              {expanded === i && (
                <Text selectable style={{ ...body, color: c.muted }}>
                  {part.text}
                </Text>
              )}
            </View>
          );
        const start = position;
        position += part.text.length + 2;
        if (focus && focus.offset < start + part.text.length && focus.offset + focus.length > start) {
          const offset = Math.max(0, focus.offset - start);
          return (
            <FocusedText
              key={line.id + '-' + i + '-' + focus.offset + '-' + focus.length}
              text={part.text}
              body={body}
              focus={{
                offset,
                length: focus.offset + focus.length - start - offset,
                reveal: focus.offset < start ? () => {} : focus.reveal,
              }}
            />
          );
        }
        return <Markdown key={i} source={part.text} body={body} ctx={ctx} />;
      })}
    </>
  );
}
