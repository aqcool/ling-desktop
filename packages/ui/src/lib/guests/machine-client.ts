import { HostRequestError, isStartSessionResult, resolveHostRequestErrorCode, type GuestMessage, type GuestServiceRequest, type GuestStorageRequest, type GuestStorageResult, type HostRequestErrorCode, type ServiceStatus } from '@ling/sdk';
import { guestStorageResultSchema, parseHostMessage } from '@ling/sdk/schemas';
import { z } from 'zod';

import { useI18nStore } from '@/lib/i18n';
import { inlineRelayHtmlDocument } from '@/lib/relay/inline-document';
import { runtimeFetch } from '@/lib/runtime-fetch';

import { readKeptGuestDocument } from './frame-url.ts';
import { parseGuestCatalogJson } from './parse.ts';
import type { InstalledGuest } from './types.ts';

import { machineFrameDocument } from './machine-frame';
export * from './machine-frame';

const DOCUMENT_ORIGIN = 'https://extension.invalid';

const route = (nodeId: string): string => `/api/ling/nodes/${nodeId}/guests`;

export const machineGuestChatPermissions = async (nodeId: string) => {
  const response = await runtimeFetch(`${route(nodeId)}/chat-permissions`);
  if (!response.ok) throw new Error('Chat permissions are unavailable.');
  return z.record(z.string(), z.object({ storageId: z.string().min(1), allowed: z.boolean() })).parse(await response.json());
};

export const setMachineGuestChatPermission = async (nodeId: string, guestId: string, decision: { storageId: string; allowed: boolean } | null): Promise<boolean> => (
  await runtimeFetch(`${route(nodeId)}/${guestId}/chat-permission`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(decision ?? { allowed: null }),
  })
).ok;

const pendingDecisions = new Map<string, Promise<boolean>>();

export const allowMachineGuestChat = async (
  nodeId: string, guestId: string, storageId: string | undefined, runtimeKey: string, current: () => boolean, ask: () => Promise<boolean | null>,
): Promise<boolean> => {
  if (!storageId) return false;
  const permissions = await machineGuestChatPermissions(nodeId);
  if (!current()) return false;
  if (permissions[guestId]?.storageId === storageId) return permissions[guestId].allowed;
  const key = JSON.stringify([runtimeKey, nodeId, guestId, storageId]);
  let decision = pendingDecisions.get(key);
  if (!decision) {
    decision = ask().then(async (choice) => choice !== null && current() && await setMachineGuestChatPermission(nodeId, guestId, { storageId, allowed: choice }) && choice)
      .finally(() => pendingDecisions.delete(key));
    pendingDecisions.set(key, decision);
  }
  return await decision && current();
};

type MachineFile = { path: string; icon?: true; logo?: 'light' | 'dark' };

const postJson = (path: string, body: MachineCall | MachineFile, signal?: AbortSignal): Promise<Response> => runtimeFetch(path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
  signal,
});

export const fetchMachineGuests = async (nodeId: string): Promise<InstalledGuest[] | null> => {
  const response = await runtimeFetch(route(nodeId));
  return response.ok ? parseGuestCatalogJson(await response.text())?.guests ?? null : null;
};

const loadFile = async (nodeId: string, guestId: string, file: MachineFile, signal?: AbortSignal): Promise<Response> => {
  const response = await postJson(`${route(nodeId)}/${guestId}/file`, file, signal);
  if (!response.ok) return response;
  return new Response(response.body, { headers: { 'content-type': response.headers.get('x-ling-file-type') ?? 'application/octet-stream' } });
};

const loadDocument = async (nodeId: string, guestId: string, entry: string, signal: AbortSignal): Promise<string> => {
  const prefix = `/api/guests/${guestId}/`;
  const page = await inlineRelayHtmlDocument({
    origin: DOCUMENT_ORIGIN,
    prefix,
    entry,
    load: (path) => loadFile(nodeId, guestId, { path: decodeURIComponent(new URL(path, DOCUMENT_ORIGIN).pathname.slice(prefix.length)) }, signal),
    strictSubresources: true,
    signal,
  });
  return machineFrameDocument(page);
};

export const loadMachineGuestDocument = (nodeId: string, guestId: string, entry: string, signal: AbortSignal, keepAs?: string): Promise<string> => (
  keepAs
    ? readKeptGuestDocument(keepAs, (readSignal) => loadDocument(nodeId, guestId, entry, readSignal), signal)
    : loadDocument(nodeId, guestId, entry, signal)
);

export const loadMachineGuestIcon = async (nodeId: string, guestId: string, icon: string): Promise<string | undefined> => {
  const response = await loadFile(nodeId, guestId, { path: icon, icon: true }).catch(() => null);
  if (!response?.ok || response.headers.get('content-type') !== 'image/svg+xml') return undefined;
  return `data:image/svg+xml,${encodeURIComponent(await response.text())}`;
};

export const loadMachineGuestLogo = (nodeId: string, guestId: string, path: string, logo: 'light' | 'dark'): Promise<Response> => (
  loadFile(nodeId, guestId, { path, logo })
);

export const loadMachineGuestAsset = (nodeId: string, guestId: string, path: string): Promise<Response> => (
  loadFile(nodeId, guestId, { path })
);

type MachineCall =
  | { call: 'service'; payload: GuestServiceRequest }
  | { call: 'storage'; payload: GuestStorageRequest }
  | { call: 'service-status' };

type MachineAnswer<Result> = { ok: true; result: Result } | { ok: false; code: HostRequestErrorCode; message: string };

const failureSchema = z.object({ error: z.string().min(1), message: z.string().min(1).optional() });

export const machineGuestChatRequest = async (nodeId: string, guestId: string, directory: string, message: Extract<GuestMessage, {type: 'generate' | 'start-session'}>) => {
  const response = await runtimeFetch(`${route(nodeId)}/${guestId}/${message.type}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(message.type === 'generate' ? message.payload : { directory, message }),
  });
  const value: unknown = await response.json();
  if (!response.ok) {
    const failure = failureSchema.safeParse(value).data;
    throw new HostRequestError(resolveHostRequestErrorCode(failure?.error), failure?.message ?? 'The machine refused the request.');
  }
  if (message.type === 'start-session') {
    const reply = parseHostMessage({ channel: message.channel, v: message.v, type: 'result', id: message.id, ok: true, payload: value });
    if (reply?.type === 'result' && reply.ok && isStartSessionResult(reply.payload)) return reply.payload;
  }
  if (message.type === 'generate') return z.object({ ok: z.literal(true), result: z.object({ text: z.string() }) }).parse(value).result;
  throw new HostRequestError('HOST_REJECTED', 'The machine sent an unreadable result.');
};

const callMachineGuest = async <Result>(nodeId: string, guestId: string, call: MachineCall, schema: z.ZodType<Result>): Promise<MachineAnswer<Result>> => {
  try {
    const response = await postJson(`${route(nodeId)}/${guestId}/call?${new URLSearchParams({ locale: useI18nStore.getState().locale })}`, call);
    const body: unknown = await response.json().catch(() => null);
    if (response.ok) {
      const result = schema.safeParse(body);
      return result.success ? { ok: true, result: result.data } : { ok: false, code: 'HOST_REJECTED', message: 'Request failed.' };
    }
    const failure = failureSchema.safeParse(body).data;
    return { ok: false, code: response.status === 503 ? 'HOST_UNAVAILABLE' : resolveHostRequestErrorCode(failure?.error), message: failure?.message ?? failure?.error ?? 'Request failed.' };
  } catch {
    return { ok: false, code: 'HOST_UNAVAILABLE', message: 'The machine could not be reached.' };
  }
};

const serviceResultSchema = z.object({ status: z.number().int().min(100).max(599), body: z.string() });
const serviceStatusSchema = z.object({ status: z.enum(['stopped', 'starting', 'ready', 'failed']) });

export const machineGuestService = (nodeId: string, guestId: string, payload: GuestServiceRequest) =>
  callMachineGuest(nodeId, guestId, { call: 'service', payload }, serviceResultSchema);

export const machineGuestServiceStatus = (nodeId: string, guestId: string): Promise<MachineAnswer<{ status: ServiceStatus }>> =>
  callMachineGuest(nodeId, guestId, { call: 'service-status' }, serviceStatusSchema);

export const machineGuestStorage = (nodeId: string, guestId: string, payload: GuestStorageRequest): Promise<MachineAnswer<GuestStorageResult>> =>
  callMachineGuest(nodeId, guestId, { call: 'storage', payload }, guestStorageResultSchema);
