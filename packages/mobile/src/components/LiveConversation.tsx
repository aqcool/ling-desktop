import { locateChatQuote } from '../../../ui/src/lib/chatQuoteText';
import { searchText } from '@/lib/chatSearch';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  ActivityIndicator, Alert, AppState, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { isLocationNotFoundError } from '../../../ui/src/lib/opencode/location-errors';
import { AttachmentPathSaveError } from '../../../ui/src/lib/opencode/native-host';
import ChatPaste from './ChatPaste';
import { ProjectRecords } from './ProjectRecords';
import { activeTools } from '../../../ui/src/lib/opencode/native-tools';
import { pickFiles, textFile, restoreParts, readPaste, uploadLimit } from '@/lib/chatFiles';
import { SessionTools, LiveWork, MoveTargets } from './SessionTools';
import { HistorySearch, MessageMenu, type SearchHits } from './ChatActions';
import { Attachment, ChatContent, FocusedText, Markdown } from './ChatContent';
import { ModelComparison } from './ModelComparison';
import { GuestSheet } from './ChatGuests';
import { GuestScope, blocksOf, requestId, useChatGuests } from '@/lib/chatGuests';
import type { GuestWorktree } from '@ling/sdk';
import { guestMay } from '../../../ui/src/lib/guests/capabilities';
import { guestCommandEntries } from '../../../ui/src/lib/guests/commands';
import { ChatStarters } from './ChatStarters';
import { ChatTrust } from './ChatTrust';
import { ChatRequests } from './ChatRequests';
import { findMagicPromptCommand } from '../../../ui/src/components/chat/composer/submit/slashCommands';
import { GuestReferences, ChatSuggestions } from './ChatSuggestions';
import type { Delivery, ChatLine, HostSession, HostSnapshot, PromptAttachment } from '../../../ui/src/lib/opencode/native-host';
import type { Connection } from '@/lib/hosts';
import { ascendingId } from '../../../ui/src/lib/opencode/ids';
import { DictationSheet } from './DictationSheet';
import { insertTranscript } from '@/lib/dictation';
import { useI18n } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';
import { Conversation, Composer } from './Conversation';
import { isSpeaking, speak, stopReading, type Reading } from '@/lib/reading';
import { sizes } from '@/lib/preferences';
import { Load, WorkspaceFiles, SessionDetails, CatalogPicker } from './LivePanels';
import { EmptyConversation, Author } from './Transcript';
import { messageStyles } from '@/lib/styles';
import { Icon } from './Icon';
import { ActionButton, Caption, Field, Row, Sheet } from './Controls';

type Props = {
  host: Connection;
  name: string;
  session: HostSession;
  back: () => void;
  reading: Reading;
  saveReading: (change: Partial<Reading>) => void;
  menu: ReactNode;
  select: (item: HostSession) => void;
  created: (item: HostSession) => void;
  onPending: (count: number) => void;
};
function ignorePending() {}
function draftKey(item: HostSession) {
  return item.id || 'new:' + item.directory;
}
type Stream = { id: string; text: string; reasoning: boolean; ordinal: number };
function streamedPart(line: ChatLine, stream: Stream) {
  if (line.id !== stream.id || line.kind !== 'assistant') return;
  let ordinal = 0;
  for (const part of line.parts ?? []) {
    if (part.type === 'tool' || part.type !== (stream.reasoning ? 'reasoning' : 'text')) continue;
    if (ordinal++ === stream.ordinal) return part;
  }
}
function useConversation({ host, session }: Props) {
  const { api, drafts } = host;
  const mounted = useRef(false);
  const keyRef = useRef(draftKey(session));
  const [draft, setDraft] = useState(() => drafts.read(draftKey(session)));
  const [attachments, setAttachments] = useState(() => drafts.attachments(keyRef.current));
  const replace = (text: string, parts: PromptAttachment[]) => {
    drafts.write(keyRef.current, text, parts);
    setDraft(text);
    setAttachments(parts);
  };
  const attach = (...parts: PromptAttachment[]) =>
    replace(drafts.read(keyRef.current), [...drafts.attachments(keyRef.current), ...parts]);
  const edit = (text: string) => {
    drafts.write(keyRef.current, text);
    setDraft(text);
  };
  const [snapshot, setData] = useState<HostSnapshot>();
  const [queue, setQueue] = useState<{ session: HostSession; lines: ChatLine[]; failed: boolean }>();
  const data = useMemo(
    () =>
      !snapshot || queue?.session !== session
        ? snapshot
        : {
            ...snapshot,
            lines: snapshot.lines.concat(queue.lines),
            issues:
              queue.failed && !snapshot.issues.includes('queue') ? [...snapshot.issues, 'queue'] : snapshot.issues,
          },
    [snapshot, queue, session]
  );
  const [streams, setStreams] = useState<Stream[]>([]);
  const [missing, folderMissing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [ready, setReady] = useState(false);
  const [limit, setLimit] = useState(() => host.positions.get(session.id)?.limit ?? 60);
  const [revision, restart] = useState(0);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const action = useRef<AbortController | null>(null);
  const refresh = useRef<() => void>(() => {});
  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') drafts.flush();
      setForeground(state === 'active');
    });
    return () => {
      mounted.current = false;
      drafts.flush();
      subscription.remove();
      action.current?.abort();
    };
  }, [drafts]);
  useEffect(() => {
    setReady(false);
    if (!foreground) return;
    setOffline(false);
    setStreams([]);
    if (!session.id) {
      setReady(true);
      return;
    }
    const controller = new AbortController();
    const signal = controller.signal;
    let reading = false;
    let pending = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const chunks = new Map<string, Stream>();
    let frame: number | undefined;
    const fail = () => {
      if (signal.aborted) return;
      controller.abort();
      setOffline(true);
      setReady(false);
    };
    const read = async () => {
      if (signal.aborted) return;
      if (reading) {
        pending = true;
        return;
      }
      reading = true;
      try {
        const snapshot = await api.read(
          session,
          signal,
          limit,
          drafts.commandUnknown(session.id) ? undefined : drafts.pending(session.id)
        );
        if (signal.aborted) return;
        setData((previous) => {
          if (!previous || snapshot.current.id !== previous.current.id || !snapshot.issues.includes('history'))
            return snapshot;
          const next = new Map(previous.lines.filter((line) => line.kind !== 'queued').map((line) => [line.id, line]));
          for (const line of snapshot.lines) next.set(line.id, line);
          return { ...snapshot, lines: [...next.values()], older: false };
        });
        setReady(true);
        folderMissing(false);
        if (
          (snapshot.confirmedId && drafts.confirm(session.id, snapshot.confirmedId)) ||
          drafts.reconcile(session.id, snapshot.lines)
        ) {
          setDraft('');
          setAttachments([]);
          setFailed(false);
        }
        if (chunks.size && !snapshot.issues.includes('history')) {
          for (const [key, chunk] of chunks) {
            if (
              snapshot.active === false ||
              snapshot.lines.some((line) => streamedPart(line, chunk)?.text.startsWith(chunk.text))
            )
              chunks.delete(key);
          }
          setStreams([...chunks.values()]);
        }
      } catch (error) {
        if (!signal.aborted && error instanceof Error && isLocationNotFoundError(error)) folderMissing(true);
        fail();
      } finally {
        reading = false;
        if (pending && !signal.aborted) {
          pending = false;
          schedule();
        }
      }
    };
    function schedule() {
      if (signal.aborted || timer !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        void read();
      }, 120);
    }
    refresh.current = schedule;
    void read();
    void api
      .watch(session, signal, schedule, (id, text, reasoning, ordinal) => {
        if (signal.aborted) return;
        chunks.set(JSON.stringify([id, reasoning, ordinal]), { id, text, reasoning, ordinal });
        if (frame === undefined)
          frame = requestAnimationFrame(() => {
            frame = undefined;
            if (!signal.aborted) setStreams([...chunks.values()]);
          });
      })
      .catch(fail);
    return () => {
      controller.abort();
      clearTimeout(timer);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [api, drafts, session, foreground, revision, limit]);
  // A local tool can start waiting just after OpenCode publishes its progress event.
  useEffect(() => {
    if (!host.workspace || !foreground || !ready || !data?.active) return;
    const pending = new Set(data.waiting.map((row) => row.id));
    const opening = data.lines.some((line) =>
      line.parts?.some(
        (part) =>
          part.type === 'tool' &&
          part.name === 'ling_render' &&
          part.state.status === 'running' &&
          part.id &&
          !pending.has(part.id)
      )
    );
    if (!opening) return;
    const timeout = setTimeout(() => refresh.current(), 1500);
    return () => clearTimeout(timeout);
  }, [host.workspace, foreground, ready, data]);
  // Desktop queue events arrive on the Ling channel, outside the OpenCode stream.
  useEffect(() => {
    if (!session.id || !api.hasPairedQueue(session) || !foreground || !ready || busy) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function loadQueue() {
      let delay = 15000;
      try {
        const lines = await api.pairedQueue(session, signal);
        if (signal.aborted) return;
        if (lines.length) delay = 4000;
        const id = drafts.pending(session.id);
        if (id && lines.some((line) => line.queued?.clientKey === 'mobile_' + id) && drafts.confirm(session.id, id)) {
          setDraft('');
          setAttachments([]);
          setFailed(false);
        }
        setQueue({ session, lines, failed: false });
      } catch {
        if (signal.aborted) return;
        setQueue((previous) => ({ session, lines: previous?.session === session ? previous.lines : [], failed: true }));
      }
      timer = setTimeout(loadQueue, delay);
    }
    void loadQueue();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [api, drafts, host.workspace, session, foreground, ready, busy, revision, snapshot?.active]);
  async function run(work: (current: HostSession, signal: AbortSignal) => Promise<void>) {
    if (!mounted.current || !ready || (session.id && !data) || action.current) return;
    const controller = new AbortController();
    action.current = controller;
    setBusy(true);
    setFailed(false);
    try {
      await work(data?.current ?? session, controller.signal);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (!controller.signal.aborted) {
        action.current = null;
        setBusy(false);
        refresh.current();
      }
    }
  }
  return {
    mounted,
    refresh: () => refresh.current(),
    bind(target: HostSession) {
      drafts.move(keyRef.current, target.id);
      keyRef.current = target.id;
    },
    draft,
    attachments,
    replace,
    attach,
    edit,
    data,
    ready,
    streams,
    offline,
    missing,
    failed,
    busy,
    run,
    retry: async () => {
      await host.retry?.();
      restart((n) => n + 1);
    },
    limit,
    reveal: (count: number) => setLimit((n) => Math.max(count, n)),
    older: () => setLimit((n) => n + 60),
  };
}

type Panel =
  | 'parallel'
  | 'editor'
  | 'history'
  | 'commands'
  | 'mentions'
  | 'permissions'
  | 'references'
  | 'targets'
  | 'files'
  | 'notes'
  | 'todo'
  | 'status'
  | 'add'
  | 'model'
  | 'agent'
  | 'effort'
  | 'pick'
  | 'skills'
  | 'snippets'
  | 'dictation';
export function LiveConversation(props: Props) {
  const { host, name, session, reading, back, menu, select, onPending } = props;
  const state = useConversation(props);
  const { draft, edit, attach, attachments, replace, data, ready, busy, run } = state;
  const { t, code } = useI18n();
  const [side, showSide] = useState<HostSession>();
  const [cursor, moveCursor] = useState(draft.length);
  const [historyQuery, searchHistory] = useState('');
  const [panel, setPanel] = useState<Panel>();
  const [workflowId, setWorkflowId] = useState<string>();
  const [target, jump] = useState(() => host.targets.get(session.id));
  const current = data?.current ?? session;
  const extensions = useChatGuests(host.api, current.directory, !host.space);
  const { guests, open: openGuest } = extensions;
  const guestTargetKey = JSON.stringify([current.directory, current.id]);
  const guestTarget = host.guestTargets.get(guestTargetKey);
  useEffect(() => {
    if (!guestTarget) return;
    const guest = guests.find(({ id }) => id === guestTarget);
    if (!guest?.entry) return;
    host.guestTargets.delete(guestTargetKey);
    openGuest({ guest, entry: guest.entry });
  }, [host, guestTarget, guestTargetKey, guests, openGuest]);
  const blocks = useMemo(() => blocksOf(guests), [guests]);
  const pending = ready && data ? data.requests.length + data.forms.length + data.waiting.length : 0;
  const storageFailed = useSyncExternalStore(host.subscribeStorage, host.storageFailed);
  const blocked = useSyncExternalStore(host.api.subscribeTrust, () => host.api.trustRequired(current.directory));
  const live =
    !data?.issues.includes('history') &&
    !(data?.issues.includes('queue') && host.drafts.pending(current.id)) &&
    !blocked &&
    !current.readOnly &&
    ready &&
    !busy &&
    (!current.id || data?.active !== undefined);
  const [unconfirmed, uncertain] = useState(!!host.drafts.pending(draftKey(current)));
  const [paste, setPaste] = useState<Awaited<ReturnType<typeof readPaste>>>();
  const [editor, setEditor] = useState('');
  const [voice, voiceMode] = useState<'listen' | 'wait' | 'read'>();
  const [spokenPrompt, rememberPrompt] = useState<string>();
  const leaveVoice = () => {
    voiceMode(undefined);
    rememberPrompt(undefined);
    stopReading();
  };
  const hasInput = !!draft.trim() || !!attachments.length;
  const pick = async (images: boolean) => {
    close();
    try {
      const parts = await pickFiles(images);
      if (state.mounted.current && parts.length) attach(...parts);
    } catch {
      Alert.alert(t('actionFailed'));
    }
  };
  useEffect(() => onPending(pending), [pending, onPending]);
  const running = ready && data?.active;
  const open = (next?: Panel) => {
    Keyboard.dismiss();
    setPanel(next);
  };
  const close = () => {
    setWorkflowId(undefined);
    setPaste(undefined);
    open();
  };
  useEffect(() => {
    if (!voice) return;
    const listener = AppState.addEventListener('change', (status) => {
      if (status === 'background') leaveVoice();
    });
    return () => listener.remove();
  }, [voice]);
  useEffect(() => {
    if (!voice) return;
    if (
      blocked ||
      current.readOnly ||
      state.offline ||
      state.failed ||
      pending ||
      side ||
      menu ||
      current.revert ||
      data?.issues.length ||
      (panel && panel !== 'dictation')
    ) {
      leaveVoice();
      return;
    }
    if (voice !== 'wait' || !spokenPrompt || !data || busy || running || !ready) return;
    const index = data.lines.findIndex((l) => l.id === spokenPrompt && l.kind === 'user');
    if (index < 0) return;
    const tail = data.lines.slice(index + 1);
    if (tail.some((l) => l.kind === 'error' || l.kind === 'user' || l.kind === 'queued') || draft) {
      leaveVoice();
      return;
    }
    const last = tail.filter((l) => l.kind === 'assistant' && l.text).at(-1);
    if (!last || data.current.outcome !== 'succeeded') return;
    voiceMode('read');
    void speak(last.text, code, reading).then((ok) => {
      if (!ok) leaveVoice();
    }, leaveVoice);
  }, [
    voice,
    spokenPrompt,
    data,
    busy,
    running,
    ready,
    state.offline,
    state.failed,
    pending,
    side,
    menu,
    panel,
    draft,
    blocked,
    current.readOnly,
    current.revert,
    code,
    reading,
  ]);
  useEffect(() => {
    if (voice !== 'read') return;
    let cancelled = false;
    const timer = setInterval(
      () =>
        void isSpeaking().then((active) => {
          if (!cancelled && !active) {
            if (AppState.currentState !== 'active' || draft || attachments.length || !live || running) {
              leaveVoice();
              return;
            }
            voiceMode('listen');
            open('dictation');
          }
        }),
      650
    );
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [voice, draft, attachments, live, running]);
  const send = (delivery?: Delivery, dictated = false) =>
    void run(async (item, signal) => {
      const key = draftKey(item);
      const draftAtSend = host.drafts.snapshot(key);
      if (!draftAtSend) return;
      if (draftAtSend.queued && (!host.api.canQueue(item) || delivery !== 'queue'))
        throw new Error('Queue unavailable');
      const text = draftAtSend.text.trim();
      const size = draftAtSend.attachments.reduce(
        (n, p) => n + (p.type === 'upload' ? p.uri.length - p.uri.indexOf(',') - 1 : 0),
        0
      );
      if (size > 4 * Math.ceil(uploadLimit / 3)) {
        Alert.alert(t('tooLarge'));
        return;
      }
      const slash = dictated ? null : /^\/(\S+)(?:\s+([\s\S]*))?$/.exec(text);
      if (slash?.[1] === 'btw' && item.id && item.links?.kind !== 'btw') {
        const question = slash[2]?.trim();
        if (!question && !item.links?.btwSessionID) {
          Alert.alert(t('sideQuestion'));
          return;
        }
        const child = await host.api.otherSession(item, 'btw', signal, question);
        if (signal.aborted) return;
        showSide(child);
        if (!question) return;
        if (
          host.drafts.snapshot(key) !== draftAtSend ||
          host.drafts.read(child.id) ||
          host.drafts.attachments(child.id).length
        )
          throw new Error('Conflicting draft');
        host.drafts.write(child.id, question, host.drafts.attachments(key));
        replace('', []);
        const pending = host.drafts.submit(child.id, () => ascendingId('msg'));
        if (!pending) return;
        try {
          await host.api.send(child, pending.id, pending.text, signal, pending.attachments, delivery);
          host.drafts.confirm(child.id, pending.id);
        } finally {
          if (!signal.aborted) showSide({ ...child });
        }
        return;
      }
      if (slash?.[1] === 'compact' && item.id && !slash[2] && !host.drafts.attachments(key).length) {
        await host.api.manage(item, 'compact', signal);
        if (!signal.aborted && host.drafts.snapshot(key) === draftAtSend) replace('', []);
        return;
      }
      const magic =
        slash && findMagicPromptCommand(slash[1])
          ? await host.api.expandCommand(item, slash[1], slash[2] ?? '', signal)
          : undefined;
      const commands = slash && !magic ? await host.api.commands(item.directory, signal) : [];
      const command = commands.find((row) => row.name === slash?.[1]);
      if (slash && !magic && !command && !host.space) {
        const guests = await host.api.guests.list(item.directory, signal);
        const entry = guestCommandEntries(guests, new Set(commands.map((c) => c.name))).find(
          (row) => row.command.name === slash[1]
        );
        if (entry) {
          if (signal.aborted || host.drafts.snapshot(key) !== draftAtSend) return;
          const guest = extensions.guests.find((g) => g.id === entry.guestId);
          const page = guest?.backgroundEntry ?? guest?.entry;
          if (!guest || !page) {
            extensions.retry();
            throw new Error('Extension changed');
          }
          extensions.open({
            guest,
            entry: page,
            draft: draftAtSend.text,
            request: {
              ...requestId(),
              type: 'resolve',
              payload: { command: entry.command.name, args: slash[2] ?? '' },
            },
          });
          return;
        }
      }
      if (signal.aborted || host.drafts.snapshot(key) !== draftAtSend) return;
      const target = item.id ? item : await host.api.create(item.directory, signal, item);
      if (signal.aborted) return;
      if (!item.id) {
        state.bind(target);
        props.created(target);
      }
      if (host.drafts.snapshot(target.id) !== draftAtSend) return;
      const message = host.drafts.submit(target.id, () => ascendingId('msg'), !!command);
      if (!message) return;
      if (voice && dictated) rememberPrompt(message.id);
      try {
        await host.api.send(
          target,
          message.id,
          command ? slash?.[2] ?? '' : magic?.text ?? message.text,
          signal,
          message.attachments,
          delivery,
          command?.name,
          magic?.instructions
        );
        if (target.model) {
          host.recentModels.set(target.model.providerID + '/' + target.model.id, Date.now());
          host.saveLibrary();
        }
      } catch (error) {
        if (error instanceof AttachmentPathSaveError) {
          if (!signal.aborted) Alert.alert(t('saveFailedLocal'), error.filenames.join('\n'));
          return;
        }
        // A host queue can dispatch under a new message ID before the acknowledgement arrives.
        const queued =
          delivery === 'queue' &&
          host.api.canQueue(target) &&
          !message.attachments.length &&
          !slash &&
          !message.text.startsWith('/');
        if (command || queued) host.drafts.commandFailed(target.id, message.id, queued);
        if (!signal.aborted) uncertain(true);
        throw error;
      }
      if (!signal.aborted && host.drafts.confirm(target.id, message.id)) replace('', []);
      uncertain(false);
    });
  const submit = () => {
    if (!live) return;
    if (current.id && !attachments.length) {
      const original = host.drafts.snapshot(current.id);
      const clearCommand = () => {
        if (host.drafts.snapshot(current.id) === original) edit('');
      };
      const command = draft.trim();
      if (command === '/timeline') {
        clearCommand();
        open('history');
        return;
      }
      if (command === '/fork') {
        void run(async (item, signal) => {
          const child = await host.api.fork(item, signal);
          if (!signal.aborted) {
            clearCommand();
            select(child);
          }
        });
        return;
      }
      if (command === '/redo' && current.revert) {
        void run(async (item, signal) => {
          await host.api.resolveRevert(item, 'clear', signal);
          if (!signal.aborted) clearCommand();
        });
        return;
      }
      if (command === '/undo' && !current.revert && !running) {
        const last = data?.lines
          .slice()
          .reverse()
          .find((l) => l.kind === 'user');
        if (last)
          Alert.alert(t('rewindChat'), last.text.slice(0, 140), [
            { text: t('cancel'), style: 'cancel' },
            {
              text: t('confirm'),
              onPress: () =>
                void run(async (item, signal) => {
                  await host.api.rewind(item, last.id, false, signal);
                  if (!signal.aborted) clearCommand();
                }),
            },
          ]);
        else Alert.alert(t('noResults'));
        return;
      }
      if (command === '/redo' || command === '/undo') {
        Alert.alert(t('actionFailed'));
        return;
      }
    }
    if (host.drafts.commandUnknown(draftKey(current))) {
      Alert.alert(t('message'), t('unconfirmed'), [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('send'),
          onPress: () => send(running || host.drafts.snapshot(draftKey(current))?.queued ? 'queue' : undefined),
        },
      ]);
      return;
    }
    if (draft.trim().match(/^\/btw(?:\s|$)/) && current.id && !current.revert && current.links?.kind !== 'btw')
      return send();
    if (running)
      Alert.alert(t('running'), undefined, [
        { text: t('cancel'), style: 'cancel' },
        { text: t('afterReply'), onPress: () => send('queue') },
        { text: t('send'), onPress: () => send('steer') },
      ]);
    else if (current.revert)
      Alert.alert(t('reverted'), t('editHint'), [
        { text: t('cancel'), style: 'cancel' },
        { text: t('send'), onPress: () => send() },
      ]);
    else send();
  };
  const update = (text: string) => {
    if (text.length - draft.length < 5000) {
      edit(text);
      return;
    }
    edit(text);
    Alert.alert(t('largeText'), undefined, [
      { text: t('pasteInline') },
      {
        text: t('pasteFile'),
        onPress: () => {
          if (!state.mounted.current || host.drafts.read(draftKey(current)) !== text) return;
          try {
            replace('', [...host.drafts.attachments(draftKey(current)), textFile(text)]);
          } catch {
            Alert.alert(t('actionFailed'));
          }
        },
      },
    ]);
  };
  function applyPaste(text: string, parts: PromptAttachment[]) {
    if (!state.mounted.current) return;
    const key = draftKey(current);
    const value = host.drafts.read(key);
    if (parts.length) attach(...parts);
    if (text) update(value.slice(0, cursor) + text + value.slice(cursor));
    setPaste(undefined);
    close();
  }
  const change = (next: Pick<HostSession, 'model' | 'agent'>) => {
    close();
    if (!current.id) {
      select({ ...current, ...next });
      return;
    }
    void run(async (item, signal) => {
      if (next.model) await host.api.select(item, next.model, signal);
      else if (next.agent) await host.api.chooseAgent(item, next.agent, signal);
    });
  };
  const insert = (item: PromptAttachment) => {
    attach(item);
    close();
  };
  const title = current.title || t('new');
  const subtitle = host.workspace ? name : name + ' · ' + current.directory;
  return (
    <GuestScope.Provider
      value={{
        guests: extensions.guests,
        blocks,
        active: data?.active,
        compose: (text, append) => {
          if (!state.mounted.current || current.readOnly || blocked || busy) throw new Error('Session unavailable');
          const previous = host.drafts.read(draftKey(current));
          if (!append && previous && previous !== extensions.panel?.draft) throw new Error('Draft changed');
          edit(append && previous ? previous + '\n' + text : text);
          extensions.open(undefined);
        },
        navigate: (target, message) => {
          if (!state.mounted.current) throw new Error('Chat closed');
          extensions.open(undefined);
          close();
          if (target.id === current.id) {
            if (message) jump(message);
          } else {
            if (message) host.targets.set(target.id, message);
            select(target);
          }
        },
        workflow: (runId) => {
          extensions.open(undefined);
          setWorkflowId(runId);
          open('status');
        },
        start: async (guest, issue, navigate, signal) => {
          if (blocked || current.readOnly || !state.mounted.current || signal.aborted)
            throw new Error('Session unavailable');
          const target = issue.worktree;
          let worktree: GuestWorktree | undefined;
          if (target) {
            if (host.workspace || host.space) throw new Error('Worktrees unavailable');
            if (target !== true && target.kind === 'existing') {
              worktree = (await host.api.guestWorktrees(current.directory, signal)).find(
                (row) => row.directory === target.directory
              );
              if (!worktree || worktree.status !== 'ready') throw new Error('Worktree unavailable');
            } else {
              const slug =
                issue.id
                  .replace(/[^a-zA-Z0-9]+/g, '-')
                  .replace(/^-+|-+$/g, '')
                  .toLowerCase() || 'guest';
              const branch =
                (target !== true && target.name?.trim()) || (issue.kind === 'pull' ? 'pr-' : 'issue-') + slug;
              const [tree] = await host.api.worktrees(current.directory, signal, {
                branch,
                from: target === true ? undefined : target.baseBranch,
              });
              if (!tree) throw new Error('Worktree unavailable');
              worktree = { directory: tree.directory, branch, name: branch, status: 'pending' };
              try {
                const fresh = (await host.api.guestWorktrees(current.directory, signal)).find(
                  (row) => row.directory === tree.directory
                );
                if (!fresh || fresh.status !== 'ready') throw new Error();
                worktree = fresh;
              } catch {
                if (signal.aborted) throw new Error('Cancelled');
                return {
                  sessionId: null,
                  directory: tree.directory,
                  worktree,
                  sent: 'skipped',
                  failure: 'bootstrap-failed',
                };
              }
            }
          }
          const directory = worktree?.directory ?? current.directory;
          const active = await host.api.guests.check(guest, current.directory, signal);
          if (!guestMay(active, 'sessions')) throw new Error('Extension unavailable');
          let created: HostSession;
          try {
            created = await host.api.create(directory, signal, current);
          } catch (error) {
            if (!worktree || signal.aborted) throw error;
            return { sessionId: null, directory, worktree, sent: 'skipped', failure: 'session-create-failed' };
          }
          const title = (issue.id + ' ' + issue.title).trim();
          try {
            await host.api.update(created, { title }, signal);
            created = { ...created, title };
          } catch {
            if (signal.aborted) throw new Error('Cancelled');
          }
          let linked = false;
          let sent = 'skipped';
          try {
            await host.api.guestLink(created, guest, issue, signal, current.directory);
            linked = true;
            if (issue.text) {
              if (created.model) {
                if (!guestMay(await host.api.guests.check(guest, current.directory, signal), 'prompt'))
                  throw new Error('Extension unavailable');
                await host.api.send(created, ascendingId('msg'), issue.text, signal);
                sent = 'sent';
              } else sent = 'no-model';
            }
          } catch {
            if (signal.aborted) throw new Error('Cancelled');
            if (issue.text) sent = 'failed';
          }
          if (navigate && !signal.aborted && state.mounted.current) {
            extensions.open(undefined);
            select(created);
          }
          return { sessionId: created.id, directory: created.directory, worktree, sent, linked };
        },
        prompt: async (target, text, send, signal) => {
          if (
            !state.mounted.current ||
            !ready ||
            target.id !== current.id ||
            blocked ||
            current.readOnly ||
            signal.aborted
          )
            throw new Error('Session unavailable');
          if (!send) {
            const draft = host.drafts.read(draftKey(current));
            if (draft && draft !== extensions.panel?.draft) throw new Error('Draft changed');
            edit(text);
            return { sent: 'skipped' };
          }
          if (busy || running || pending) throw new Error('Session busy');
          if (!current.model) return { sent: 'no-model' };
          await host.api.send(current, ascendingId('msg'), text, signal);
          return { sent: 'sent' };
        },
        open: (entry) => {
          close();
          extensions.open(entry);
        },
      }}
    >
      <Conversation
        {...reading}
        host={host.workspace ? 'phone' : 'mac'}
        title={title}
        subtitle={subtitle}
        pending={pending > 0}
        sessions={back}
        details={() => open('status')}
        workspace={() => open('files')}
        composer={
          blocked ? (
            <ChatTrust
              key={JSON.stringify([current.directory, blocked])}
              api={host.api}
              directory={current.directory}
              refresh={() => void state.retry()}
            />
          ) : current.readOnly ? (
            <View style={{ padding: 10 }}>
              <Caption>
                {current.readOnly === 'movedReadOnly'
                  ? t('movedReadOnly').replace('{machine}', current.movedMachine ?? '')
                  : t(current.readOnly)}
              </Caption>
              {current.readOnly === 'readOperator' && (
                <Row
                  label={t('takeOver')}
                  detail={t('takeOverHint')}
                  disabled={!ready || busy}
                  onPress={() =>
                    Alert.alert(t('takeOver'), t('takeOverHint'), [
                      { text: t('cancel'), style: 'cancel' },
                      {
                        text: t('takeOver'),
                        onPress: () => void run((item, signal) => host.api.takeOver(item, signal)),
                      },
                    ])
                  }
                />
              )}
              {ready && data && current.readOnly !== 'movedReadOnly' && (
                <ChatRequests data={data} api={host.api} run={run} failed={state.failed} disabled={busy} />
              )}
              {running && current.readOnly !== 'movedReadOnly' && (
                <Row
                  label={t('stop')}
                  icon="pause"
                  disabled={busy}
                  onPress={() => void run((item, signal) => host.api.interrupt(item, signal))}
                />
              )}
            </View>
          ) : (
            <Composer
              cursor={moveCursor}
              draft={draft}
              edit={update}
              enter={reading.enter}
              spell={reading.spell}
              busy={busy}
              model={[current.agent, current.model?.id ?? t('defaultModel'), current.model?.variant]
                .filter(Boolean)
                .join(' · ')}
              pick={ready && !busy && !running ? () => open('model') : undefined}
              voice={reading.dictation && !busy ? () => open('dictation') : undefined}
              add={() => open('add')}
              send={submit}
              canSend={live && hasInput}
              stop={running ? () => void run((item, signal) => host.api.interrupt(item, signal)) : undefined}
            >
              {storageFailed && <Caption>{t('saveFailedLocal')}</Caption>}
              {voice && <Row label={t('voiceMode')} icon="mic" value={t('stop')} onPress={leaveVoice} />}
              {ready && data && (
                <ChatRequests data={data} api={host.api} run={run} failed={state.failed} disabled={busy} />
              )}
              {!!attachments.length && (
                <ScrollView style={{ maxHeight: 106 }} keyboardShouldPersistTaps="handled">
                  {attachments.map((part, index) => (
                    <View key={index}>
                      {part.type === 'upload' && (
                        <Attachment
                          attach={attach}
                          file={{ uri: part.uri, mime: part.uri.slice(5, part.uri.indexOf(';')), name: part.name }}
                        />
                      )}
                      <Row
                        icon={part.type === 'file' || part.type === 'upload' ? 'file' : 'wand'}
                        label={part.type === 'upload' ? t('remove') : part.type === 'file' ? part.path : part.name}
                        value={part.type === 'upload' ? undefined : t('remove')}
                        onPress={() =>
                          replace(
                            draft,
                            attachments.filter((_, i) => i !== index)
                          )
                        }
                      />
                    </View>
                  ))}
                </ScrollView>
              )}
              {unconfirmed && !busy && !!host.drafts.pending(draftKey(current)) && (
                <Row
                  label={t(host.drafts.commandUnknown(draftKey(current)) ? 'commands' : 'retryAction')}
                  detail={t('unconfirmed')}
                  disabled={!live}
                  onPress={submit}
                />
              )}
              {!busy && (
                <ChatSuggestions
                  cursor={cursor}
                  draft={draft}
                  host={host}
                  directory={current.directory}
                  edit={edit}
                  attach={attach}
                />
              )}
            </Composer>
          )
        }
        panels={
          <>
            {menu}
            {side && (
              <Modal visible onRequestClose={() => showSide(undefined)}>
                <LiveConversation
                  key={side.id}
                  {...props}
                  session={side}
                  back={() => showSide(undefined)}
                  menu={null}
                  select={(row) => {
                    showSide(undefined);
                    select(row);
                  }}
                  onPending={ignorePending}
                />
              </Modal>
            )}
            {panel === 'dictation' && (
              <DictationSheet
                language={reading.dictationLanguage}
                close={() => {
                  close();
                  if (voice) leaveVoice();
                }}
                accept={(result) => {
                  const next = insertTranscript(
                    result,
                    draft,
                    (voice === 'listen' || reading.dictationAutoSend) &&
                      AppState.currentState === 'active' &&
                      ready &&
                      !running &&
                      !busy &&
                      !attachments.length &&
                      live &&
                      !current.revert &&
                      !pending
                  );
                  close();
                  if (!next) {
                    if (voice) leaveVoice();
                    return;
                  }
                  edit(next.text);
                  if (voice) voiceMode(next.send ? 'wait' : undefined);
                  if (next.send) send(undefined, true);
                }}
              />
            )}
            {panel === 'status' && (
              <SessionDetails current={current} name={name} close={close} data={data} ready={ready}>
                {data && (
                  <SessionTools
                    workflowId={workflowId}
                    jump={(id) => {
                      close();
                      jump(id);
                    }}
                    host={host}
                    current={current}
                    data={data}
                    select={select}
                    run={run}
                    disabled={!ready || busy}
                    failed={state.failed}
                    close={close}
                  />
                )}
              </SessionDetails>
            )}
            {(panel === 'files' || panel === 'pick') && (
              <WorkspaceFiles
                api={host.api}
                directory={current.directory}
                session={current}
                close={close}
                project={panel === 'files' && !host.space ? open : undefined}
                insert={panel === 'pick' ? insert : undefined}
              />
            )}
            {(panel === 'notes' || panel === 'todo') && !host.space && (
              <ProjectRecords
                key={panel}
                section={panel}
                api={host.api}
                directory={current.directory}
                close={close}
                back={() => open('files')}
                addText={(text) => {
                  edit([draft, text].filter(Boolean).join('\n'));
                  close();
                }}
                source={(target, id) => {
                  close();
                  if (target.id === current.id) jump(id);
                  else {
                    host.targets.set(target.id, id);
                    select(target);
                  }
                }}
              />
            )}
            {panel === 'permissions' && !!current.id && (
              <Sheet title={t('permissions')} close={close}>
                {state.failed && <Caption>{t('actionFailed')}</Caption>}
                <Load read={(signal) => host.api.permissionChoices(current, signal)}>
                  {({ allowed, lock }) => (
                    <>
                      {lock && <Caption>{t(lock)}</Caption>}
                      {allowed.map((mode) => {
                        const label = t(mode === 'auto' ? 'autoAccept' : mode);
                        const selected = (lock ? 'ask' : current.mode ?? 'ask') === mode;
                        return (
                          <Row
                            key={mode}
                            label={label}
                            disabled={!live || selected}
                            checked={selected}
                            onPress={() =>
                              Alert.alert(label, current.title || current.id, [
                                { text: t('cancel'), style: 'cancel' },
                                {
                                  text: t('confirm'),
                                  onPress: () =>
                                    void run(async (item, signal) => {
                                      const applied = await host.api.permissionMode(item, mode, signal);
                                      if (signal.aborted) return;
                                      if (applied !== mode)
                                        Alert.alert(
                                          t('permissions'),
                                          t('denied') +
                                            ' · ' +
                                            label +
                                            '\n' +
                                            t(applied === 'auto' ? 'autoAccept' : applied)
                                        );
                                      close();
                                    }),
                                },
                              ])
                            }
                          />
                        );
                      })}
                    </>
                  )}
                </Load>
              </Sheet>
            )}
            {panel === 'add' && (
              <Sheet title={t('add')} close={close}>
                {!!current.id && (
                  <Row
                    label={t('permissions')}
                    value={t(current.mode === 'auto' ? 'autoAccept' : current.mode ?? 'ask')}
                    link
                    onPress={() => open('permissions')}
                  />
                )}
                {reading.dictation && (
                  <Row
                    label={t('voiceMode')}
                    icon="mic"
                    detail={t('voiceListening')}
                    disabled={!live || !!running || hasInput || !!pending || !!voice || !!current.revert}
                    onPress={() => {
                      stopReading();
                      voiceMode('listen');
                      open('dictation');
                    }}
                  />
                )}
                {!!current.id && current.links?.kind !== 'btw' && (
                  <Row
                    label="/btw"
                    detail={t('sideTitle')}
                    icon="chat"
                    disabled={!live || !!current.revert}
                    onPress={() => {
                      close();
                      if (current.links?.btwSessionID)
                        void run(async (item, signal) => {
                          const child = await host.api.otherSession(item, 'btw', signal);
                          if (!signal.aborted) showSide(child);
                        });
                      else edit('/btw ' + draft);
                    }}
                  />
                )}
                {!!current.id && current.links?.kind !== 'btw' && current.links?.kind !== 'review' && (
                  <Row
                    label={t('review')}
                    icon="check"
                    disabled={!live || !!current.revert}
                    onPress={() => {
                      close();
                      void run(async (item, signal) => {
                        const review = await host.api.otherSession(item, 'review', signal);
                        if (!signal.aborted) {
                          if (!host.drafts.read(review.id) && !item.links?.reviewSessionID)
                            host.drafts.write(review.id, t('starterReview'));
                          select(review);
                        }
                      });
                    }}
                  />
                )}
                {current.links?.kind === 'btw' && (
                  <Row
                    label={t('promoteSide')}
                    disabled={!live}
                    onPress={() => {
                      close();
                      void run(async (item, signal) => {
                        const row = await host.api.promote(item, signal);
                        if (!signal.aborted) select(row);
                      });
                    }}
                  />
                )}
                <Row
                  label={t('paste')}
                  icon="copy"
                  disabled={!!paste}
                  onPress={async () => {
                    try {
                      const clip = await readPaste();
                      if (clip.html && clip.html !== clip.plain) setPaste(clip);
                      else applyPaste(clip.plain, clip.parts);
                    } catch {
                      Alert.alert(t('actionFailed'));
                    }
                  }}
                />
                {paste && (
                  <ChatPaste
                    plain={paste.plain}
                    html={paste.html}
                    dom={{
                      useExpoDOMWebView: false,
                      style: { height: 1, flex: 0 },
                      allowFileAccess: false,
                      sharedCookiesEnabled: false,
                    }}
                    accept={async (text) => applyPaste(text, paste.parts)}
                  />
                )}
                <Row label={t('attachFiles')} icon="file" onPress={() => void pick(false)} />
                <Row label={t('image')} icon="plus" onPress={() => void pick(true)} />
                <Row label={t('files')} icon="folder" link onPress={() => open('pick')} />
                <Row label={t('commands')} icon="list" link onPress={() => open('commands')} />
                <Row label={'@ ' + t('agents')} icon="bot" link onPress={() => open('mentions')} />
                {!host.space && (!host.workspace || extensions.guests.some((guest) => guest.mentions)) && (
                  <Row
                    label={
                      '@ ' +
                      (host.workspace ? t('plugins') : t('refIssues') + ' · ' + t('refPulls') + ' · ' + t('plugins'))
                    }
                    icon="plus"
                    link
                    onPress={() => open('references')}
                  />
                )}
                {extensions.failed && (
                  <Row label={t('plugins')} detail={t('loadFailed')} icon="reconnect" onPress={extensions.retry} />
                )}
                {extensions.guests.map((guest) => {
                  const entry = guest.attachEntry ?? guest.entry;
                  return guest.attach && entry ? (
                    <Row
                      key={guest.id}
                      label={guest.name}
                      icon="puzzle"
                      link
                      onPress={() => {
                        close();
                        extensions.open({ guest, entry });
                      }}
                    />
                  ) : null;
                })}
                <Row label={'@ ' + t('sessions')} icon="chat" link onPress={() => open('targets')} />
                <Row label={t('history')} icon="restore" link onPress={() => open('history')} />
                <Row
                  label={t('edit')}
                  icon="rename"
                  link
                  onPress={() => {
                    setEditor(draft);
                    open('editor');
                  }}
                />
                <Row
                  label={t('parallelTitle')}
                  icon="wand"
                  link
                  disabled={
                    !live || !!running || !!current.revert || !!voice || !!host.drafts.pending(draftKey(current))
                  }
                  onPress={() => open('parallel')}
                />
                <Row label={t('snippets')} icon="notebook" link onPress={() => open('snippets')} />
                <Row label={t('skills')} icon="wand" link onPress={() => open('skills')} />
              </Sheet>
            )}
            {panel === 'parallel' && (
              <ModelComparison
                host={host}
                item={current}
                draft={{ text: draft, attachments }}
                close={close}
                select={select}
              />
            )}
            {panel === 'editor' && (
              <Sheet title={t('edit')} close={close}>
                <Field
                  label={t('message')}
                  value={editor}
                  onChange={setEditor}
                  multiline
                  maxLength={Math.max(editor.length, 1000000)}
                />
                <ActionButton
                  icon="check"
                  label={t('done')}
                  onPress={() => {
                    edit(editor);
                    close();
                  }}
                />
              </Sheet>
            )}
            {panel === 'history' && (
              <Sheet title={t('history')} close={close}>
                <Field label={t('search')} value={historyQuery} onChange={searchHistory} />
                {current.id ? (
                  <Load read={(signal) => host.api.history(current, signal)}>
                    {(history) => {
                      const prompts = history
                        .filter(
                          (l) =>
                            l.kind === 'user' &&
                            l.text.toLocaleLowerCase().includes(historyQuery.trim().toLocaleLowerCase())
                        )
                        .reverse();
                      return prompts.length ? (
                        prompts.map((l) => (
                          <Row
                            key={l.id}
                            label={l.text || t('files')}
                            onPress={() => {
                              const parts = restoreParts(l, current.directory);
                              if (!parts) {
                                Alert.alert(t('actionFailed'));
                                return;
                              }
                              replace([draft, l.text].filter(Boolean).join('\n'), [...attachments, ...parts]);
                              close();
                            }}
                          />
                        ))
                      ) : (
                        <Caption>{t('noResults')}</Caption>
                      );
                    }}
                  </Load>
                ) : (
                  <Caption>{t('noResults')}</Caption>
                )}
              </Sheet>
            )}
            {panel === 'references' && !host.space && (
              <GuestReferences host={host} directory={current.directory} close={close} insert={insert} />
            )}
            {panel === 'targets' && (
              <Sheet title={t('sessions')} close={close}>
                <Load read={(signal) => host.api.list(signal)}>
                  {(page) =>
                    page.items
                      .filter((i) => i.directory === current.directory && i.id !== current.id)
                      .map((i) => (
                        <Row
                          key={i.id}
                          label={i.title || i.id}
                          onPress={() => {
                            const name = i.title || i.id;
                            insert({
                              type: 'reference',
                              name,
                              payload: { kind: 'session', sessionId: i.id, title: name },
                              text:
                                'The user referenced another ling session, "' +
                                name +
                                '" (' +
                                i.id +
                                '). ' +
                                'Its messages can be read with the ling tool (session.messages, sessionId ' +
                                i.id +
                                ').',
                            });
                          }}
                        />
                      ))
                  }
                </Load>
              </Sheet>
            )}
            {(panel === 'commands' || panel === 'mentions') && (
              <Sheet title={t(panel === 'commands' ? 'commands' : 'agents')} close={close}>
                <Load
                  read={(signal) =>
                    panel === 'commands'
                      ? host.api.commands(current.directory, signal).then((rows) => [
                          ...rows,
                          ...guestCommandEntries(extensions.guests, new Set(rows.map((r) => r.name))).map(
                            ({ command, guestName }) => ({
                              name: command.name,
                              description: command.description ?? guestName,
                            })
                          ),
                        ])
                      : host.api.mentions(current.directory, signal)
                  }
                >
                  {(items) =>
                    items.length ? (
                      items.map((entry) => (
                        <Row
                          key={entry.name}
                          label={entry.name}
                          detail={entry.description}
                          onPress={() => {
                            if (panel === 'commands') edit('/' + entry.name + ' ' + draft);
                            else attach({ type: 'agent', name: entry.name });
                            close();
                          }}
                        />
                      ))
                    ) : (
                      <Caption>{t('noResults')}</Caption>
                    )
                  }
                </Load>
              </Sheet>
            )}
            {panel === 'snippets' && (
              <Sheet title={t('snippets')} close={close}>
                <Load read={(signal) => host.settings.snippets(session.directory, signal)}>
                  {(items) =>
                    items.length ? (
                      items.map((item) => (
                        <Row
                          key={item.name}
                          label={item.name}
                          detail={item.description}
                          onPress={() => {
                            edit(draft + item.content);
                            close();
                          }}
                        />
                      ))
                    ) : (
                      <Caption>{t('noResults')}</Caption>
                    )
                  }
                </Load>
              </Sheet>
            )}
            {(panel === 'model' || panel === 'agent' || panel === 'effort' || panel === 'skills') && (
              <CatalogPicker
                host={host}
                api={host.api}
                current={current}
                panel={panel}
                open={open}
                close={close}
                change={change}
                insert={insert}
                disabled={!ready || !!running || busy}
              />
            )}
          </>
        }
      >
        <HostTranscript
          target={target}
          jump={jump}
          saveReading={props.saveReading}
          select={select}
          openModel={() => open('model')}
          dictating={!!voice || panel === 'dictation'}
          host={host}
          state={state}
          current={current}
          name={name}
          reading={reading}
        />
      </Conversation>
      {extensions.panel && (
        <GuestSheet
          {...extensions.panel}
          session={current}
          api={host.api}
          close={() => extensions.open(undefined)}
          accept={(part) => {
            if (!state.mounted.current || current.readOnly || !extensions.panel) throw new Error();
            const key = draftKey(current);
            if (extensions.panel.draft !== undefined) {
              if (host.drafts.read(key) !== extensions.panel.draft) throw new Error('Draft changed');
              replace('', [...host.drafts.attachments(key), part]);
            } else attach(part);
            extensions.open(undefined);
          }}
        />
      )}
    </GuestScope.Provider>
  );
}

function HostTranscript({
  target,
  jump,
  saveReading,
  select,
  openModel,
  dictating,
  host,
  state,
  current,
  name,
  reading,
}: {
  host: Connection;
  select: Props['select'];
  target?: string;
  jump: (id?: string) => void;
  openModel: () => void;
  dictating: boolean;
  state: ReturnType<typeof useConversation>;
  current: HostSession;
  name: string;
  reading: Reading;
  saveReading: (change: Partial<Reading>) => void;
}) {
  const { t, code } = useI18n();
  const c = usePalette();
  const { data, ready, busy, failed, streams, offline, retry, older, run } = state;
  const running = ready && data?.active;
  const disabled = !ready || busy;
  const { lines, remaining } = useMemo(() => {
    const base = data?.lines ?? [];
    const remaining: Stream[] = [];
    const updates = new Map<ChatLine, ChatLine>();
    for (const stream of streams) {
      const owner = base.find((line) => line.id === stream.id);
      const current = owner && (updates.get(owner) ?? owner);
      const part = current && streamedPart(current, stream);
      if (current?.time?.completed || part?.text.startsWith(stream.text)) continue;
      if (owner && current && part && !stream.reasoning && stream.text.startsWith(part.text)) {
        updates.set(owner, {
          ...current,
          parts: current.parts?.map((p) => (p === part ? { ...part, text: stream.text } : p)),
        });
      } else remaining.push(stream);
    }
    return { lines: updates.size ? base.map((line) => updates.get(line) ?? line) : base, remaining };
  }, [data?.lines, streams]);
  const list = useRef<FlashListRef<ChatLine>>(null);
  const [notice, setNotice] = useState<string>();
  const [speaking, setSpeaking] = useState(false);
  const [navigate, setNavigate] = useState<'search' | 'prompts'>();
  const [actions, menu] = useState<string>();
  const [compare, compareWith] = useState<ChatLine>();
  const [waiting, waitFor] = useState<string>();
  const [moving, moveTo] = useState(false);
  const [hits, setHits] = useState<SearchHits>();
  const changeHit = (offset: number) => {
    if (!hits) return;
    const index = (hits.index + offset + hits.matches.length) % hits.matches.length;
    setHits({ ...hits, index });
    jump(hits.matches[index].id);
  };
  const [away, setAway] = useState(false);
  const pinned = current.pinned ?? [];
  const chosen = lines.find((l) => l.id === actions);
  const append = (text: string) => state.edit([state.draft, text].filter(Boolean).join('\n'));
  const assist =
    !disabled &&
    !running &&
    !current.revert &&
    current.links?.assist &&
    current.links.assist.generatedAt >= (current.time.idle ?? 0)
      ? current.links.assist
      : undefined;
  const lastUser = lines
    .slice()
    .reverse()
    .find((l) => l.kind === 'user');
  const restore = (line: ChatLine) => {
    try {
      const parts = restoreParts(line, current.directory);
      if (!parts) throw new Error('Missing attachment');
      state.replace(line.text, parts);
    } catch {
      setNotice(t('actionFailed'));
    }
  };
  const tail = lines.at(-1);
  const tailId = tail?.id;
  const idle =
    ready &&
    !busy &&
    data?.active === false &&
    !data.issues.length &&
    !data.requests.length &&
    !data.forms.length &&
    !data.waiting.length &&
    !current.revert &&
    !current.readOnly;
  const outcome = data?.outcome;
  const unanswered =
    idle && tail?.kind === 'user' && tail.time?.created && !['interrupted', 'failed'].includes(outcome ?? '')
      ? tail.time.created
      : undefined;
  const [verified, setVerified] = useState<string>();
  const confirming = useRef<HostSnapshot | undefined>(undefined);
  const confirm = useEffectEvent(() => {
    confirming.current = data;
    state.refresh();
  });
  useEffect(() => {
    if (!unanswered || !tailId) {
      confirming.current = undefined;
      setVerified(undefined);
      return;
    }
    const timer = setTimeout(confirm, Math.max(0, 5000 + unanswered - Date.now()) + 50);
    return () => clearTimeout(timer);
  }, [unanswered, tailId]);
  useEffect(() => {
    if (
      unanswered &&
      tailId &&
      confirming.current &&
      data &&
      data.current !== confirming.current.current &&
      Date.now() >= unanswered + 5000
    ) {
      setVerified(tailId);
      confirming.current = undefined;
    }
  }, [data, unanswered, tailId]);
  const recovery =
    idle && tail && (tail.kind === 'user' || tail.kind === 'assistant')
      ? outcome === 'interrupted'
        ? 'interruptedReply'
        : outcome === 'failed'
        ? 'failedReply'
        : unanswered && verified === tail.id
        ? 'noReply'
        : undefined
      : undefined;
  const restorePrompt =
    lastUser && idle && !state.draft && !state.attachments.length ? (
      <Row label={t('edit')} icon="restore" onPress={() => restore(lastUser)} />
    ) : null;
  const [expanded, setExpanded] = useState<string[]>([]);
  useEffect(() => {
    if (!speaking) return;
    let stopped = false;
    const timer = setInterval(
      () =>
        void isSpeaking().then((active) => {
          if (!stopped && !active) setSpeaking(false);
        }),
      800
    );
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [speaking]);
  const before = useRef<HostSnapshot | undefined>(undefined);
  useEffect(() => stopReading, [host, current.id]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(undefined), 5000);
    return () => clearTimeout(id);
  }, [notice]);
  async function read(text: string) {
    try {
      if (!(await speak(text, code, reading))) throw new Error('No voice');
      setSpeaking(true);
    } catch {
      setSpeaking(false);
      setNotice(t('actionFailed'));
    }
  }
  const notify = useEffectEvent((data: HostSnapshot, prior: HostSnapshot) => {
    const request = [...data.requests, ...data.forms, ...data.waiting].some(
      (r) => ![...prior.requests, ...prior.forms, ...prior.waiting].some((old) => old.id === r.id)
    );
    if (reading.notifications && reading.notifyOnWaitingOnYou && request) setNotice(t('pending'));
    if (
      !prior.active ||
      data.active !== false ||
      data.issues.length ||
      request ||
      data.requests.length ||
      data.forms.length ||
      data.waiting.length
    )
      return;
    const last = data.lines.at(-1);
    if (data.current.outcome === 'failed' || last?.kind === 'error') {
      if (reading.notifications && reading.notifyOnError) setNotice(t('notifyOnError'));
    } else if (data.current.outcome === 'succeeded') {
      if (reading.notifications && reading.notifyOnCompletion) setNotice(t('notifyOnCompletion'));
      if (!dictating && reading.autoRead && last?.kind === 'assistant' && last.text) void read(last.text);
    }
  });
  useEffect(() => {
    const prior = before.current;
    before.current = ready ? data : undefined;
    if (ready && data && prior && data.current.id === prior.current.id) notify(data, prior);
  }, [ready, data]);
  const saved = useRef(host.positions.get(current.id));
  const nearBottom = useRef(!saved.current);
  const reveal = useEffectEvent((target: string, data: HostSnapshot) => {
    const index = lines.findIndex(
      (l) =>
        l.id === target ||
        (target.startsWith('call:') && l.parts?.some((part) => part.type === 'tool' && part.id === target.slice(5)))
    );
    if (index < 0 && data.older) {
      older();
      return;
    }
    host.targets.delete(current.id);
    jump(undefined);
    if (index < 0) {
      setNotice(t('noResults'));
      setHits(undefined);
      return;
    }
    if (hits?.anchor && hits.matches[hits.index].id === target) {
      const offset = locateChatQuote(lines[index].text, hits.anchor);
      if (offset === null) {
        setHits(undefined);
        setNotice(t('noResults'));
      } else setHits({ ...hits, matches: [{ id: target, offset }] });
    }
    nearBottom.current = false;
    void list.current?.scrollToIndex({ index, animated: !hits && !reading.quiet });
  });
  useEffect(() => {
    if (ready && data && target) reveal(target, data);
  }, [ready, data, target]);
  const bottom = () => {
    nearBottom.current = true;
    setAway(false);
    host.positions.delete(current.id);
    list.current?.scrollToEnd({ animated: !reading.quiet });
  };
  const body = { fontSize: sizes[reading.size], lineHeight: Math.round(sizes[reading.size] * reading.lineHeight) };
  return (
    <>
      {current.links?.originalSessionID && (
        <Row
          icon="back"
          label={t('back')}
          onPress={() =>
            void run(async (item, signal) => {
              if (!item.links?.originalSessionID) return;
              const original = await host.api.lookup(item.links.originalSessionID, signal);
              if (!signal.aborted) select(original);
            })
          }
        />
      )}
      {current.id && (
        <View style={s.line}>
          <View style={{ flex: 1 }}>
            <Row icon="search" label={t('search')} onPress={() => setNavigate('search')} />
          </View>
          {reading.promptNavigator && (
            <View style={{ flex: 1 }}>
              <Row icon="list" label={t('promptNavigator')} onPress={() => setNavigate('prompts')} />
            </View>
          )}
          {away && (
            <View style={{ flex: 1 }}>
              <Row icon="down" label={t('bottom')} onPress={bottom} />
            </View>
          )}
        </View>
      )}
      {hits && (
        <View style={s.line}>
          <View style={{ flex: 1 }}>
            <Row label={t('matchPrev')} icon="back" onPress={() => changeHit(-1)} />
          </View>
          <Caption>
            {hits.index + 1}/{hits.matches.length}
          </Caption>
          <View style={{ flex: 1 }}>
            <Row label={t('matchNext')} icon="next" onPress={() => changeHit(1)} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('close')}
            hitSlop={10}
            onPress={() => setHits(undefined)}
          >
            <Icon name="close" color={c.ink} />
          </Pressable>
        </View>
      )}
      {!!pinned.length && (
        <ScrollView horizontal style={{ flexGrow: 0, maxHeight: 60 }}>
          {Array.from(pinned, (id) => (
            <Row
              key={id}
              icon="pin"
              label={lines.find((l) => l.id === id)?.text.slice(0, 28) || id}
              onPress={() => jump(id)}
            />
          ))}
        </ScrollView>
      )}
      {navigate && (
        <HistorySearch
          host={host}
          current={current}
          prompts={navigate === 'prompts'}
          close={() => setNavigate(undefined)}
          jump={(line, count, results) => {
            setHits(results);
            setNavigate(undefined);
            if (!lines.some((l) => l.id === line.id)) state.reveal(count + 60);
            jump(line.id);
          }}
        />
      )}
      {chosen && (
        <MessageMenu
          host={host}
          current={current}
          line={chosen}
          lines={lines}
          disabled={
            disabled ||
            !!current.readOnly ||
            data?.issues.includes('history') ||
            (chosen.kind === 'queued'
              ? !!data?.issues.includes('queue') || !!chosen.queued?.sending
              : data?.active !== false)
          }
          close={() => menu(undefined)}
          select={select}
          run={run}
          attach={state.attach}
          replace={state.replace}
          compare={() => {
            menu(undefined);
            compareWith(chosen);
          }}
        />
      )}
      {compare && (
        <ModelComparison
          host={host}
          item={current}
          line={compare}
          close={() => compareWith(undefined)}
          select={select}
        />
      )}
      {ready && !!data?.issues.length && (
        <Row
          icon="reconnect"
          label={t('refresh')}
          detail={
            t('loadFailed') +
            ' · ' +
            data.issues
              .map((k) =>
                t(
                  k === 'history'
                    ? 'history'
                    : k === 'activity'
                    ? 'activity'
                    : k === 'queue'
                    ? 'queue'
                    : k === 'permissions'
                    ? 'permissions'
                    : 'pending'
                )
              )
              .join(' · ')
          }
          onPress={retry}
        />
      )}
      {waiting && ready && data && (
        <LiveWork
          host={host}
          current={current}
          data={data}
          disabled={disabled || !!current.readOnly}
          select={select}
          run={run}
          waiting={waiting}
          clear={() => waitFor(undefined)}
        />
      )}
      {ready && !!data?.waiting.length && (
        <ScrollView horizontal style={{ flexGrow: 0, maxHeight: 56 }}>
          {data.waiting.map((request) => (
            <Row
              key={request.id}
              icon="pending"
              label={request.title || t('pending')}
              onPress={() =>
                request.id.startsWith('workflow:') ? waitFor(request.id) : jump(request.line || 'call:' + request.id)
              }
            />
          ))}
        </ScrollView>
      )}
      {current.revert && (
        <Row
          icon="restore"
          label={t('reverted')}
          value={t('restoreAll')}
          disabled={disabled}
          onPress={() => void run((item, signal) => host.api.resolveRevert(item, 'clear', signal))}
        />
      )}
      {notice && (
        <Text accessibilityLiveRegion="polite" style={{ color: c.ink, textAlign: 'center' }}>
          {notice}
        </Text>
      )}
      {speaking && (
        <Row
          label={t('stop') + ' · ' + t('read')}
          icon="pause"
          onPress={() => {
            stopReading();
            setSpeaking(false);
          }}
        />
      )}
      {reading.costAlert && current.cost !== undefined && current.cost >= reading.warnAt && (
        <Text
          accessibilityLiveRegion="polite"
          style={{
            textAlign: 'center',
            fontWeight: '600',
            color: current.cost >= reading.criticalAt ? '#d84545' : '#b67b11',
          }}
        >
          {current.cost >= reading.criticalAt ? '⚠ ' : ''}
          {t('usage')} · ${current.cost.toFixed(2)}
        </Text>
      )}
      {failed && <Caption>{t('actionFailed')}</Caption>}
      {!ready && !offline && <ActivityIndicator color={c.ink} />}
      {state.missing && !host.workspace && !host.space && (
        <>
          <Row
            label={t('missingFolder').replace('{name}', current.directory)}
            value={t('moveSession')}
            disabled={!!current.parentID || !!current.readOnly}
            onPress={() => moveTo(true)}
          />
          {moving && <MissingFolder host={host} current={current} close={() => moveTo(false)} select={select} />}
        </>
      )}
      {offline && <Row icon="reconnect" label={t('reconnect')} detail={t('loadFailed')} onPress={retry} />}
      <View style={{ flex: 1 }}>
        <FlashList
          ref={list}
          data={lines}
          keyExtractor={(line) => line.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: reading.chatWidth === 'full' ? 0 : reading.chatWidth === 'wider' ? 8 : 17,
            paddingTop: 17,
            paddingBottom: 130,
          }}
          onLoad={() => {
            if (saved.current) {
              list.current?.scrollToOffset({ offset: saved.current.offset, animated: false });
              saved.current = undefined;
            }
          }}
          onScroll={({ nativeEvent: e }) => {
            nearBottom.current = e.contentSize.height - e.layoutMeasurement.height - e.contentOffset.y < 90;
            setAway(!nearBottom.current);
            if (current.id && ready) {
              if (nearBottom.current) host.positions.delete(current.id);
              else host.positions.set(current.id, { offset: e.contentOffset.y, limit: state.limit });
            }
          }}
          onContentSizeChange={() => {
            if (nearBottom.current) list.current?.scrollToEnd({ animated: false });
          }}
          ListHeaderComponent={
            data?.older ? (
              <Row
                icon="more"
                disabled={disabled}
                label={t('more')}
                onPress={() => {
                  nearBottom.current = false;
                  older();
                }}
              />
            ) : null
          }
          ListEmptyComponent={
            ready && !running && !data?.issues.includes('history') ? (
              <>
                <EmptyConversation>
                  {name} · {host.workspace ? t('workspace') : current.directory.split(/[\\/]/).pop()} ·{' '}
                  {current.agent ?? t('auto')}
                </EmptyConversation>
                {!current.id && (
                  <ChatStarters
                    host={host}
                    directory={current.directory}
                    global={reading.starters}
                    save={saveReading}
                    insert={append}
                    attach={state.attach}
                  />
                )}
              </>
            ) : null
          }
          extraData={hits}
          renderItem={({ item, index }) => {
            const text = item.freeLimit ? t('providerFreeLimit') : item.queued?.compact ? t('compactChat') : item.text;
            const collapsible =
              reading.collapseUser &&
              item.kind === 'user' &&
              (item.text.length > 320 || item.text.split('\n').length > 6);
            const match = hits?.matches[hits.index];
            const highlight = match?.id === item.id ? hits?.query : undefined;
            const focus =
              match && highlight && match.offset >= 0
                ? {
                    offset: match.offset,
                    length: highlight.length,
                    reveal: (y: number) => {
                      if (y < 60) return;
                      requestAnimationFrame(() => {
                        void list.current?.scrollToIndex({ index, viewOffset: 60 - y, animated: false });
                      });
                    },
                  }
                : undefined;
            const open = expanded.includes(item.id) || !!highlight;
            const mine = item.kind === 'user' || item.kind === 'queued';
            return (
              <View
                style={[
                  s.message,
                  { marginBottom: reading.compact ? 7 : 16 },
                  !!highlight && { borderStartColor: c.ink, borderStartWidth: 3, paddingStart: 8 },
                  mine && [
                    messageStyles.bubble,
                    { backgroundColor: c.secondary, marginBottom: reading.compact ? 7 : 16 },
                  ],
                ]}
              >
                {item.kind === 'event' ? (
                  item.leadReply ? (
                    <Caption>{t('team')}</Caption>
                  ) : item.reference?.payload.kind === 'chat-quote' ? (
                    <Row
                      icon="chat"
                      label={t('quoteMessage')}
                      onPress={() => {
                        if (item.reference?.payload.kind === 'chat-quote') {
                          const { messageId, quote, anchor } = item.reference.payload;
                          setHits({
                            matches: [{ id: messageId, offset: -1 }],
                            index: 0,
                            query: quote,
                            anchor: anchor ?? { text: quote, start: 0, prefix: '', suffix: '' },
                          });
                          jump(messageId);
                        }
                      }}
                    />
                  ) : (
                    !item.reference && (
                      <Caption>
                        {t(
                          item.event === 'compaction'
                            ? item.eventStatus === 'running'
                              ? 'compactBusy'
                              : item.eventStatus === 'failed'
                              ? 'compactFailed'
                              : 'compacted'
                            : item.event === 'shell'
                            ? 'shells'
                            : 'system'
                        )}
                      </Caption>
                    )
                  )
                ) : (
                  !mine &&
                  (item.kind === 'error' ? (
                    <Text style={{ fontWeight: '600', color: c.ink }}>
                      {t(item === tail && current.outcome === 'interrupted' ? 'interruptedReply' : 'errors')}
                    </Text>
                  ) : (
                    <Author />
                  ))
                )}
                {item.kind === 'queued' && <Caption>{t(item.queued?.sending ? 'running' : 'queue')}</Caption>}
                {focus && focus.offset >= item.text.length && (
                  <FocusedText
                    key={item.id + '-detail-' + focus.offset}
                    text={searchText(item).slice(item.text.length)}
                    body={body}
                    focus={{ ...focus, offset: focus.offset - item.text.length }}
                  />
                )}
                {item.attachments?.map((file, i) => (
                  <Attachment key={item.id + i} file={file} annotate={append} attach={state.attach} />
                ))}
                {item.skills?.map((skill) => (
                  <Caption key={skill.id}>{'$' + skill.name}</Caption>
                ))}
                {item.agents?.map((agent) => (
                  <Caption key={agent.name}>{'@' + agent.name}</Caption>
                ))}
                {item.kind === 'assistant' && data && (
                  <ChatContent
                    key={item.id}
                    body={body}
                    tools={reading.tools}
                    line={item}
                    focus={focus}
                    annotate={append}
                    attach={state.attach}
                    ctx={{
                      item: current,
                      paired: !host.workspace,
                      pendingPages: host.workspace ? data.waiting.map((row) => row.id) : undefined,
                      laterPages: data.laterPages,
                      api: host.api,
                      run,
                      messageId: item.id,
                      openChild: (id) =>
                        void run(async (owner, signal) => {
                          const child = await host.api.lookup(id, signal);
                          if (child.parentID !== owner.id) throw new Error('Subagent changed');
                          if (!signal.aborted) select(child);
                        }),
                      answers: data.answers,
                      disabled:
                        disabled ||
                        (data.active !== false &&
                          !item.time?.completed &&
                          !item.parts?.some((p) => p.type === 'tool')) ||
                        !!current.readOnly ||
                        !!current.revert ||
                        data.issues.includes('history') ||
                        data.issues.includes('queue'),
                    }}
                  />
                )}
                {item.kind === 'error' && item === lines.at(-1) && (
                  <>
                    {item.freeLimit && <Row label={t('model')} icon="sparkles" onPress={openModel} />}
                    {restorePrompt}
                  </>
                )}
                {item.kind !== 'assistant' && focus && focus.offset < item.text.length ? (
                  <FocusedText
                    key={item.id + '-' + focus.offset + '-' + focus.length}
                    text={item.text}
                    body={body}
                    focus={focus}
                  />
                ) : (
                  item.kind !== 'assistant' &&
                  !!text && (
                    <Text
                      selectable
                      numberOfLines={collapsible && !open ? 6 : undefined}
                      style={[s.body, body, { color: c.ink }]}
                    >
                      {text}
                    </Text>
                  )
                )}
                {item.kind !== 'error' && (
                  <View style={[s.line, mine && { alignSelf: 'flex-end' }]}>
                    {item.model && <Caption>{item.model.id}</Caption>}
                    {reading.speechButton && item.kind === 'assistant' && !!item.text && (
                      <Pressable
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t('read')}
                        onPress={() => void read(item.text)}
                      >
                        <Icon name="play" size={16} color={c.muted} />
                      </Pressable>
                    )}
                    <Pressable
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={t(item.kind === 'queued' ? 'queue' : 'more')}
                      onPress={() => menu(item.id)}
                    >
                      <Icon name="more" color={c.muted} />
                    </Pressable>
                  </View>
                )}
                {collapsible && (
                  <Row
                    label={t(open ? 'hide' : 'more')}
                    onPress={() =>
                      setExpanded((ids) => (open ? ids.filter((id) => id !== item.id) : [...ids, item.id]))
                    }
                  />
                )}
              </View>
            );
          }}
          ListFooterComponent={
            <View style={{ gap: 8 }}>
              {current.id && ready && data && !waiting && (
                <LiveWork
                  host={host}
                  current={current}
                  data={data}
                  disabled={disabled || !!current.readOnly}
                  select={select}
                  run={run}
                  refreshPending={state.refresh}
                  clear={() => waitFor(undefined)}
                />
              )}
              {remaining.map((stream) => (
                <View key={JSON.stringify([stream.id, stream.reasoning, stream.ordinal])}>
                  {stream.reasoning && <Caption>{t('reasoning')}</Caption>}
                  {stream.reasoning || !data ? (
                    <Text selectable style={[s.body, body, { color: c.muted }]}>
                      {stream.text}
                    </Text>
                  ) : (
                    <Markdown
                      source={stream.text}
                      body={body}
                      ctx={{
                        item: current,
                        paired: !host.workspace,
                        api: host.api,
                        run,
                        messageId: stream.id,
                        answers: data.answers,
                        disabled: true,
                      }}
                    />
                  )}
                </View>
              ))}
              {recovery && (
                <>
                  <Caption>{t(recovery)}</Caption>
                  {restorePrompt}
                </>
              )}
              {assist?.recap && <Caption>{assist.recap}</Caption>}
              {assist?.suggestion && (
                <Row label={assist.suggestion} icon="plus" onPress={() => append(assist.suggestion ?? '')} />
              )}
              {running && <Caption>{[t('running'), ...(reading.tools ? activeTools(lines) : [])].join(' · ')}</Caption>}
              {running && tail?.retry && (
                <Caption>
                  {t('retryingNow')} · {tail.retry.attempt} · {new Date(tail.retry.at).toLocaleTimeString()} ·{' '}
                  {tail.retry.error.message}
                </Caption>
              )}
            </View>
          }
        />
      </View>
    </>
  );
}
const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  body: { fontSize: 16, lineHeight: 25, writingDirection: 'auto' },
  message: { gap: 7, marginBottom: 18 },
});

function MissingFolder({
  host,
  current,
  close,
  select,
}: {
  host: Connection;
  current: HostSession;
  close: () => void;
  select: Props['select'];
}) {
  const { t } = useI18n();
  const action = useRef<AbortController | null>(null);
  const [busy, lock] = useState(false);
  const [failed, fail] = useState(false);
  useEffect(() => () => action.current?.abort(), []);
  function move(directory: string) {
    if (action.current) return;
    const controller = new AbortController();
    action.current = controller;
    lock(true);
    fail(false);
    void host.api.move(current, directory, controller.signal).then(
      (item) => {
        if (!controller.signal.aborted) select(item);
      },
      () => {
        if (!controller.signal.aborted) {
          fail(true);
          lock(false);
          action.current = null;
        }
      }
    );
  }
  return (
    <Sheet title={t('moveSession')} close={close}>
      {failed && <Caption>{t('actionFailed')}</Caption>}
      <MoveTargets
        api={host.api}
        current={current}
        disabled={busy}
        move={(dir) =>
          Alert.alert(t('moveSession'), dir, [
            { text: t('cancel'), style: 'cancel' },
            { text: t('confirm'), onPress: () => move(dir) },
          ])
        }
      />
    </Sheet>
  );
}
