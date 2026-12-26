import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { uuid } from 'expo';
import type { FileEditorContribution } from '@ling/sdk';
import type { NativeHost, HostSession } from '../../../ui/src/lib/opencode/native-host';
import type { ChatGuest } from '../../../ui/src/lib/opencode/native-guests';
import { FileEditorConflict, type NativeEditorFile } from '../../../ui/src/lib/opencode/native-file-editor';
import { findGuestFileEditor } from '../../../ui/src/lib/guests/file-editor-match';
import { isBinaryFile } from '../../../ui/src/lib/toolHelpers';
import { bridgeBytes } from '../../../ui/src/lib/opencode/guest-transfer';
import { prepareFileEditorContent } from '../../../ui/src/components/views/fileEditorContent';
import { decodeEditorSnapshot, type EditorFrameDocument, type EditorFrameEvent } from '@/lib/fileEditor';
import { usePalette } from '@/lib/theme';
import { useI18n } from '@/lib/i18n';
import { ActionButton, Caption, Page, Pages, Row } from './Controls';
import { GuestView } from './ChatGuests';

type Editor = { guest: ChatGuest; editor: FileEditorContribution };
type Content =
  | { kind: 'loading' | 'failed' }
  | { kind: 'preview'; text: string; editorUnavailable?: boolean }
  | { kind: 'editor'; match: Editor; document: EditorFrameDocument };

type Props = {
  api: NativeHost;
  session: HostSession;
  path: string;
  back?: () => void;
  close: () => void;
  readOnly?: boolean;
};

export function WorkspaceFileView(props: Props) {
  const { session, path } = props;
  return <FileView key={JSON.stringify([session.directory, session.id, path])} {...props} />;
}

function FileView({ api, session, path, back, close, readOnly = false }: Props) {
  const { t } = useI18n();
  const c = usePalette();
  const { height } = useWindowDimensions();
  const [content, setContent] = useState<Content>({ kind: 'loading' });
  const [revision, reload] = useState(0);
  const [source, setSource] = useState(false);
  const [sourceText, setSourceText] = useState('');
  const [frameVersion, remount] = useState(0);
  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<'saveFailedLocal' | 'fileEditorConflict' | 'loadFailed'>();
  const [request, setRequest] = useState<string>();
  const original = useRef<NativeEditorFile | undefined>(undefined);
  const pending = useRef<{ id: string; epoch: number; after?: () => void } | undefined>(undefined);
  const changeEpoch = useRef(0);
  const changed = useRef(false);
  const owner = useRef<AbortController | undefined>(undefined);
  const name = path.split('/').pop() ?? path;
  const directory = session.directory;

  function markDirty(value: boolean) {
    changed.current = value;
    setDirty(value);
  }

  const makeDocument = useCallback((file: NativeEditorFile): EditorFrameDocument => {
    const common = { path: directory.replace(/[\\/]$/, '') + '/' + path, name, readOnly };
    return file.kind === 'text'
      ? { ...common, encoding: 'text', content: prepareFileEditorContent(file.content).content }
      : { ...common, encoding: 'binary', base64: bridgeBytes(file.bytes) };
  }, [directory, path, name, readOnly]);

  useEffect(() => {
    const controller = new AbortController();
    owner.current = controller;
    const { signal } = controller;
    setContent({ kind: 'loading' });
    setError(undefined);
    setReady(false);
    void (async () => {
      let editorUnavailable = false;
      const guests = await api.guests.list(directory, signal).catch(() => {
        editorUnavailable = true;
        return [];
      });
      if (signal.aborted) return;
      const match = findGuestFileEditor(guests, path);
      const guest = match && guests.find((row) => row.id === match.guestId);
      if (match && guest && (match.editor.content === 'binary' || !isBinaryFile(path))) {
        try {
          const file = await api.readEditorFile(directory, path, match.editor.content ?? 'text', signal);
          await api.guests.check(guest, directory, signal);
          if (signal.aborted) return;
          original.current = file;
          setSourceText(file.kind === 'text' ? prepareFileEditorContent(file.content).content : '');
          setContent({ kind: 'editor', match: { guest, editor: match.editor }, document: makeDocument(file) });
          return;
        } catch {
          if (signal.aborted) return;
          editorUnavailable = true;
        }
      }
      const text = await api.preview(directory, path, signal);
      if (!signal.aborted) setContent({ kind: 'preview', text, editorUnavailable });
    })().catch(() => {
      if (!signal.aborted) setContent({ kind: 'failed' });
    });
    return () => {
      controller.abort();
    };
  }, [api, directory, path, makeDocument, revision]);

  function finish(save: boolean) {
    const work = pending.current;
    pending.current = undefined;
    setSaving(false);
    if (save && work && changeEpoch.current === work.epoch) {
      markDirty(false);
      work.after?.();
    }
  }

  async function write(id: string, snapshot: { content: string } | { bytes: Uint8Array<ArrayBuffer> }) {
    const signal = owner.current?.signal;
    const before = original.current;
    if (readOnly || !signal || signal.aborted || pending.current?.id !== id || !before || content.kind !== 'editor')
      return false;
    try {
      await api.guests.check(content.match.guest, directory, signal);
      const saved = await api.writeEditorFile(directory, path, before, snapshot, signal);
      if (signal.aborted || pending.current?.id !== id) return false;
      original.current = saved;
      if (saved.kind === 'text' && !source) setSourceText(prepareFileEditorContent(saved.content).content);
      setError(undefined);
      finish(true);
      return true;
    } catch (cause) {
      if (!signal.aborted) {
        setError(cause instanceof FileEditorConflict ? 'fileEditorConflict' : 'saveFailedLocal');
        finish(false);
      }
      return false;
    }
  }

  function save(after?: () => void) {
    if (readOnly || pending.current || !changed.current || content.kind !== 'editor' || (!source && !ready)) return;
    const id = uuid.v4();
    pending.current = { id, epoch: changeEpoch.current, after };
    setError(undefined);
    setSaving(true);
    if (source) void write(id, { content: sourceText });
    else setRequest(id);
  }

  function confirmExit(action: () => void) {
    if (pending.current) return;
    if (!changed.current) {
      action();
      return;
    }
    Alert.alert(t('fileEditorUnsaved'), t('fileEditorUnsavedDescription'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('discard'),
        style: 'destructive',
        onPress: () => {
          markDirty(false);
          action();
        },
      },
      ...(source || ready ? [{ text: t('save'), onPress: () => save(action) }] : []),
    ]);
  }

  function showSource() {
    if (original.current?.kind === 'text') setSourceText(prepareFileEditorContent(original.current.content).content);
    setSource(true);
    setReady(false);
  }

  function showEditor() {
    if (content.kind !== 'editor' || !original.current) return;
    setContent({ ...content, document: makeDocument(original.current) });
    setReady(false);
    setRequest(undefined);
    remount((value) => value + 1);
    setSource(false);
  }

  async function frameEvent(event: EditorFrameEvent): Promise<boolean> {
    if (owner.current?.signal.aborted || source || content.kind !== 'editor') return false;
    switch (event.type) {
      case 'ready':
        setReady(true);
        return true;
      case 'change':
        if (readOnly) return false;
        if (event.change.edited) changeEpoch.current++;
        markDirty(event.change.dirty);
        return true;
      case 'save':
        if (changed.current && !readOnly && !pending.current)
          Alert.alert(t('save'), path, [
            { text: t('cancel'), style: 'cancel' },
            { text: t('confirm'), onPress: () => save() },
          ]);
        return true;
      case 'unsupported':
        if (changed.current) {
          setError('loadFailed');
          return false;
        }
        Alert.alert(t('fileEditorUnsupported').replace('{editor}', content.match.editor.title));
        showSource();
        return true;
      case 'snapshot':
        if (pending.current?.id !== event.requestId) return false;
        try {
          return await write(event.requestId, decodeEditorSnapshot(event.snapshot));
        } catch {
          setError('saveFailedLocal');
          finish(false);
          return false;
        }
      case 'snapshot-error':
        if (pending.current?.id === event.requestId) {
          setError('saveFailedLocal');
          finish(false);
        }
        return false;
      case 'disconnected':
        setReady(false);
        setError('loadFailed');
        if (pending.current) finish(false);
        return false;
    }
  }

  const goBack = () => confirmExit(back ?? close);
  const goClose = () => confirmExit(close);
  return (
    <Pages back={goBack}>
      <Page
        title={name}
        subtitle={path}
        back={back ? goBack : undefined}
        close={goClose}
        footer={
          content.kind === 'editor' && !readOnly ? (
            <View style={{ gap: 8 }}>
              {error && <Caption>{t(error)}</Caption>}
              <ActionButton
                label={t('save')}
                icon="check"
                disabled={!dirty || saving || (!source && !ready)}
                onPress={() => save()}
              />
            </View>
          ) : undefined
        }
      >
        {content.kind === 'loading' && <ActivityIndicator />}
        {content.kind === 'failed' && (
          <Row label={t('refresh')} detail={t('loadFailed')} icon="reconnect" onPress={() => reload((n) => n + 1)} />
        )}
        {content.kind === 'preview' && (
          <>
            {content.editorUnavailable && (
              <Row label={t('refresh')} detail={t('loadFailed')} onPress={() => reload((n) => n + 1)} />
            )}
            <Text selectable style={{ color: c.ink, fontSize: 15, lineHeight: 23, writingDirection: 'auto' }}>
              {content.text || t('empty')}
            </Text>
          </>
        )}
        {content.kind === 'editor' && (
          <>
            <Row
              label={source ? content.match.editor.title : t('fileEditorSource')}
              value={dirty ? t('fileEditorUnsaved') : undefined}
              disabled={saving}
              onPress={() => confirmExit(source ? showEditor : showSource)}
            />
            {source ? (
              original.current?.kind === 'text' ? (
                <TextInput
                  multiline
                  editable={!readOnly && !saving}
                  accessibilityLabel={name}
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  value={sourceText}
                  style={{
                    color: c.ink,
                    backgroundColor: c.tile,
                    fontFamily: 'monospace',
                    fontSize: 14,
                    minHeight: Math.max(240, height - 280),
                    padding: 12,
                    textAlignVertical: 'top',
                    writingDirection: 'ltr',
                  }}
                  onChangeText={(text) => {
                    changeEpoch.current++;
                    setSourceText(text);
                    const before = original.current;
                    markDirty(before?.kind === 'text' && prepareFileEditorContent(before.content).content !== text);
                  }}
                />
              ) : (
                <Caption>{t('unsupportedFile')}</Caption>
              )
            ) : (
              <GuestView
                key={frameVersion}
                api={api}
                guest={content.match.guest}
                entry={content.match.editor.entry}
                session={session}
                fileEditor={{ document: content.document, saveRequest: request }}
                fileEvent={frameEvent}
                fileHeight={Math.max(240, height - 250)}
              />
            )}
            {readOnly && error && <Caption>{t(error)}</Caption>}
          </>
        )}
      </Page>
    </Pages>
  );
}
