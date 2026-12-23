import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { notifyExtension } from '@/lib/push';
import { setStringAsync } from 'expo-clipboard';
import {
  guestShellHistory,
  guestWorkspace,
  guestKnowledge,
  guestPlan,
  requireFrameProject,
} from '../../../ui/src/lib/opencode/native-guest-reads';
import { Alert, AppState, Keyboard, Linking, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { uuid } from 'expo';
import {
  LING_SDK_CHANNEL,
  LING_SDK_API_VERSION,
  GUEST_ITEM_MESSAGE_TEXT_MAX,
  type StartSessionRequest,
  type GuestModelRef,
  type GuestPopoverContext,
  type GuestPopoverClosedEvent,
  type GuestStatusControl,
  type GuestMessage,
  type GuestSessionItemMessage,
  type GuestSessionItem,
  type GuestItem,
  type GuestBlockCall,
  type HostMessage,
  type HostReadyContext,
} from '@ling/sdk';
import { serviceBytes } from '../../../ui/src/lib/opencode/guest-transfer';
import { guestMessageSchema } from '@ling/sdk/schemas';
import { guestAttachContextText } from '../../../ui/src/lib/guests/attach-text';
import { withSessionMessages } from '../../../ui/src/lib/guests/session-item';
import { guestMay } from '../../../ui/src/lib/guests/capabilities';
import type { ChatGuest } from '../../../ui/src/lib/opencode/native-guests';
import type { NativeHost, HostSession, ChatLine, PromptAttachment } from '../../../ui/src/lib/opencode/native-host';
import {
  collectExtensionBlocks,
  NO_EXTENSION_BLOCKS,
  type ExtensionBlocks,
} from '../../../ui/src/components/chat/uiBlocks/catalog';
import { useI18n } from '@/lib/i18n';
import { usePalette } from '@/lib/theme';
import { Caption, Row, Sheet } from './Controls';
import { StatusControl } from './GuestStatus';
import { Load } from './LivePanels';
import ChatGuestFrame from './ChatGuestFrame';
import type { EditorFrameEvent, EditorFrameInput } from '@/lib/fileEditor';

type Request = Extract<HostMessage, { type: 'resolve' | 'action' }>;
export type GuestPanel = {
  guest: ChatGuest;
  entry: string;
  request?: Request;
  item?: GuestItem;
  status?: boolean;
  draft?: string;
};
type Scope = {
  compose?: (text: string, append: boolean) => void;
  navigate?: (target: HostSession, message?: string) => void;
  workflow?: (id: string) => void;
  start?: (guest: ChatGuest, issue: StartSessionRequest, navigate: boolean, signal: AbortSignal) => Promise<unknown>;
  prompt?: (session: HostSession, text: string, send: boolean, signal: AbortSignal) => Promise<{ sent: string }>;
  guests: ChatGuest[];
  blocks: ExtensionBlocks;
  open: (panel: GuestPanel) => void;
  active?: boolean;
};
export const GuestScope = createContext<Scope>({ guests: [], blocks: NO_EXTENSION_BLOCKS, open: () => {} });
export const requestId = () => ({ channel: LING_SDK_CHANNEL, v: LING_SDK_API_VERSION, id: uuid.v4() } as const);

export function useChatGuests(api: NativeHost, directory: string, enabled: boolean) {
  const [guests, set] = useState<ChatGuest[]>([]);
  const [failed, fail] = useState(false);
  const [revision, reload] = useState(0);
  const [panel, open] = useState<GuestPanel>();
  useEffect(() => {
    if (!enabled) return;
    const unsubscribe = api.settings.onExtensionsChanged(() => {
      open(undefined);
      set([]);
      reload((n) => n + 1);
    });
    const ctrl = new AbortController();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') reload((n) => n + 1);
      else open(undefined);
    });
    void api.guests.list(directory, ctrl.signal).then(
      (rows) => {
        if (!ctrl.signal.aborted) {
          set(rows);
          fail(false);
        }
      },
      () => {
        if (!ctrl.signal.aborted) {
          set([]);
          fail(true);
        }
      }
    );
    return () => {
      unsubscribe();
      sub.remove();
      ctrl.abort();
    };
  }, [api, directory, enabled, revision]);
  return { guests, failed, panel, open, retry: () => reload((n) => n + 1) };
}
export const blocksOf = (guests: ChatGuest[]) =>
  collectExtensionBlocks(guests.flatMap((g) => (g.blocks ?? []).map((block) => ({ ...block, guestId: g.id }))));

export function GuestActions({
  session,
  line,
  selection,
  close,
}: {
  session: HostSession;
  line?: ChatLine;
  selection?: string;
  close: () => void;
}) {
  const { guests, open } = useContext(GuestScope);
  const role = line?.kind;
  if (line && role !== 'user' && role !== 'assistant') return null;
  return guests.map((guest) =>
    guest.actions?.map((action) => {
      const where = selection !== undefined ? 'selection' : line ? 'message' : 'session';
      if (
        action.where !== where ||
        (action.payload?.includes('messages') && (where !== 'session' || !guestMay(guest, 'conversation'))) ||
        (action.roles && ((role !== 'user' && role !== 'assistant') || !action.roles.includes(role)))
      )
        return null;
      const background = action.mode === 'background';
      const entry = background ? guest.backgroundEntry ?? guest.entry : guest.entry;
      if (!entry) return null;
      return (
        <Row
          key={guest.id + '/' + action.id}
          icon="puzzle"
          label={action.label}
          detail={guest.name}
          onPress={() => {
            const base = {
              action: action.id,
              sessionId: session.id,
              sessionTitle: session.title?.trim() || session.id,
              directory: session.directory,
            };
            const item =
              selection !== undefined && line
                ? {
                    action: base.action,
                    directory: base.directory,
                    sessionId: base.sessionId,
                    kind: 'selection' as const,
                    messageId: line.id,
                    text: selection.slice(0, GUEST_ITEM_MESSAGE_TEXT_MAX),
                  }
                : line
                ? {
                    ...base,
                    kind: 'message' as const,
                    role: role === 'user' ? ('user' as const) : ('assistant' as const),
                    messageId: line.id,
                    text: line.text.slice(0, GUEST_ITEM_MESSAGE_TEXT_MAX),
                  }
                : { ...base, kind: 'session' as const };
            close();
            open({
              guest,
              entry,
              item: background ? undefined : item,
              request: background ? { ...requestId(), type: 'action', payload: item } : undefined,
            });
          }}
        />
      );
    })
  );
}
type FrameEvent = Extract<HostMessage, { type: 'status-control-event' | 'popover-closed' | 'opencode-plugin-options' }>;
type Props = GuestPanel & {
  popover?: GuestPopoverContext;
  dismiss?: (reason: GuestPopoverClosedEvent['reason']) => void;
  disabled?: boolean;
  api: NativeHost;
  session: HostSession;
  block?: GuestBlockCall;
  answer?: (text: string) => Promise<void>;
  accept?: (part: PromptAttachment) => void;
  close?: () => void;
  fileEditor?: EditorFrameInput;
  fileEvent?: (event: EditorFrameEvent) => Promise<boolean>;
  fileHeight?: number;
};
export function GuestView(props: Props) {
  const { guest, session, entry } = props;
  return (
    <GuestInstance
      key={JSON.stringify([session.directory, session.id, guest.id, guest.storageId, guest.revision, entry])}
      {...props}
    />
  );
}

function GuestInstance(props: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { api, session, guest, entry, block, request, close } = props;
  const scope = useContext(GuestScope);
  const c = usePalette();
  const { t, code } = useI18n();
  const [controller, set] = useState<AbortController>();
  const [integration, connect] = useState<Awaited<ReturnType<typeof api.guests.context>>>();
  const [shellHistory] = useState(guestShellHistory);
  const [controls, setControls] = useState<GuestStatusControl[]>([]);
  const [summary, setSummary] = useState<string | null>(null);
  const [event, dispatch] = useState<{ seq: string; message: FrameEvent }>();
  const [popover, setPopover] = useState<GuestPopoverContext>();
  const canOpen =
    !props.fileEditor && !props.popover && !block && !request && (props.status || guest.attach !== 'dialog');
  const emit = (message: FrameEvent) => dispatch({ seq: uuid.v4(), message });
  const dismiss = (reason: GuestPopoverClosedEvent['reason']) => {
    if (!popover) return;
    setPopover(undefined);
    emit({
      channel: LING_SDK_CHANNEL,
      v: LING_SDK_API_VERSION,
      type: 'popover-closed',
      payload: { id: popover.id, reason },
    });
  };
  const picking = useRef(false);
  const [picker, setPicker] = useState<{ current?: GuestModelRef; select: (model: GuestModelRef | null) => void }>();
  const [conversation, provide] = useState<GuestSessionItem>();
  const [pluginOptionsAvailable, setPluginOptionsAvailable] = useState(false);
  const [serviceCursor, setServiceCursor] = useState<number>();
  useEffect(() => {
    if (!pluginOptionsAvailable || !controller) return;
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last: string | undefined;
    async function refresh() {
      try {
        if (AppState.currentState !== 'active' || abort.signal.aborted) return;
        const latest = await api.guests.check(guest, session.directory, abort.signal);
        if (!guestMay(latest, 'opencodePlugin')) return;
        const current = await api.settings.readExtensionPluginOptions(guest.id, abort.signal);
        if (abort.signal.aborted || (current.delivery !== 'file' && current.delivery !== 'restart')) return;
        const payload = { options: current.options, secretsSet: current.secretsSet, applied: current.applied };
        const serialized = JSON.stringify(payload);
        if (last !== serialized) {
          last = serialized;
          emit({ channel: LING_SDK_CHANNEL, v: LING_SDK_API_VERSION, type: 'opencode-plugin-options', payload });
        }
      } catch {
        // The next foreground read may recover the connection.
      } finally {
        if (!abort.signal.aborted) timer = setTimeout(() => void refresh(), 5000);
      }
    }
    // Wait for the frame handshake before sending a push.
    timer = setTimeout(() => void refresh(), 5000);
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [api, guest, session.directory, pluginOptionsAvailable, controller]);
  const target = request?.type === 'action' ? request.payload : props.item;
  const sessionAction = target?.kind === 'session' ? target : undefined;
  const [failed, fail] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    async function prepare() {
      const getGuest = () => api.guests.check(guest, session.directory, ctrl.signal);
      const latest = await getGuest();
      const access = await api.guests.context(latest, session.directory, ctrl.signal);
      if (api.guests.supportsServiceEvents && latest.service && guestMay(latest, 'service')) {
        const current = await api.guests
          .serviceEvents(latest, session.directory, undefined, ctrl.signal)
          .catch(() => undefined);
        if (!ctrl.signal.aborted) setServiceCursor(current?.cursor);
      }
      if (latest.opencodePlugin && guestMay(latest, 'opencodePlugin')) {
        const options = await api.settings.readExtensionPluginOptions(latest.id, ctrl.signal).catch(() => null);
        if (!ctrl.signal.aborted)
          setPluginOptionsAvailable(options?.delivery === 'file' || options?.delivery === 'restart');
      }
      if (ctrl.signal.aborted) return;
      connect(access);
      if (!sessionAction) return;
      const action = latest.actions?.find((a) => a.id === sessionAction.action && a.where === 'session');
      if (!action || sessionAction.sessionId !== session.id || sessionAction.directory !== session.directory)
        throw new Error();
      if (!action.payload?.includes('messages')) return;
      if (!guestMay(latest, 'conversation')) throw new Error();
      const messages: GuestSessionItemMessage[] = [];
      for (const line of await api.history(session, ctrl.signal)) {
        if ((line.kind !== 'assistant' && line.kind !== 'user') || !line.text) continue;
        messages.push({
          id: line.id,
          role: line.kind,
          text: line.text.slice(0, GUEST_ITEM_MESSAGE_TEXT_MAX),
          createdAt: line.time?.created ?? 0,
        });
      }
      const verified = await getGuest();
      if (
        !guestMay(verified, 'conversation') ||
        !verified.actions?.some((a) => a.id === action.id && a.where === 'session' && a.payload?.includes('messages'))
      )
        throw new Error();
      return withSessionMessages(sessionAction, messages);
    }
    void prepare().then(
      (item) => {
        if (!ctrl.signal.aborted) {
          provide(item);
          set(ctrl);
        }
      },
      () => {
        if (!ctrl.signal.aborted) fail(true);
      }
    );
    return () => ctrl.abort();
  }, [api, guest, session.id, session.directory, sessionAction]);
  if (failed || (!props.fileEditor && !scope.guests.includes(guest))) return <Caption>{t('loadFailed')}</Caption>;
  if (!controller || controller.signal.aborted || !integration) return null;
  const { signal } = controller;
  const context: HostReadyContext = {
    device: {
      formFactor: Math.min(width, height) >= 600 ? 'tablet' : 'phone',
      pointer: 'coarse',
      insets,
      keyboard: Keyboard.metrics()?.height ?? 0,
    },
    directory: session.directory,
    session:
      session.id && guestMay(guest, 'sessions')
        ? {
            id: session.id,
            title: session.title ?? '',
            busy: !!scope.active,
            model: session.model?.id,
            agent: session.agent,
          }
        : null,
    locale: code,
    ...(props.status ? { statusScope: 1 } : {}),
    popover: props.popover,
    surface: props.fileEditor
      ? 'file'
      : props.popover
      ? 'popover'
      : block
      ? 'block'
      : props.status
      ? 'status'
      : request?.type === 'action'
      ? 'background'
      : guest.attach === 'dialog'
      ? 'dialog'
      : 'panel',
    ...integration,
    features: {
      ...(props.status ? { statusControls: true as const, statusSummary: true as const } : {}),
      ...(canOpen || props.popover ? { popovers: true as const } : {}),
      modelPicker: true,
      ...(pluginOptionsAvailable ? { opencodePluginOptions: true as const } : {}),
      ...(guestMay(guest, 'microphone') ? { microphone: true as const } : {}),
      ...(guestMay(guest, 'notify') ? { notify: true as const } : {}),
      openSessionAnchor: true,
      sessionLinks: true,
      ...(guest.service && guestMay(guest, 'service') ? { serviceBytes: true as const } : {}),
    },
    item: props.item?.kind === 'session' && conversation ? conversation : props.item ?? null,
    block,
    theme: {
      mode: c.bg === '#000000' ? 'dark' : 'light',
      tokens: {
        background: c.bg,
        elevated: c.tile,
        foreground: c.ink,
        muted: c.muted,
        subtle: c.secondary,
        border: c.secondary,
        hover: c.secondary,
        selection: c.ink,
        focus: c.ink,
        primary: c.ink,
        mutedSurface: c.secondary,
        elevatedForeground: c.ink,
        active: c.secondary,
        selectionForeground: c.bg,
        primaryForeground: c.bg,
        primaryText: c.ink,
        successText: c.ink,
        warningText: c.ink,
        errorText: c.ink,
        infoText: c.ink,
        success: c.ink,
        warning: c.ink,
        error: c.ink,
        info: c.ink,
        font: 'system-ui',
        mono: 'monospace',
        radius: '14px',
      },
    },
  };
  const authorizeMic = async () => {
    const current = await api.guests.check(guest, session.directory, signal);
    return !signal.aborted && AppState.currentState === 'active' && guestMay(current, 'microphone');
  };
  async function invoke(raw: GuestMessage, encoded?: string) {
    if (signal.aborted) throw new Error();
    const message = guestMessageSchema.parse(
      raw.type === 'service-request' && encoded !== undefined
        ? { ...raw, payload: { ...raw.payload, bytes: serviceBytes(encoded) } }
        : raw
    );
    if (
      message.type === 'file-read' ||
      message.type === 'file-list' ||
      message.type === 'file-stat' ||
      message.type === 'generate' ||
      message.type === 'workflow-runs-list' ||
      message.type === 'workflow-runs-subscribe' ||
      message.type === 'request' ||
      message.type === 'service-request' ||
      message.type === 'service-status' ||
      message.type === 'storage'
    )
      return api.guests.request(guest, session.directory, message, signal, code);
    if (message.type === 'notify') {
      const { receipt, notice } = await api.guests.notify(guest, session.directory, message.payload, signal);
      if (signal.aborted) throw new Error();
      if (notice) {
        if (AppState.currentState !== 'active') await notifyExtension(notice);
        else if (message.payload.showWhenFocused) Alert.alert(notice.title, notice.body);
      }
      return receipt;
    }
    const latest = await api.guests.check(guest, session.directory, signal);
    if (signal.aborted) throw new Error();
    if (message.type === 'opencode-plugin-options-get' || message.type === 'opencode-plugin-options-set') {
      if (!pluginOptionsAvailable || !latest.opencodePlugin || !guestMay(latest, 'opencodePlugin')) throw new Error();
      const current = await api.settings.readExtensionPluginOptions(guest.id, signal);
      if (current.delivery !== 'file' && current.delivery !== 'restart') throw new Error();
      const receipt =
        message.type === 'opencode-plugin-options-set'
          ? await api.settings.writeExtensionPluginOptions(guest.id, message.payload, signal)
          : current;
      if (signal.aborted || (receipt.delivery !== 'file' && receipt.delivery !== 'restart')) throw new Error();
      const { kind, options, secretsSet, applied } = receipt;
      if (message.type === 'opencode-plugin-options-set')
        emit({
          channel: LING_SDK_CHANNEL,
          v: LING_SDK_API_VERSION,
          type: 'opencode-plugin-options',
          payload: { options, secretsSet, applied },
        });
      return { kind, options, secretsSet, applied };
    }
    if (message.type === 'close' && close) {
      close();
      return true;
    }
    if (message.type === 'action-result' && request?.type === 'action' && request.id === message.id) {
      if (!message.payload.ok) throw new Error();
      close?.();
      return true;
    }
    const confirm = (text: string) =>
      new Promise<boolean>((resolve) =>
        Alert.alert(
          guest.name,
          text.slice(0, 500),
          [
            { text: t('cancel'), onPress: () => resolve(false), style: 'cancel' },
            { text: t('confirm'), onPress: () => resolve(true) },
          ],
          { cancelable: true, onDismiss: () => resolve(false) }
        )
      );
    const directory = session.directory;
    const targetSession = async (id: string) => {
      const row = await api.lookup(id, signal);
      if (row.directory !== directory || signal.aborted) throw new Error('Different project');
      return row;
    };
    if (message.type === 'status-controls' && props.status) {
      setControls(message.payload.controls);
      return true;
    }
    if (message.type === 'status-summary' && props.status && message.payload.scope === context.statusScope) {
      setSummary(message.payload.summary);
      return true;
    }
    if (message.type === 'popover-open' && canOpen) {
      const { id, data } = message.payload;
      dismiss('replaced');
      setPopover({ id, data });
      return true;
    }
    if (message.type === 'popover-close' || message.type === 'popover-anchor') {
      if (props.popover && props.popover.id !== message.payload.id) throw new Error();
      if (message.type === 'popover-close') {
        const reason = message.payload.reason ?? 'closed';
        if (props.popover) props.dismiss?.(reason);
        else if (popover?.id === message.payload.id) dismiss(reason);
      }
      return true;
    }
    if (message.type === 'microphone-open') {
      if (!guestMay(latest, 'microphone') || !(await confirm(t('capMic'))) || !(await authorizeMic()))
        throw new Error();
      return true;
    }
    if (message.type === 'pick-model') {
      if (picking.current) throw new Error();
      picking.current = true;
      return new Promise((resolve) => {
        const cancel = () => select(null);
        function select(model: GuestModelRef | null) {
          signal.removeEventListener('abort', cancel);
          picking.current = false;
          setPicker(undefined);
          resolve({ model });
        }
        signal.addEventListener('abort', cancel, { once: true });
        setPicker({ current: message.payload.current, select });
      });
    }
    if (message.type === 'file-write') {
      if (!guestMay(latest, 'files') || !(await confirm(t('write') + ' · ' + message.payload.path))) throw new Error();
      return api.guests.request(guest, directory, message, signal);
    }
    if (message.type === 'workspace-read' || message.type === 'workspace-subscribe') {
      if (!guestMay(latest, 'sessions')) throw new Error();
      return guestWorkspace(
        api,
        directory,
        guest.id,
        message.type === 'workspace-read' ? message.payload : message.payload.query,
        signal
      );
    }
    if (message.type === 'knowledge-list' || message.type === 'knowledge-subscribe') {
      if (!guestMay(latest, 'knowledge')) throw new Error();
      return guestKnowledge(api, directory, message.payload, signal);
    }
    if (message.type === 'knowledge-read-plan' || message.type === 'knowledge-open-plan') {
      if (!guestMay(latest, 'knowledge')) throw new Error();
      const plan = await guestPlan(api, directory, message.payload.projectId, message.payload.planId, signal);
      if (message.type === 'knowledge-read-plan') return plan;
      if (!signal.aborted) Alert.alert(plan.title, plan.body);
      return true;
    }
    if (message.type === 'workflow-run-open') {
      if (!scope.workflow || session.id !== message.payload.sessionId) throw new Error();
      await api.guests.request(guest, directory, message, signal);
      if (signal.aborted) throw new Error();
      scope.workflow(message.payload.runId);
      return true;
    }
    if (message.type === 'shells-subscribe') {
      if (!guestMay(latest, 'shells')) throw new Error();
      const filter = message.payload.scope;
      if (filter.kind === 'project') requireFrameProject(directory, filter.projectId);
      const target = filter.kind === 'session' ? await targetSession(filter.sessionId) : session;
      const rows = await api.guestShells(target, false, signal);
      return {
        kind: 'shells',
        scope: filter,
        ...shellHistory.snapshot(rows, filter.kind === 'session' ? target.id : undefined),
      };
    }
    if (message.type === 'shell-output' || message.type === 'shell-stop') {
      if (!guestMay(latest, 'shells')) throw new Error();
      const { shellId } = message.payload;
      const { shells, ended } = await api.guestShells(session, false, signal);
      const shell = [...shells, ...ended].find((row) => row.id === shellId);
      if (!shell) throw new Error();
      const owner = await targetSession(shell.sessionID);
      if (message.type === 'shell-output')
        return api.shellOutput(owner, shell.id, signal, message.payload.cursor, message.payload.tailBytes);
      if (!(await confirm(t('stop') + ' · ' + shell.command))) throw new Error();
      if (!guestMay(await api.guests.check(guest, directory, signal), 'shells')) throw new Error();
      await api.stopShell(owner, shell.id, signal);
      shellHistory.stopped(shell.id);
      return { stopped: true };
    }
    if (message.type === 'toast') {
      const { message: text, copy } = message.payload;
      if (copy)
        Alert.alert(guest.name, text, [
          { text: t('cancel'), style: 'cancel' },
          { text: t('copy'), onPress: () => void setStringAsync(copy === true ? text : copy.text) },
        ]);
      else Alert.alert(guest.name, text);
      return true;
    }
    if (message.type === 'clipboard-write') {
      if (!(await setStringAsync(message.payload.text))) throw new Error();
      return true;
    }
    if (message.type === 'open-url') {
      const url = new URL(message.payload.url);
      if (
        !['http:', 'https:'].includes(url.protocol) ||
        url.username ||
        url.password ||
        !(await confirm(url.href)) ||
        signal.aborted
      )
        throw new Error();
      await Linking.openURL(url.href);
      return true;
    }
    if (message.type === 'compose') {
      if (!scope.compose || session.readOnly) throw new Error();
      scope.compose(message.payload.text, message.payload.mode !== 'replace');
      return true;
    }
    if (message.type === 'open-session') {
      if (!scope.navigate || !guestMay(latest, 'sessions')) throw new Error();
      scope.navigate(await targetSession(message.payload.sessionId), message.payload.messageId);
      return true;
    }
    if (message.type === 'start-session') {
      const issue = message.payload;
      requireFrameProject(directory, issue.projectId);
      if (
        !scope.start ||
        !guestMay(latest, 'sessions') ||
        (issue.text && !guestMay(latest, 'prompt')) ||
        !/^https?:\/\//i.test(issue.url) ||
        !(await confirm(
          [
            issue.title,
            issue.worktree &&
              (issue.worktree === true
                ? t('branch')
                : issue.worktree.kind === 'existing'
                ? issue.worktree.directory
                : [t('branch'), issue.worktree.name, issue.worktree.baseBranch].filter(Boolean).join(' · ')),
            issue.text || issue.url,
          ]
            .filter(Boolean)
            .join('\n')
        ))
      )
        throw new Error();
      const allowed = await api.guests.check(guest, directory, signal);
      if (!guestMay(allowed, 'sessions') || (issue.text && !guestMay(allowed, 'prompt'))) throw new Error();
      return scope.start(guest, issue, issue.navigation !== 'preserve', signal);
    }
    if (message.type === 'session-link' || message.type === 'session-unlink') {
      const { sessionId, url } = message.payload;
      if (!/^https?:\/\//i.test(url) || (sessionId && !guestMay(latest, 'sessions'))) throw new Error();
      const target = sessionId ? await targetSession(sessionId) : session;
      await api.guestLink(target, latest, message.type === 'session-link' ? message.payload : url, signal);
      return true;
    }
    if (message.type === 'prompt') {
      const { text, send } = message.payload;
      if (!scope.prompt || !guestMay(guest, 'prompt') || !session.id || session.readOnly) throw new Error();
      if (send && !(await confirm(text))) throw new Error();
      const current = await api.guests.check(guest, session.directory, signal);
      if (!guestMay(current, 'prompt') || signal.aborted) throw new Error();
      return scope.prompt(session, text, !!send, signal);
    }
    if (message.type === 'block-answer' && props.answer && !block?.answered) {
      if (!(await confirm(message.payload.text)) || signal.aborted) throw new Error();
      await props.answer(message.payload.text);
      return true;
    }
    if (!props.accept) throw new Error();
    const issue =
      message.type === 'attach'
        ? message.payload
        : message.type === 'resolve-result' &&
          request?.type === 'resolve' &&
          message.id === request.id &&
          'item' in message.payload
        ? message.payload.item
        : undefined;
    if (!issue || !/^https?:\/\//i.test(issue.url)) throw new Error();
    const text = guestAttachContextText(issue);
    if (!(await confirm(text)) || signal.aborted) throw new Error();
    props.accept({
      type: 'reference',
      name: issue.title,
      text,
      payload: { kind: 'guest-issue', providerId: guest.id, id: issue.id, title: issue.title, url: issue.url },
    });
    return true;
  }
  return (
    <View>
      {summary && <Caption>{summary}</Caption>}
      {controls.map((item) => (
        <StatusControl
          key={item.id}
          item={item}
          disabled={!!props.disabled}
          act={(payload) =>
            emit({ channel: LING_SDK_CHANNEL, v: LING_SDK_API_VERSION, type: 'status-control-event', payload })
          }
        />
      ))}
      <ChatGuestFrame
        event={event}
        fileEditor={props.fileEditor}
        fileEvent={props.fileEvent}
        fileHeight={props.fileHeight}
        readServiceEvents={
          api.guests.supportsServiceEvents && guestMay(guest, 'service')
            ? (after) => api.guests.serviceEvents(guest, session.directory, after, signal)
            : undefined
        }
        serviceCursor={serviceCursor}
        guestId={guest.id}
        entry={entry}
        context={context}
        request={request?.type === 'action' && conversation ? { ...request, payload: conversation } : request}
        dom={{
          useExpoDOMWebView: false,
          matchContents: true,
          scrollEnabled: false,
          allowFileAccess: false,
          sharedCookiesEnabled: false,
          style: { flex: 0 },
        }}
        authorizeMic={authorizeMic}
        stopLabel={t('stop')}
        invoke={invoke}
        load={(path) => api.guests.asset(guest, path, signal)}
        fail={async () => {
          controller.abort();
          fail(true);
        }}
      />
      {popover && (
        <Sheet title={guest.name} close={() => dismiss('outside')}>
          <GuestView
            key={popover.id}
            api={api}
            session={session}
            guest={guest}
            entry={entry}
            popover={popover}
            dismiss={dismiss}
            close={() => dismiss('closed')}
          />
        </Sheet>
      )}
      {picker && (
        <Sheet title={t('model')} close={() => picker.select(null)}>
          <Load read={(signal) => api.models(session.directory, signal)}>
            {(rows) =>
              rows.length ? (
                rows.map((row) => (
                  <Row
                    key={row.providerID + '/' + row.id}
                    label={row.name}
                    detail={row.providerID}
                    checked={picker.current?.modelID === row.id && picker.current.providerID === row.providerID}
                    onPress={() => picker.select({ providerID: row.providerID, modelID: row.id })}
                  />
                ))
              ) : (
                <Caption>{t('empty')}</Caption>
              )
            }
          </Load>
        </Sheet>
      )}
    </View>
  );
}

export function GuestSheet(props: Props & { close: () => void }) {
  return (
    <Sheet title={props.guest.name} close={props.close}>
      <GuestView {...props} />
    </Sheet>
  );
}
