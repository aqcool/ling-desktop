import { directoryHeaders } from './directory-headers';
import { bridgeBytes, serviceBody, serviceReply } from './guest-transfer';
import type { GuestStatusActionEvent } from '@ling/sdk';
import {
  guestNotifyRequestSchema,
  guestNotifyResultSchema,
  guestMessageSchema,
  guestStatusViewSchema,
  guestStorageResultSchema,
} from '@ling/sdk/schemas';
import { z } from 'zod';
import { isGuestActive, guestMay } from '../guests/capabilities';
import { guestInLocalFolders } from '../guests/folder-scope';
import { joinGuestMarks, parseGuestMarksJson, EMPTY_GUEST_MARK_INDEX } from '../guests/marks';
import { parseGuestCatalogJson } from '../guests/parse';
import type { InstalledGuest } from '../guests/types';

export type ChatGuest = InstalledGuest;
export function nativeGuests(
  baseUrl: string,
  transport: typeof globalThis.fetch,
  local: boolean,
  runtimeKey = baseUrl
) {
  async function read(path: string, signal: AbortSignal, body?: object, directory?: string) {
    if (local || signal.aborted) throw new Error('Extension unavailable');
    const response = await transport(new URL('/api/guests' + path, baseUrl), {
      signal,
      method: body ? 'POST' : 'GET',
      headers: body ? { ...directoryHeaders(directory), 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) throw new Error('Extension unavailable');
    return response;
  }
  async function list(directory: string, signal: AbortSignal) {
    if (local) return [];
    const catalog = parseGuestCatalogJson(await (await read('', signal)).text());
    if (!catalog) throw new Error('Extension catalog unavailable');
    return catalog.guests.filter((g) => g.storageId && isGuestActive(g) && guestInLocalFolders(g, [directory]));
  }
  async function check(guest: ChatGuest, directory: string, signal: AbortSignal) {
    const next = (await list(directory, signal)).find((row) => row.id === guest.id);
    if (
      !next ||
      next.storageId !== guest.storageId ||
      next.version !== guest.version ||
      next.revision !== guest.revision ||
      signal.aborted
    )
      throw new Error('Extension changed');
    return next;
  }
  async function service(guest: ChatGuest, signal: AbortSignal, body: object) {
    if (!guest.service || !guestMay(guest, 'service')) throw new Error('Service unavailable');
    return z
      .object({ status: z.number().int().min(100).max(599), body: z.string() })
      .parse(await (await read('/' + guest.id + '/service/request', signal, body)).json());
  }
  return {
    supportsServiceEvents: !local && runtimeKey === 'phone',
    list,
    async marks(signal: AbortSignal) {
      if (local) return EMPTY_GUEST_MARK_INDEX;
      const [catalogResponse, marksResponse] = await Promise.all([read('', signal), read('/marks', signal)]);
      const catalog = parseGuestCatalogJson(await catalogResponse.text());
      const entries = parseGuestMarksJson(await marksResponse.text());
      if (!catalog || !entries) throw new Error('Extension marks unavailable');
      return joinGuestMarks(entries, catalog.guests, [], EMPTY_GUEST_MARK_INDEX);
    },
    async serviceNotices(active: boolean, ack: number[], signal: AbortSignal) {
      if (local || runtimeKey !== 'phone') throw new Error('Service unavailable');
      const body = await (await read('/service-notices', signal, { active, ack })).json();
      return z
        .object({
          notices: z.array(
            z.object({
              id: z.number().int().nonnegative(),
              title: z.string(),
              body: z.string().optional(),
              tag: z.string().min(1),
              showWhenFocused: z.boolean(),
              wasHidden: z.boolean(),
            })
          ),
        })
        .parse(body).notices;
    },
    async serviceEvents(guest: ChatGuest, directory: string, after: number | undefined, signal: AbortSignal) {
      const current = await check(guest, directory, signal);
      if (!current.service || !guestMay(current, 'service') || runtimeKey !== 'phone')
        throw new Error('Service unavailable');
      const suffix = after === undefined ? '' : '?after=' + encodeURIComponent(String(after));
      const response = await read('/' + current.id + '/service/events' + suffix, signal);
      return z
        .object({
          cursor: z.number().int().nonnegative(),
          events: z.array(z.object({ topic: z.string(), data: z.json() })),
        })
        .parse(await response.json());
    },
    async context(guest: ChatGuest, directory: string, signal: AbortSignal) {
      const current = await check(guest, directory, signal);
      const response = await read('/' + current.id + '/oauth/status', signal);
      const { connected, account, settings } = z
        .object({
          connected: z.boolean(),
          account: z.string(),
          settings: z.record(z.string().regex(/^[a-z][a-z0-9-]*$/), z.string()),
        })
        .parse(await response.json());
      return { connection: { connected, account }, settings };
    },
    async status(
      guest: ChatGuest,
      directory: string,
      sessionId: string,
      locale: string,
      signal: AbortSignal,
      event?: GuestStatusActionEvent
    ) {
      const current = await check(guest, directory, signal);
      const source = current.statusSource;
      if (!sessionId || !source || source.path !== guest.statusSource?.path) throw new Error('Status unavailable');
      const result = await service(current, signal, {
        path: source.path,
        query: { locale, directory, sessionId },
        ...(event ? { method: 'POST', body: JSON.stringify(event) } : { method: 'GET' }),
      });
      if (result.status < 200 || result.status >= 300) throw new Error('Status request failed');
      if (!event) return guestStatusViewSchema.parse(JSON.parse(result.body));
    },
    check,
    async asset(guest: ChatGuest, path: string, signal: AbortSignal) {
      const url = new URL(path, baseUrl);
      const prefix = '/api/guests/' + guest.id + '/';
      if (
        url.origin !== new URL(baseUrl).origin ||
        !url.pathname.startsWith(prefix) ||
        decodeURIComponent(url.pathname.slice(prefix.length))
          .split('/')
          .some((p) => !p || p === '.' || p === '..' || /[\\\0]/.test(p))
      )
        throw new Error('Invalid extension file');
      const response = await read(url.pathname.slice('/api/guests'.length), signal);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length > 40 * 1024 * 1024) throw new Error('File too large');
      return { type: response.headers.get('content-type') ?? 'application/octet-stream', base64: bridgeBytes(bytes) };
    },
    async notify(guest: ChatGuest, directory: string, request: unknown, signal: AbortSignal) {
      const latest = await check(guest, directory, signal);
      if (!guestMay(latest, 'notify')) throw new Error('Not granted');
      const response = await read(
        '/' + latest.id + '/notify',
        signal,
        guestNotifyRequestSchema.parse(request),
        directory
      );
      const { result } = z.object({ ok: z.literal(true), result: z.unknown() }).parse(await response.json());
      const receipt = guestNotifyResultSchema.parse(result);
      const notice =
        runtimeKey === 'phone' && receipt.delivered
          ? z
              .object({ notice: z.object({ title: z.string(), body: z.string().optional(), tag: z.string().min(1) }) })
              .parse(result).notice
          : undefined;
      return { receipt, notice };
    },
    async request(guest: ChatGuest, directory: string, raw: unknown, signal: AbortSignal, locale?: string) {
      const message = guestMessageSchema.parse(raw);
      const latest = await check(guest, directory, signal);
      const prefix = '/' + latest.id;
      if (
        message.type === 'file-read' ||
        message.type === 'file-write' ||
        message.type === 'file-stat' ||
        message.type === 'file-list' ||
        message.type === 'generate'
      ) {
        const generate = message.type === 'generate';
        if (!guestMay(latest, generate ? 'model' : 'files')) throw new Error('Not granted');
        const body = generate ? message.payload : { ...message.payload, op: message.type.slice(5) };
        const response = await read(prefix + (generate ? '/generate' : '/files'), signal, body, directory);
        return z.object({ ok: z.literal(true), result: z.json() }).parse(await response.json()).result;
      }
      if (
        message.type === 'workflow-runs-list' ||
        message.type === 'workflow-runs-subscribe' ||
        message.type === 'workflow-run-open'
      ) {
        if (!guestMay(latest, 'workflows')) throw new Error('Not granted');
        const opening = message.type === 'workflow-run-open';
        const result = await read(
          prefix + '/workflow-reads',
          signal,
          {
            ...message.payload,
            storageId: latest.storageId,
            operation: opening ? 'open' : 'list',
            frameDirectory: directory,
            visibleDirectory: directory,
          },
          directory
        );
        const value: unknown = await result.json();
        if (opening) return z.object({ allowed: z.literal(true) }).parse(value);
        return value;
      }
      if (message.type === 'request') {
        return z
          .object({ status: z.number().int().min(100).max(599), body: z.string() })
          .parse(await (await read(prefix + '/request', signal, message.payload)).json());
      }
      if (message.type === 'storage') {
        if (message.payload.scope === 'device') {
          if (!latest.storageId) throw new Error('Storage unavailable');
          return { runtimeKey, guestId: latest.id, storageId: latest.storageId };
        }
        return guestStorageResultSchema.parse(await (await read(prefix + '/storage', signal, message.payload)).json());
      }
      if (!latest.service || !guestMay(latest, 'service')) throw new Error('Service unavailable');
      if (message.type === 'service-request') {
        if (message.payload.bytes || message.payload.responseType === 'bytes') {
          const url = new URL('/api/guests' + prefix + '/service/transfer', baseUrl);
          if (locale) url.searchParams.set('locale', locale);
          const response = await transport(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: serviceBody(message.payload),
            signal,
          });
          if (!response.ok || signal.aborted) throw new Error('Extension request failed');
          return serviceReply(await response.arrayBuffer(), message.payload.responseType === 'bytes');
        }
        return service(latest, signal, message.payload);
      }
      if (message.type === 'service-status') {
        return z
          .object({ status: z.enum(['stopped', 'starting', 'ready', 'failed']) })
          .parse(await (await read(prefix + '/service/status', signal)).json());
      }
      throw new Error('Unsupported request');
    },
  };
}
