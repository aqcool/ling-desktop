'use dom';
import { useEffect, useRef, useState } from 'react';
import { canCaptureGuestMicrophone, startGuestMicrophone } from '../../../ui/src/lib/guests/microphone';
import type { DOMProps } from 'expo/dom';
import {
  LING_SDK_CHANNEL,
  LING_SDK_API_VERSION,
  GUEST_REQUEST_TIMEOUT_MS,
  type HostMessage,
  type HostReadyContext,
  type GuestMessage,
  type JsonValue,
} from '@ling/sdk';
import {
  createGuestFileChannel,
  isGuestFileMessage,
  type GuestFileChannel,
} from '../../../ui/src/lib/guests/file-editor-channel';
import {
  decodeEditorDocument,
  encodeEditorSnapshot,
  type EditorFrameEvent,
  type EditorFrameInput,
} from '@/lib/fileEditor';
import { runDeviceGuestStorage } from '../../../ui/src/lib/guests/device-storage';
import { serviceBytes, bridgeBytes } from '../../../ui/src/lib/opencode/guest-transfer';
import { hostMessageSchema, parseHostMessage } from '@ling/sdk/schemas';
import { inlineRelayHtmlDocument } from '../../../ui/src/lib/relay/inline-document';
import { machineFrameDocument, machineFrameMessageSchema } from '../../../ui/src/lib/guests/machine-frame';

type Request = Extract<HostMessage, { type: 'resolve' | 'action' }>;
type Props = {
  dom?: DOMProps;
  guestId: string;
  entry: string;
  context: HostReadyContext;
  request?: Request;
  event?: {
    seq: string;
    message: Extract<HostMessage, { type: 'status-control-event' | 'popover-closed' | 'opencode-plugin-options' }>;
  };
  fileEditor?: EditorFrameInput;
  fileHeight?: number;
  fileEvent?: (event: EditorFrameEvent) => Promise<boolean>;
  readServiceEvents?: (after?: number) => Promise<{ cursor: number; events: { topic: string; data: JsonValue }[] }>;
  serviceCursor?: number;
  load: (path: string) => Promise<{ type: string; base64: string }>;
  invoke: (message: GuestMessage, encoded?: string) => Promise<unknown>;
  authorizeMic: () => Promise<boolean>;
  stopLabel: string;
  fail: () => Promise<void>;
};
const envelope = { channel: LING_SDK_CHANNEL, v: LING_SDK_API_VERSION } as const;

export default function ChatGuestFrame(props: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const fileChannel = useRef<GuestFileChannel | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const session = props.context.session;
  useEffect(() => {
    frame.current?.contentWindow?.postMessage(
      { ...envelope, type: 'session', payload: { session: latest.current.context.session } } satisfies HostMessage,
      '*'
    );
  }, [session?.id, session?.busy, session?.title, session?.model, session?.agent]);
  useEffect(() => {
    const { event } = latest.current;
    if (event) frame.current?.contentWindow?.postMessage(event.message, '*');
  }, [props.event?.seq]);
  useEffect(() => {
    const requestId = props.fileEditor?.saveRequest;
    const channel = fileChannel.current;
    if (!requestId || !channel) return;
    let cancelled = false;
    void (async () => {
      try {
        const snapshot = await channel.requestSnapshot('save');
        if (cancelled) return;
        const saved = await latest.current.fileEvent?.({
          type: 'snapshot',
          requestId,
          snapshot: encodeEditorSnapshot(snapshot),
        });
        if (saved && !cancelled) channel.markSaved(snapshot.version);
      } catch {
        if (!cancelled) await latest.current.fileEvent?.({ type: 'snapshot-error', requestId });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [props.fileEditor?.saveRequest]);
  const [stopListening, setStopListening] = useState<() => void>();
  const [height, resize] = useState(props.context.surface === 'block' ? 240 : 420);
  useEffect(() => {
    const child = frame.current;
    const { request } = latest.current;
    if (!child) return;
    const controller = new AbortController(),
      signal = controller.signal;
    let ready = false,
      loads = 0,
      done = false;
    function fail() {
      if (signal.aborted) return;
      controller.abort();
      fileChannel.current?.disconnect();
      fileChannel.current = null;
      void latest.current.fileEvent?.({ type: 'disconnected' });
      void latest.current.fail();
    }
    const timer = setTimeout(fail, GUEST_REQUEST_TIMEOUT_MS);
    const send = (msg: HostMessage) => {
      if (!signal.aborted) child.contentWindow?.postMessage(msg, '*');
    };
    let serviceTimer: ReturnType<typeof setTimeout> | undefined;
    let serviceCursor = latest.current.serviceCursor;
    const readEvents = async () => {
      try {
        if (!document.hidden && !signal.aborted && latest.current.readServiceEvents) {
          const batch = await latest.current.readServiceEvents(serviceCursor);
          if (signal.aborted) return;
          for (const payload of batch.events) {
            const message = parseHostMessage({ ...envelope, type: 'service-event', payload });
            if (message) send(message);
          }
          serviceCursor = batch.cursor;
        }
      } catch {
        // Keep the cursor so a reconnect can deliver retained events.
      } finally {
        if (!signal.aborted && latest.current.readServiceEvents)
          serviceTimer = setTimeout(() => void readEvents(), 1500);
      }
    };
    signal.addEventListener('abort', () => clearTimeout(serviceTimer));
    let microphone: AbortController | undefined;
    const stopMic = (reason?: 'revoked' | 'device-lost') => {
      if (!microphone) return;
      microphone.abort();
      microphone = undefined;
      setStopListening(undefined);
      if (reason) send({ ...envelope, type: 'microphone-ended', payload: { reason } });
    };
    const hide = () => {
      if (document.hidden) stopMic('revoked');
    };
    document.addEventListener('visibilitychange', hide);
    signal.addEventListener('abort', () => {
      stopMic();
      document.removeEventListener('visibilitychange', hide);
    });
    const openMic = async (message: Extract<GuestMessage, { type: 'microphone-open' }>) => {
      if (microphone || document.hidden || !canCaptureGuestMicrophone()) throw new Error();
      const owner = new AbortController();
      microphone = owner;
      try {
        await latest.current.invoke(message);
        if (owner.signal.aborted || document.hidden) throw new Error();
        let expires = Date.now() + 6000;
        const capture = await startGuestMicrophone({
          sampleRate: message.payload.sampleRate,
          onSamples(samples) {
            if (owner.signal.aborted) return;
            if (document.hidden || Date.now() >= expires) return stopMic('revoked');
            send({ ...envelope, type: 'microphone-audio', payload: { samples } });
          },
          onDeviceLost() {
            if (microphone === owner) stopMic('device-lost');
          },
        });
        if (owner.signal.aborted) {
          capture.stop();
          throw new Error();
        }
        let expiry = setTimeout(() => stopMic('revoked'), Math.max(0, expires - Date.now()));
        const check = async () => {
          const allowed = await latest.current.authorizeMic().catch(() => false);
          if (microphone !== owner) return;
          if (!allowed || Date.now() >= expires) return stopMic('revoked');
          clearTimeout(expiry);
          expires = Date.now() + 6000;
          expiry = setTimeout(() => stopMic('revoked'), 6000);
          timer = setTimeout(check, 3000);
        };
        let timer = setTimeout(check, 3000);
        owner.signal.addEventListener('abort', () => {
          clearTimeout(timer);
          clearTimeout(expiry);
          capture.stop();
        });
        setStopListening(() => () => {
          if (microphone === owner) stopMic('revoked');
        });
        return { opened: true };
      } catch (error) {
        if (microphone === owner) stopMic();
        throw error;
      }
    };
    const subscriptions = new Map<string, () => void>();
    const subscribe = async (message: GuestMessage, key: string, type: string, subscriptionId: string) => {
      subscriptions.get(key)?.();
      if (subscriptions.size >= 16) throw new Error('Subscription limit reached');
      let stopped = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const stop = () => {
        stopped = true;
        clearTimeout(timer);
        subscriptions.delete(key);
      };
      subscriptions.set(key, stop);
      const publish = async () => {
        if (stopped || signal.aborted) return;
        if (!document.hidden) {
          const snapshot = await latest.current.invoke(message);
          if (stopped || signal.aborted) return;
          const update = hostMessageSchema.safeParse({ ...envelope, type, payload: { subscriptionId, snapshot } });
          if (!update.success) throw new Error('Invalid snapshot');
          send(update.data);
        }
        timer = setTimeout(
          () =>
            void publish().catch(() => {
              if (!stopped) {
                stop();
                fail();
              }
            }),
          5000
        );
      };
      try {
        await publish();
      } catch (error) {
        stop();
        throw error;
      }
    };
    const receive = async (e: MessageEvent) => {
      if (signal.aborted || e.source !== child.contentWindow || e.origin !== 'null') return;
      const parsed = machineFrameMessageSchema.safeParse(e.data);
      if (!parsed.success) return;
      const { message, clicked } = parsed.data;
      if (message.type === 'hello') {
        if (ready) return;
        ready = true;
        send({
          ...envelope,
          type: 'ready',
          payload: {
            ...latest.current.context,
            features: {
              ...latest.current.context.features,
              microphone: canCaptureGuestMicrophone() ? latest.current.context.features?.microphone : undefined,
              ...(globalThis.indexedDB ? { deviceStorage: true as const } : {}),
            },
          },
        });
        if (latest.current.readServiceEvents) void readEvents();
        if (latest.current.fileEditor) {
          try {
            const channel = createGuestFileChannel(decodeEditorDocument(latest.current.fileEditor.document), {
              onChange: (change) => {
                void latest.current.fileEvent?.({ type: 'change', change });
              },
              onSave: () => {
                void latest.current.fileEvent?.({ type: 'save' });
              },
              onUnsupported: () => {
                void latest.current.fileEvent?.({ type: 'unsupported' });
              },
            });
            fileChannel.current = channel;
            channel.connect(send);
            void latest.current.fileEvent?.({ type: 'ready' });
          } catch {
            fail();
            return;
          }
        }
        if (request) send(request);
        else clearTimeout(timer);
        return;
      }
      if (!ready) return;
      if (isGuestFileMessage(message)) {
        fileChannel.current?.receive(message);
        return;
      }
      if (!('id' in message)) return;
      const id = message.id;
      if (message.type === 'action-result' || message.type === 'resolve-result') {
        if (done || !request || id !== request.id || message.type !== request.type + '-result') return;
        done = true;
        clearTimeout(timer);
        try {
          await latest.current.invoke(message);
        } catch {
          fail();
        }
        return;
      }
      try {
        if (
          message.type === 'workspace-subscribe' ||
          message.type === 'knowledge-subscribe' ||
          message.type === 'workflow-runs-subscribe' ||
          message.type === 'shells-subscribe'
        ) {
          const type = message.type.slice(0, -'-subscribe'.length);
          const id = message.payload.subscriptionId;
          await subscribe(message, type + ':' + id, type, id);
        } else if (
          message.type === 'workspace-unsubscribe' ||
          message.type === 'knowledge-unsubscribe' ||
          message.type === 'workflow-runs-unsubscribe' ||
          message.type === 'shells-unsubscribe'
        ) {
          subscriptions.get(message.type.slice(0, -'-unsubscribe'.length) + ':' + message.payload.subscriptionId)?.();
        } else if (message.type === 'microphone-close') stopMic();
        else if (message.type === 'resize') resize(Math.max(80, Math.min(640, message.payload.height)));
        else {
          const background = [
            'storage',
            'request',
            'service-request',
            'service-status',
            'file-read',
            'file-stat',
            'file-list',
            'workspace-read',
            'knowledge-list',
            'knowledge-read-plan',
            'workflow-runs-list',
            'shell-output',
            'generate',
            'toast',
            'notify',
            'status-controls',
            'status-summary',
            'opencode-plugin-options-get',
            'popover-close',
            'popover-anchor',
          ].includes(message.type);
          if (
            !background &&
            (!clicked || document.activeElement !== child || navigator.userActivation?.isActive !== true)
          )
            throw new Error();
          let payload: unknown;
          if (message.type === 'microphone-open') payload = await openMic(message);
          else if (message.type === 'service-request' && message.payload.bytes) {
            const { bytes, ...rest } = message.payload;
            payload = await latest.current.invoke({ ...message, payload: rest }, bridgeBytes(bytes));
          } else payload = await latest.current.invoke(message);
          if (signal.aborted) return;
          if (message.type === 'storage' && message.payload.scope === 'device') {
            if (
              !payload ||
              typeof payload !== 'object' ||
              !('guestId' in payload) ||
              payload.guestId !== props.guestId ||
              !('storageId' in payload) ||
              typeof payload.storageId !== 'string' ||
              !('runtimeKey' in payload) ||
              typeof payload.runtimeKey !== 'string'
            )
              throw new Error();
            payload = await runDeviceGuestStorage(
              { runtimeKey: payload.runtimeKey, guestId: props.guestId, storageId: payload.storageId },
              message.payload,
              () => !signal.aborted
            );
          }
          if (message.type === 'service-request' && message.payload.responseType === 'bytes') {
            if (
              !payload ||
              typeof payload !== 'object' ||
              !('status' in payload) ||
              !('base64' in payload) ||
              typeof payload.base64 !== 'string'
            )
              throw new Error();
            payload = { status: payload.status, bytes: serviceBytes(payload.base64) };
          }
          if (signal.aborted) return;
          const result = parseHostMessage({
            ...envelope,
            type: 'result',
            id,
            ok: true,
            ...(payload === true || payload === undefined ? {} : { payload }),
          });
          if (!result) throw new Error();
          send(result);
          return;
        }
        send({ ...envelope, type: 'result', id, ok: true });
      } catch {
        send({ ...envelope, type: 'result', id, ok: false, code: 'HOST_REJECTED', error: 'Unavailable' });
      }
    };
    window.addEventListener('message', receive);
    void inlineRelayHtmlDocument({
      prefix: '/api/guests/' + props.guestId + '/',
      entry: props.entry,
      origin: 'https://extension.invalid',
      strictSubresources: true,
      signal,
      load: async (path) => {
        const asset = await latest.current.load(path);
        return new Response(
          Uint8Array.from(atob(asset.base64), (char) => char.charCodeAt(0)),
          { headers: { 'content-type': asset.type } }
        );
      },
    }).then((page) => {
      if (signal.aborted) return;
      child.onload = () => {
        if (++loads > 1) fail();
      };
      child.srcdoc = machineFrameDocument(page);
    }, fail);
    return () => {
      clearTimeout(timer);
      controller.abort();
      fileChannel.current?.disconnect();
      fileChannel.current = null;
      subscriptions.forEach((stop) => stop());
      window.removeEventListener('message', receive);
      child.onload = null;
    };
  }, [props.guestId, props.entry, props.request?.type, props.request?.id]);
  return (
    <>
      {stopListening && (
        <button type="button" onClick={stopListening} style={{ width: '100%', minHeight: 44 }}>
          {props.guestId} · {props.stopLabel}
        </button>
      )}
      <iframe
        ref={frame}
        title={props.guestId}
        referrerPolicy="no-referrer"
        sandbox="allow-scripts"
        style={{ display: 'block', width: '100%', height: props.fileHeight ?? height, border: 0 }}
      />
    </>
  );
}
